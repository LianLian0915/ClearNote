/**
 * Smart Note Search Engine — zero-dependency multi-field AND search,
 * basic synonym & fuzzy matching, weighted local ranking, XSS-safe highlighting,
 * and replaceable AI semantic reranking adapter.
 * Works identically in Node.js and single-file browser bundles (no Node built-ins).
 */

const NOTE_SEARCH_SYNONYM_GROUPS = [
  ['购物', '买', '购买', '采购', '下单', '网购', '买东西', 'buy', 'shop', 'shopping', 'purchase'],
  ['工作', '办公', '职场', '项目', '业务', 'work', 'job', 'project'],
  ['会议', '纪要', '周会', '例会', '评审', '讨论', '对齐', 'meeting', 'minutes', 'review'],
  ['学习', '读书', '教程', '课程', '进修', '复习', 'study', 'learn', 'course', 'book'],
  ['待办', '任务', '清单', '行动项', '事项', 'todo', 'task', 'checklist'],
  ['钱', '预算', '费用', '报销', '发票', '金额', '价格', '报价', '付款', '元', '万元', '成本', 'budget', 'cost', 'money', 'price', 'expense', 'invoice'],
  ['联系', '打电话', '电话', '沟通', '回复', '邮件', '微信', '找', 'contact', 'call', 'email', 'reply'],
  ['明天', '明日', '次日', 'tomorrow'],
  ['今天', '今日', '当天', 'today'],
  ['灵感', '想法', '创意', '点子', '随笔', '脑暴', '思考', 'idea', 'note', 'thought'],
  ['生活', '日常', '家庭', '个人', '周末', 'life', 'daily', 'home', 'personal'],
  ['出行', '旅行', '出差', '旅游', '行程', '机票', '高铁', '酒店', 'travel', 'trip', 'flight', 'hotel'],
  ['上线', '发布', '部署', '交付', '发版', 'launch', 'release', 'deploy'],
  ['修复', '排查', '调试', '故障', 'bug', 'fix', 'debug', 'issue', 'error'],
  ['文档', '资料', '方案', '报告', '说明', 'doc', 'docs', 'spec', 'report'],
];

const noteIndexCache = new Map();
let customSemanticSearchAdapter = null;

