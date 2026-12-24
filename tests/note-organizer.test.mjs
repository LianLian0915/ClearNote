import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractKeyDates,
  extractKeyAmounts,
  extractNoteTodos,
  organizeNoteWithAdapter,
  registerNoteOrganizerAdapter,
  mergeOrganizedTodos,
  suggestNoteTags,
  localRuleNoteOrganizer,
} from '../src/shared/note-organizer.mjs';

test('extractKeyDates and extractKeyAmounts capture realistic dates and money without partial duplicates', () => {
  const sample = `
    会议时间：2026年12月25日 14:30，预算约 ¥12,500，差旅费 850元。
    明天下午联系供应商确认报价 $3,200，尾款 2.5万元 需在 2026-12-31 前付清。
    \`\`\`
    const fake = "2026-01-01 ¥9999";
    \`\`\`
  `;
  const dates = extractKeyDates(sample);
  assert.ok(dates.some((d) => d.includes('2026年12月25日')));
  assert.ok(!dates.includes('12月25日'), 'should not emit partial month/day already inside full date');
  assert.ok(dates.includes('2026-12-31'));
  assert.ok(dates.includes('明天'));
  assert.ok(!dates.includes('2026-01-01'), 'should ignore fenced code blocks');

  const amounts = extractKeyAmounts(sample);
  assert.ok(amounts.some((a) => a.includes('12,500')));
  assert.ok(amounts.includes('850元'));
  assert.ok(amounts.some((a) => a.includes('3,200')));
  assert.ok(amounts.includes('2.5万元'));
  assert.ok(!amounts.some((a) => a.includes('9999')), 'should ignore fenced code blocks');
});

test('local rule engine extracts summary, checkboxes, and natural-language todos while skipping metadata', async () => {
  const content = [
    '结论：下周上线新版记事本前需要完成联调与采购测试机。',
    '时间：2026-12-25 14:00',
    '明天记得买一台测试机，预算 3200元，还要联系张三确认发票。',
    '- [ ] 输出验收清单',
    '- [x] 完成数据库备份',
    '```js',
    '// TODO: ignore code comment',
    '```',
  ].join('\n');

  const res = await organizeNoteWithAdapter({ title: '上线准备', content }, localRuleNoteOrganizer);
  assert.equal(res.source, 'local-rules');
  assert.equal(res.summary, '下周上线新版记事本前需要完成联调与采购测试机。');
  assert.ok(res.dates.includes('明天'));
  assert.ok(res.dates.includes('2026-12-25 14:00'));
  assert.ok(res.amounts.includes('3200元'));

  const texts = res.todos.map((t) => t.text);
  assert.ok(texts.some((t) => t.includes('买一台测试机') || t.includes('联系张三')));
  assert.ok(texts.includes('输出验收清单'));
  const backupTodo = res.todos.find((t) => t.text === '完成数据库备份');
  assert.ok(backupTodo && backupTodo.done === true, 'checkbox done state should be preserved');
  assert.ok(!texts.some((t) => t.includes('ignore code comment')), 'should ignore fenced code blocks');
  assert.ok(!texts.some((t) => t.startsWith('时间：')), 'should ignore metadata lines');
});

test('registerNoteOrganizerAdapter supports replaceable AI adapter and falls back on error', async () => {
  try {
    registerNoteOrganizerAdapter({
      id: 'mock-ai',
      label: 'Mock AI',
      async organize(input) {
        return {
          summary: `AI 摘要：${input.title}`,
          todos: [{ text: 'AI 提取待办', done: false }],
          dates: ['2026-12-30'],
          amounts: ['¥500'],
        };
      },
    });
    const aiRes = await organizeNoteWithAdapter({ title: '周会', content: '明天买咖啡 ¥50' });
    assert.equal(aiRes.source, 'mock-ai');
    assert.equal(aiRes.sourceLabel, 'Mock AI');
    assert.equal(aiRes.summary, 'AI 摘要：周会');
    assert.equal(aiRes.todos[0].text, 'AI 提取待办');

    // Throwing adapter falls back cleanly to local rule engine
    registerNoteOrganizerAdapter({
      id: 'broken-ai',
      label: 'Broken AI',
      async organize() {
        throw new Error('network error');
      },
    });
    const fbRes = await organizeNoteWithAdapter({ title: '采购', content: '明天记得买纸巾 20元' });
    assert.equal(fbRes.source, 'local-rules');
    assert.ok(fbRes.todos.some((t) => t.text.includes('买纸巾')));
  } finally {
    registerNoteOrganizerAdapter(null);
  }
});

test('mergeOrganizedTodos preserves done state, deduplicates in merge mode, and replaces in replace mode', () => {
  const existing = [
    { id: 't1', text: '联系供应商', done: true },
    { id: 't2', text: '买咖啡', done: false },
  ];
  const incoming = [
    { id: 'n1', text: '联系供应商', done: false },
    { id: 'n2', text: '报销差旅费', done: false },
  ];

  const merged = mergeOrganizedTodos(existing, incoming, 'merge');
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 't1');
  assert.equal(merged[0].done, true, 'existing done state must be preserved on duplicate');
  assert.equal(merged[2].text, '报销差旅费');

  const replaced = mergeOrganizedTodos(existing, incoming, 'replace');
  assert.equal(replaced.length, 2);
  assert.equal(replaced[0].id, 'n1');
  assert.equal(replaced[1].text, '报销差旅费');
});

test('suggestNoteTags recommends 1-3 tags, reuses knownTags, and avoids synonym bloat', async () => {
  const tags1 = suggestNoteTags({
    title: '采购办公用品并提交报销发票',
    content: '明天记得买咖啡豆和打印纸，预算 600元，周五前完成报销。',
    existingTags: [],
    knownTags: ['采买', '项目', '账单'],
    maxTags: 3,
  });
  assert.ok(tags1.length >= 1 && tags1.length <= 3);
  // Existing synonym tags in knownTags should be preferred or matched without duplicating synonyms
  assert.ok(!tags1.includes('购物') || !tags1.includes('采购'));
  assert.ok(!tags1.includes('财务') || !tags1.includes('报销'));
  assert.ok(tags1.includes('账单'), 'should reuse existing synonym tag 账单 instead of inventing 财务');

  // If note already has a synonym tag ('办公'), '工作' must NOT be suggested
  const tags2 = suggestNoteTags({
    title: '项目周报与客户排期',
    content: '同步本周工作进展',
    existingTags: ['办公'],
    knownTags: ['工作', '办公'],
    maxTags: 3,
  });
  assert.ok(!tags2.includes('工作'), 'should not suggest synonym of already-existing tag');

  // organizeNoteWithAdapter returns suggestedTags cleanly
  const org = await organizeNoteWithAdapter({
    title: '算法课程复习笔记',
    content: '总结动态规划知识点，明天需要做完练习题。',
    existingTags: [],
    knownTags: ['进修'],
  });
  assert.ok(Array.isArray(org.suggestedTags));
  assert.ok(org.suggestedTags.length >= 1 && org.suggestedTags.length <= 3);
  assert.ok(org.suggestedTags.includes('进修'), 'should reuse existing synonym tag 进修 instead of 学习');
});
