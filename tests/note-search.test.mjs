import test from 'node:test';
import assert from 'node:assert/strict';
import {
  searchAndRankNotes,
  searchNotesWithSemanticOption,
  registerNoteSemanticSearchAdapter,
  hasSemanticSearchAdapter,
  highlightSearchText,
} from '../src/shared/note-search.mjs';

test('searchAndRankNotes supports multi-field, multi-keyword AND matching', () => {
  const now = new Date().toISOString();
  const notes = [
    {
      id: 'n1',
      title: 'Q1 路线图会议纪要',
      content: '重点讨论上线排期。',
      summary: '确定 3 月发版节奏',
      tags: ['产品'],
      todos: [{ id: 't1', text: '联系供应商确认发票', done: false }],
      updatedAt: now,
    },
    {
      id: 'n2',
      title: '周末采购清单',
      content: '去超市买牛奶和水果。',
      summary: '',
      tags: ['购物'],
      todos: [],
      updatedAt: now,
    },
  ];

  // Matches title ("会议") AND todos ("发票")
  const res = searchAndRankNotes(notes, '会议 发票');
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].note.id, 'n1');
  assert.ok(res.items[0].matchedFields.includes('title'));
  assert.ok(res.items[0].matchedFields.includes('todos'));

  // AND fails when one keyword is missing
  assert.equal(searchAndRankNotes(notes, '会议 牛奶').items.length, 0);
});

test('searchAndRankNotes supports synonym and fuzzy matching', () => {
  const now = new Date().toISOString();
  const notes = [
    {
      id: 'buy_note',
      title: '办公设备采购计划',
      content: '预算 3200 元，准备购买显示器。',
      summary: '',
      tags: ['采购'],
      todos: [],
      updatedAt: now,
    },
    {
      id: 'eng_note',
      title: 'Release Checklist',
      content: 'Run smoke tests before deploy.',
      summary: '',
      tags: ['deploy'],
      todos: [],
      updatedAt: now,
    },
  ];

  // Synonym: 购物 -> 采购 / 购买
  const synRes = searchAndRankNotes(notes, '购物');
  assert.equal(synRes.items.length, 1);
  assert.equal(synRes.items[0].note.id, 'buy_note');

  // CJK ordered fuzzy match: 办设 -> 办公设备
  const cjkFuzzy = searchAndRankNotes(notes, '办设');
  assert.equal(cjkFuzzy.items.length, 1);
  assert.equal(cjkFuzzy.items[0].note.id, 'buy_note');

  // ASCII edit distance <= 1: relase -> release
  const asciiFuzzy = searchAndRankNotes(notes, 'relase');
  assert.equal(asciiFuzzy.items.length, 1);
  assert.equal(asciiFuzzy.items[0].note.id, 'eng_note');
});

test('searchAndRankNotes strictly ranks title > tags > summary/todos > content > recency', () => {
  const older = '2026-01-01T00:00:00.000Z';
  const newer = '2026-12-24T00:00:00.000Z';
  const notes = [
    { id: 'in_content', title: '普通笔记', content: '这里提到了复盘方法', summary: '', tags: [], todos: [], updatedAt: newer },
    { id: 'in_todo', title: '普通笔记', content: '无', summary: '', tags: [], todos: [{ id: '1', text: '做复盘', done: false }], updatedAt: newer },
    { id: 'in_summary', title: '普通笔记', content: '无', summary: '季度复盘结论', tags: [], todos: [], updatedAt: older },
    { id: 'in_tag', title: '普通笔记', content: '无', summary: '', tags: ['复盘'], todos: [], updatedAt: older },
    { id: 'in_title', title: '复盘模板', content: '无', summary: '', tags: [], todos: [], updatedAt: older },
  ];

  const ranked = searchAndRankNotes(notes, '复盘').items.map((x) => x.note.id);
  assert.deepEqual(ranked, ['in_title', 'in_tag', 'in_summary', 'in_todo', 'in_content']);
});

test('highlightSearchText highlights matched terms safely without XSS injection', () => {
  const html = highlightSearchText('<script>alert(1)</script> 采购显示器', ['采购', 'script']);
  assert.ok(!html.includes('<script>'), 'raw HTML must be escaped');
  assert.ok(html.includes('&lt;'));
  assert.ok(html.includes('<mark class="search-hit">采购</mark>'));
  assert.ok(html.includes('<mark class="search-hit">script</mark>'));
});

test('semantic search adapter hook reranks results and falls back gracefully on error', async () => {
  const now = new Date().toISOString();
  const notes = [
    { id: 'a', title: '预算笔记', content: '预算 100 元', summary: '', tags: [], todos: [], updatedAt: now },
    { id: 'b', title: '杂项', content: '预算 9000 元，很重要的预算审批', summary: '', tags: [], todos: [], updatedAt: now },
  ];

  try {
    assert.equal(hasSemanticSearchAdapter(), false);
    registerNoteSemanticSearchAdapter({
      async rerank() {
        return [{ id: 'b', score: 0.99 }, { id: 'a', score: 0.1 }];
      },
    });
    assert.equal(hasSemanticSearchAdapter(), true);
    const sem = await searchNotesWithSemanticOption(notes, '预算', { useSemantic: true });
    assert.equal(sem.semanticApplied, true);
    assert.equal(sem.items[0].note.id, 'b');

    registerNoteSemanticSearchAdapter({
      async rerank() {
        throw new Error('offline');
      },
    });
    const fb = await searchNotesWithSemanticOption(notes, '预算', { useSemantic: true });
    assert.equal(fb.semanticApplied, false);
    assert.equal(fb.items[0].note.id, 'a', 'should fall back to local title > content rank');
  } finally {
    registerNoteSemanticSearchAdapter(null);
  }
});

test('searchAndRankNotes handles 300 notes swiftly', () => {
  const now = new Date().toISOString();
  const notes = Array.from({ length: 300 }, (_, i) => ({
    id: `perf_${i}`,
    title: `测试笔记标题 ${i}`,
    content: `这是第 ${i} 条笔记正文，涉及工作排期、采购清单与预算核算 ${i % 7 === 0 ? '重要发票' : ''}`,
    summary: `摘要 ${i}`,
    tags: i % 2 === 0 ? ['工作'] : ['生活'],
    todos: [{ id: `td_${i}`, text: i % 5 === 0 ? '联系客户确认报价' : '日常记录', done: i % 3 === 0 }],
    updatedAt: now,
  }));

  const start = performance.now();
  const res = searchAndRankNotes(notes, '工作 报价');
  const elapsed = performance.now() - start;
  assert.ok(res.items.length > 0);
  assert.ok(elapsed < 100, `expected < 100ms for 300 notes, got ${elapsed.toFixed(1)}ms`);
});