export function escapeSearchHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function tokenizeSearchQuery(query) {
  const parts = String(query || '')
    .trim()
    .split(/\s+/)
    .map((p) => p.replace(/^#+/, '').trim().toLowerCase())
    .filter(Boolean);
  const out = [];
  const seen = new Set();
  for (const p of parts) {
    if (seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out;
}

export function expandQueryTokenSynonyms(token) {
  const lower = String(token || '').trim().toLowerCase();
  if (!lower) return [];
  const out = [];
  const seen = new Set([lower]);

  for (const group of NOTE_SEARCH_SYNONYM_GROUPS) {
    const matched = group.some((term) => term.toLowerCase() === lower);
    if (!matched) continue;
    for (const term of group) {
      const k = term.toLowerCase();
      if (seen.has(k)) continue;
      // Avoid noisy single-char expansions unless they are meaningful CJK words like 钱/买/元
      if (k.length === 1 && !/[\u4e00-\u9fff]/.test(k)) continue;
      seen.add(k);
      out.push(k);
    }
  }
  return out;
}

function hasCjkChars(str) {
  return /[\u4e00-\u9fff]/.test(str);
}

function editDistanceAtMostOne(a, b) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return 2;
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    diffs += 1;
    if (diffs > 1) return 2;
    if (la > lb) i += 1;
    else if (lb > la) j += 1;
    else { i += 1; j += 1; }
  }
  if (i < la || j < lb) diffs += 1;
  return diffs;
}

function matchFuzzyField(fieldLower, fieldWords, token) {
  if (!fieldLower || !token) return null;
  if (hasCjkChars(token)) {
    if (token.length < 2) return null;
    // Ordered CJK character subsequence inside a tight character window
    const maxSpan = token.length * 4 + 3;
    let firstIdx = fieldLower.indexOf(token[0]);
    while (firstIdx !== -1) {
      let cur = firstIdx;
      let ok = true;
      for (let k = 1; k < token.length; k++) {
        const nextIdx = fieldLower.indexOf(token[k], cur + 1);
        if (nextIdx === -1 || nextIdx - firstIdx > maxSpan) {
          ok = false;
          break;
        }
        cur = nextIdx;
      }
      if (ok) return token;
      firstIdx = fieldLower.indexOf(token[0], firstIdx + 1);
    }
    return null;
  }

  // ASCII/alphanumeric edit distance <= 1 against words
  if (token.length < 3 || !Array.isArray(fieldWords)) return null;
  for (const w of fieldWords) {
    if (Math.abs(w.length - token.length) > 1) continue;
    if (editDistanceAtMostOne(token, w) <= 1) return w;
  }
  return null;
}

function getCachedNoteIndex(note) {
  const todosArr = Array.isArray(note.todos) ? note.todos : [];
  const tagsArr = Array.isArray(note.tags) ? note.tags : [];
  const sig = `${note.updatedAt || ''}|${(note.title || '').length}|${(note.content || '').length}|${(note.summary || '').length}|${tagsArr.join(',')}|${todosArr.map((t) => t.text || '').join('|').length}`;
  const cached = noteIndexCache.get(note.id);
  if (cached && cached.sig === sig) return cached;

  const titleRaw = String(note.title || '');
  const summaryRaw = String(note.summary || '');
  const contentRaw = String(note.content || '');
  const tagsRaw = tagsArr.map((t) => String(t || ''));
  const todosRaw = todosArr.map((t) => String(t?.text || ''));

  const titleLower = titleRaw.toLowerCase();
  const summaryLower = summaryRaw.toLowerCase();
  const contentLower = contentRaw.toLowerCase();
  const tagsLower = tagsRaw.map((t) => t.toLowerCase());
  const todosLower = todosRaw.map((t) => t.toLowerCase());

  const extractWords = (s) => (s.match(/[a-z0-9_]{2,}/g) || []);

  const entry = {
    sig,
    titleRaw,
    summaryRaw,
    contentRaw,
    tagsRaw,
    todosRaw,
    titleLower,
    summaryLower,
    contentLower,
    tagsLower,
    todosLower,
    titleWords: extractWords(titleLower),
    summaryWords: extractWords(summaryLower),
    contentWords: extractWords(contentLower),
    tagsWords: tagsLower.flatMap(extractWords),
    todosWords: todosLower.flatMap(extractWords),
  };

  // Cap cache size to prevent unbounded growth across long sessions
  if (noteIndexCache.size > 1500) {
    noteIndexCache.clear();
  }
  noteIndexCache.set(note.id, entry);
  return entry;
}

function countOccurrences(haystack, needle, maxCount = 4) {
  if (!haystack || !needle) return 0;
  let count = 0;
  let pos = 0;
  while (count < maxCount) {
    const idx = haystack.indexOf(needle, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + needle.length;
  }
  return count;
}

function computeRecencyBonus(updatedAt) {
  if (!updatedAt) return 0;
  const ts = Date.parse(updatedAt);
  if (!Number.isFinite(ts)) return 0;
  const ageDays = Math.max(0, (Date.now() - ts) / 86400000);
  // Strictly bounded in [0, 3] so it acts only as a tie-breaker after field tiers
  return Math.max(0, 3 * (1 / (1 + ageDays / 7)));
}

function buildSearchSnippet(idx, matchedTerms, matchedFields) {
  const summaryClean = idx.summaryRaw.replace(/\s+/g, ' ').trim();
  const contentClean = idx.contentRaw.replace(/[#*`>]/g, ' ').replace(/\s+/g, ' ').trim();
  const terms = matchedTerms.filter(Boolean);

  if (summaryClean && (matchedFields.has('summary') || terms.length === 0)) {
    return summaryClean.slice(0, 96);
  }
  if (matchedFields.has('todos') && idx.todosRaw.length > 0) {
    for (const td of idx.todosRaw) {
      const tdLower = td.toLowerCase();
      if (terms.some((t) => tdLower.includes(t))) {
        return `待办：${td.slice(0, 84)}`;
      }
    }
  }
  if (terms.length > 0 && contentClean) {
    const lower = contentClean.toLowerCase();
    let bestPos = -1;
    for (const term of terms) {
      const p = lower.indexOf(term.toLowerCase());
      if (p !== -1 && (bestPos === -1 || p < bestPos)) {
        bestPos = p;
      }
    }
    if (bestPos !== -1) {
      const start = Math.max(0, bestPos - 24);
      const end = Math.min(contentClean.length, bestPos + 64);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < contentClean.length ? '…' : '';
      return `${prefix}${contentClean.slice(start, end)}${suffix}`;
    }
  }
  return (summaryClean || contentClean || '空白笔记…').slice(0, 88);
}

function matchTokenAgainstNote(idx, token, synonyms) {
  let tokenScore = 0;
  const hitTerms = new Set();
  const hitFields = new Set();

  // Field weights strictly enforce: 标题 > 标签 > 摘要/待办 > 正文 > 最近更新
  // 1. Title
  if (idx.titleLower.includes(token)) {
    tokenScore += 100 + (idx.titleLower === token ? 30 : idx.titleLower.startsWith(token) ? 15 : 0);
    hitTerms.add(token);
    hitFields.add('title');
  } else {
    let synHit = false;
    for (const syn of synonyms) {
      if (idx.titleLower.includes(syn)) {
        tokenScore += 70;
        hitTerms.add(syn);
        hitFields.add('title');
        synHit = true;
        break;
      }
    }
    if (!synHit) {
      const fz = matchFuzzyField(idx.titleLower, idx.titleWords, token);
      if (fz) {
        tokenScore += 45;
        hitTerms.add(fz);
        hitFields.add('title');
      }
    }
  }

  // 2. Tags
  const exactTagIdx = idx.tagsLower.findIndex((tg) => tg.includes(token));
  if (exactTagIdx !== -1) {
    tokenScore += 65 + (idx.tagsLower[exactTagIdx] === token ? 15 : 0);
    hitTerms.add(token);
    hitFields.add('tags');
  } else {
    let synHit = false;
    for (const syn of synonyms) {
      if (idx.tagsLower.some((tg) => tg.includes(syn))) {
        tokenScore += 45;
        hitTerms.add(syn);
        hitFields.add('tags');
        synHit = true;
        break;
      }
    }
    if (!synHit) {
      const fz = matchFuzzyField(idx.tagsLower.join(' '), idx.tagsWords, token);
      if (fz) {
        tokenScore += 28;
        hitTerms.add(fz);
        hitFields.add('tags');
      }
    }
  }

  // 3. Summary
  if (idx.summaryLower.includes(token)) {
    tokenScore += 40;
    hitTerms.add(token);
    hitFields.add('summary');
  } else {
    let synHit = false;
    for (const syn of synonyms) {
      if (idx.summaryLower.includes(syn)) {
        tokenScore += 28;
        hitTerms.add(syn);
        hitFields.add('summary');
        synHit = true;
        break;
      }
    }
    if (!synHit) {
      const fz = matchFuzzyField(idx.summaryLower, idx.summaryWords, token);
      if (fz) {
        tokenScore += 18;
        hitTerms.add(fz);
        hitFields.add('summary');
      }
    }
  }

  // 4. Todos
  if (idx.todosLower.some((td) => td.includes(token))) {
    tokenScore += 36;
    hitTerms.add(token);
    hitFields.add('todos');
  } else {
    let synHit = false;
    for (const syn of synonyms) {
      if (idx.todosLower.some((td) => td.includes(syn))) {
        tokenScore += 24;
        hitTerms.add(syn);
        hitFields.add('todos');
        synHit = true;
        break;
      }
    }
    if (!synHit) {
      const fz = matchFuzzyField(idx.todosLower.join(' '), idx.todosWords, token);
      if (fz) {
        tokenScore += 15;
        hitTerms.add(fz);
        hitFields.add('todos');
      }
    }
  }

  // 5. Content
  const contentHits = countOccurrences(idx.contentLower, token, 4);
  if (contentHits > 0) {
    tokenScore += 16 + Math.min(6, (contentHits - 1) * 2);
    hitTerms.add(token);
    hitFields.add('content');
  } else {
    let synHit = false;
    for (const syn of synonyms) {
      if (idx.contentLower.includes(syn)) {
        tokenScore += 10;
        hitTerms.add(syn);
        hitFields.add('content');
        synHit = true;
        break;
      }
    }
    if (!synHit) {
      const fz = matchFuzzyField(idx.contentLower, idx.contentWords, token);
      if (fz) {
        tokenScore += 6;
        hitTerms.add(fz);
        hitFields.add('content');
      }
    }
  }

  return {
    matched: hitFields.size > 0,
    score: tokenScore,
    hitTerms,
    hitFields,
  };
}

export function searchAndRankNotes(notes = [], query = '', options = {}) {
  const list = Array.isArray(notes) ? notes : [];
  const tokens = tokenizeSearchQuery(query);
  const semanticScores = options?.semanticScores instanceof Map ? options.semanticScores : null;

  if (tokens.length === 0) {
    const items = list
      .slice()
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      })
      .map((note) => {
        const idx = getCachedNoteIndex(note);
        return {
          note,
          score: 0,
          matchedTerms: [],
          matchedFields: [],
          snippet: buildSearchSnippet(idx, [], new Set()),
        };
      });
    return { items, tokens };
  }

  const tokenPlans = tokens.map((tok) => ({
    token: tok,
    synonyms: expandQueryTokenSynonyms(tok),
  }));

  const results = [];
  for (const note of list) {
    const idx = getCachedNoteIndex(note);
    let totalScore = 0;
    let allMatched = true;
    const allHitTerms = new Set();
    const allHitFields = new Set();

    for (const plan of tokenPlans) {
      const res = matchTokenAgainstNote(idx, plan.token, plan.synonyms);
      if (!res.matched) {
        allMatched = false;
        break;
      }
      totalScore += res.score;
      for (const ht of res.hitTerms) allHitTerms.add(ht);
      for (const hf of res.hitFields) allHitFields.add(hf);
    }

    if (!allMatched) continue;

    // Recency acts as a subtle tie-breaker strictly smaller than any field weight gap
    totalScore += computeRecencyBonus(note.updatedAt);

    if (semanticScores && semanticScores.has(note.id)) {
      const sem = Number(semanticScores.get(note.id));
      if (Number.isFinite(sem)) {
        totalScore += sem * 240;
      }
    }

    const matchedTerms = Array.from(allHitTerms);
    results.push({
      note,
      score: totalScore,
      matchedTerms,
      matchedFields: Array.from(allHitFields),
      snippet: buildSearchSnippet(idx, matchedTerms, allHitFields),
    });
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const upd = String(b.note.updatedAt || '').localeCompare(String(a.note.updatedAt || ''));
    if (upd !== 0) return upd;
    if (Boolean(a.note.pinned) !== Boolean(b.note.pinned)) return a.note.pinned ? -1 : 1;
    return 0;
  });

  return { items: results, tokens };
}

export function registerNoteSemanticSearchAdapter(adapter) {
  if (adapter === null || adapter === undefined) {
    customSemanticSearchAdapter = null;
    return;
  }
  if (typeof adapter.rerank !== 'function') {
    throw new Error('语义搜索适配器必须实现 async rerank({ query, tokens, candidates }) 方法');
  }
  customSemanticSearchAdapter = adapter;
}

export function getNoteSemanticSearchAdapter() {
  if (customSemanticSearchAdapter && typeof customSemanticSearchAdapter.rerank === 'function') {
    return customSemanticSearchAdapter;
  }
  const globalAdapter = typeof globalThis !== 'undefined' ? globalThis.__CLEARNOTE_SEMANTIC_SEARCH__ : null;
  if (globalAdapter && typeof globalAdapter.rerank === 'function') {
    return globalAdapter;
  }
  return null;
}

export function hasSemanticSearchAdapter() {
  return Boolean(getNoteSemanticSearchAdapter());
}

export async function searchNotesWithSemanticOption(notes = [], query = '', { useSemantic = false } = {}) {
  const base = searchAndRankNotes(notes, query);
  const adapter = useSemantic ? getNoteSemanticSearchAdapter() : null;
  if (!adapter || base.tokens.length === 0 || base.items.length === 0) {
    return { ...base, semanticApplied: false, semanticScores: null };
  }

  try {
    const raw = await adapter.rerank({
      query,
      tokens: base.tokens,
      candidates: base.items.map((x) => x.note),
    });
    const scoresMap = new Map();
    if (raw instanceof Map) {
      for (const [k, v] of raw.entries()) scoresMap.set(k, Number(v) || 0);
    } else if (Array.isArray(raw)) {
      for (const entry of raw) {
        if (entry && typeof entry.id === 'string' && Number.isFinite(Number(entry.score))) {
          scoresMap.set(entry.id, Number(entry.score));
        }
      }
    } else if (raw && typeof raw === 'object') {
      for (const [k, v] of Object.entries(raw)) {
        if (Number.isFinite(Number(v))) scoresMap.set(k, Number(v));
      }
    }
    if (scoresMap.size === 0) {
      return { ...base, semanticApplied: false, semanticScores: null };
    }
    const reranked = searchAndRankNotes(notes, query, { semanticScores: scoresMap });
    return { ...reranked, semanticApplied: true, semanticScores: scoresMap };
  } catch {
    return { ...base, semanticApplied: false, semanticScores: null };
  }
}

function escapeRegExpTerm(term) {
  return String(term || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightSearchText(text, matchedTerms = []) {
  const raw = String(text ?? '');
  if (!raw) return '';
  const terms = Array.from(
    new Set(
      (Array.isArray(matchedTerms) ? matchedTerms : [])
        .map((t) => String(t || '').trim())
        .filter((t) => t.length > 0)
    )
  ).sort((a, b) => b.length - a.length);

  if (terms.length === 0) return escapeSearchHtml(raw);

  const re = new RegExp(`(${terms.map(escapeRegExpTerm).join('|')})`, 'gi');
  const parts = raw.split(re);
  if (parts.length <= 1) return escapeSearchHtml(raw);

  const termLowerSet = new Set(terms.map((t) => t.toLowerCase()));
  return parts
    .map((part) => {
      if (!part) return '';
      if (termLowerSet.has(part.toLowerCase())) {
        return `<mark class="search-hit">${escapeSearchHtml(part)}</mark>`;
      }
      return escapeSearchHtml(part);
    })
    .join('');
}
