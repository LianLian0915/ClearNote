/**
 * Note Organizer — zero-dependency local rule engine & replaceable AI adapter interface.
 * Works identically in Node.js and browser bundles (no Node built-ins).
 */

let customOrganizerAdapter = null;

export function createNoteTodoId() {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `ntodo_${ts}_${rand}`;
}

export function normalizeOrganizedTodos(rawTodos) {
  if (!Array.isArray(rawTodos)) return [];
  const out = [];
  for (const item of rawTodos) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (!text) continue;
      out.push({ id: createNoteTodoId(), text, done: false });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const text = String(item.text ?? item.title ?? '').trim();
    if (!text) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : createNoteTodoId(),
      text,
      done: Boolean(item.done),
    });
  }
  return out;
}

function stripFencedCodeBlocks(content) {
  const lines = String(content || '').split(/\r?\n/);
  const kept = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (const line of lines) {
    const m = line.match(/^\s*(`{3,}|~{3,})/);
    if (!inFence && m) {
      inFence = true;
      fenceChar = m[1][0];
      fenceLen = m[1].length;
      continue;
    }
    if (inFence) {
      if (m && m[1][0] === fenceChar && m[1].length >= fenceLen && line.trim().length === m[1].length) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

function stripInlineMarkdown(text) {
  return String(text || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function pushUniqueToken(list, seen, raw, limit = 8) {
  const clean = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!clean || list.length >= limit) return;
  const key = clean.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  list.push(clean);
}

export function extractKeyDates(text) {
  const cleaned = stripFencedCodeBlocks(text);
  const fullDates = [];
  const fullSeen = new Set();

  const patterns = [
    // ISO or slash full dates with optional time
    /\b20\d{2}[-/]\d{1,2}[-/]\d{1,2}(?:\s+\d{1,2}:\d{2})?/g,
    // Chinese full dates with optional time
    /20\d{2}年\d{1,2}月\d{1,2}[日号](?:\s*\d{1,2}:\d{2})?/g,
    // Month/day in Chinese with optional time
    /\d{1,2}月\d{1,2}[日号](?:\s*\d{1,2}:\d{2})?/g,
    // Relative & weekday expressions (Chinese)
    /(?:大后天|今天|明天|后天|本周[一二三四五六日天]|下周[一二三四五六日天]|周[一二三四五六日天]前?|星期[一二三四五六日天]|月底|年底|下个月)(?:\s*\d{1,2}:\d{2})?/g,
    // English relative expressions
    /\b(?:today|tomorrow|next\s+week)\b/gi,
  ];

  for (let pIdx = 0; pIdx < patterns.length; pIdx++) {
    const re = patterns[pIdx];
    const matches = cleaned.match(re) || [];
    for (const raw of matches) {
      const token = raw.trim();
      if (!token) continue;
      // Avoid emitting partial "12月25日" if "2026年12月25日" already captured
      if (pIdx === 2 && fullDates.some((d) => d.includes(token))) continue;
      pushUniqueToken(fullDates, fullSeen, token, 8);
      if (fullDates.length >= 8) return fullDates;
    }
  }
  return fullDates;
}

export function extractKeyAmounts(text) {
  const cleaned = stripFencedCodeBlocks(text);
  const results = [];
  const seen = new Set();

  const patterns = [
    /[¥￥$€£]\s*\d+(?:,\d{3})*(?:\.\d+)?(?:\s*[万千亿kKmM])?/g,
    /\b(?:RMB|CNY|USD|EUR|HKD)\s*\d+(?:,\d{3})*(?:\.\d+)?(?:\s*[万千亿kKmM])?/gi,
    /\d+(?:,\d{3})*(?:\.\d+)?\s*(?:万元|千元|亿元|元|块钱|块|人民币|美元|美金|港币|欧元)/g,
    /(?:预算|报价|费用|金额|支出|收入|价格|总计|合计|报销|付款|费用约|大约|约)\s*[:：]?\s*(\d+(?:,\d{3})*(?:\.\d+)?\s*[万千亿])/g,
  ];

  for (const re of patterns) {
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const token = (m[1] || m[0]).replace(/\s+/g, ' ').trim();
      if (!token) continue;
      // Skip duplicate substrings inside already captured amount tokens
      if (results.some((r) => r.includes(token) || token.includes(r))) {
        const idx = results.findIndex((r) => token.includes(r) && token.length > r.length);
        if (idx !== -1) {
          seen.delete(results[idx].toLowerCase());
          results[idx] = token;
          seen.add(token.toLowerCase());
        }
        continue;
      }
      pushUniqueToken(results, seen, token, 8);
      if (results.length >= 8) return results;
    }
  }
  return results;
}

const ACTION_HEADING_RE = /(?:行动项|待办|TODO|下一步|清单|计划|事项)/i;
const META_LINE_RE = /^(?:时间|日期|地点|主题|参会人|参与人|会议时间|备注)\s*[:：]/;
const ACTION_CUE_RE = /(?:TODO|待办|行动项|下一步|记得|别忘|不要忘|需要|得去|要去|必须|务必|计划|准备|安排|跟进|确认|核对|整理|提交|发送|回复|联系|打电话|约|买|购买|采购|订|预订|报销|付款|缴费|续费|转账|归还|寄|取|补齐|输出|完成|排查|修复|评审)/i;
const DATE_CUE_RE = /(?:今天|明天|后天|本周|下周|周[一二三四五六日天]|月底|\d{1,2}月\d{1,2}[日号]|\btoday\b|\btomorrow\b)/i;

function cleanTodoPrefix(raw) {
  return stripInlineMarkdown(
    String(raw || '')
      .replace(/^\s*(?:[-*+]|\d+[.)、])\s+/, '')
      .replace(/^\s*(?:TODO|待办|行动项|下一步)\s*[:：]?\s*/i, '')
      .replace(/[。；;]+$/, '')
  );
}

export function extractNoteTodos(content) {
  const cleaned = stripFencedCodeBlocks(content);
  const lines = cleaned.split(/\r?\n/);
  const todos = [];
  const seen = new Set();
  let inActionSection = false;

  const addTodo = (rawText, done = false) => {
    if (todos.length >= 20) return;
    const text = cleanTodoPrefix(rawText);
    if (!text || text.length < 2) return;
    const key = text.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    todos.push({ id: createNoteTodoId(), text, done: Boolean(done) });
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) continue;

    // Markdown heading updates section context
    const headingMatch = trimmed.match(/^#{1,6}\s+(.*)$/);
    if (headingMatch) {
      inActionSection = ACTION_HEADING_RE.test(headingMatch[1]);
      continue;
    }

    // Markdown checkbox always wins and preserves done state
    const cbMatch = rawLine.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (cbMatch) {
      addTodo(cbMatch[2], cbMatch[1].toLowerCase() === 'x');
      continue;
    }

    const isBullet = /^\s*(?:[-*+]|\d+[.)、])\s+/.test(rawLine);
    const bodyText = stripInlineMarkdown(trimmed.replace(/^\s*(?:[-*+]|\d+[.)、])\s+/, ''));
    if (!bodyText || bodyText.length < 2) continue;

    if (META_LINE_RE.test(bodyText)) continue;

    if (isBullet) {
      if (inActionSection || ACTION_CUE_RE.test(bodyText) || (DATE_CUE_RE.test(bodyText) && bodyText.length >= 4)) {
        addTodo(bodyText, false);
      }
      continue;
    }

    // Non-bullet prose line: split into sentence fragments on Chinese/English sentence boundaries
    const segments = bodyText.split(/[。；;]+/).map((s) => s.trim()).filter((s) => s.length >= 2);
    for (const seg of segments) {
      if (META_LINE_RE.test(seg)) continue;
      if (ACTION_CUE_RE.test(seg) || (DATE_CUE_RE.test(seg) && seg.length >= 4)) {
        addTodo(seg, false);
      }
    }
  }

  return todos;
}

const GENERIC_TITLES = new Set(['新笔记', '无标题笔记', '未命名笔记', '笔记', '']);

export function buildOneSentenceSummary({ title = '', content = '', dates = [], amounts = [], todos = [] } = {}) {
  const cleaned = stripFencedCodeBlocks(content);
  const lines = cleaned.split(/\r?\n/);

  // 1. Prefer explicit conclusion / summary / theme lines
  for (const rawLine of lines) {
    const plain = stripInlineMarkdown(rawLine.replace(/^\s*(?:[-*+]|\d+[.)、])\s+/, ''));
    if (!plain) continue;
    const match = plain.match(/^(?:结论|摘要|总结|主题|核心|概要)\s*[:：]\s*(.+)$/);
    if (match && match[1].trim().length >= 4) {
      return truncateSentence(match[1].trim());
    }
  }

  // 2. Otherwise prefer first substantive non-heading, non-bullet, non-checkbox prose sentence
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^#{1,6}\s+/.test(trimmed)) continue;
    if (/^[-*_]{3,}$/.test(trimmed)) continue;
    if (/^>\s*/.test(trimmed)) continue;
    if (/^[-*+]\s+\[[ xX]\]/.test(trimmed)) continue;
    if (/^(?:[-*+]|\d+[.)、])\s+/.test(trimmed)) continue;

    const plain = stripInlineMarkdown(trimmed);
    if (!plain || META_LINE_RE.test(plain) || plain.length < 4) continue;
    const firstSentence = plain.split(/[。！？!?；;]/)[0]?.trim() || plain;
    if (firstSentence.length >= 4) {
      return truncateSentence(firstSentence);
    }
  }

  // 3. Fallback synthesis when note consists solely of bullets/todos
  const cleanTitle = stripInlineMarkdown(title);
  const hasTitle = !GENERIC_TITLES.has(cleanTitle);
  const extras = [];
  if (dates.length > 0) extras.push(`涉及日期 ${dates.slice(0, 2).join('、')}`);
  if (amounts.length > 0) extras.push(`金额 ${amounts.slice(0, 2).join('、')}`);

  if (todos.length > 0) {
    const sample = todos.slice(0, 2).map((t) => t.text).join('；');
    const head = hasTitle ? `《${cleanTitle}》整理出 ${todos.length} 项待办` : `已提取 ${todos.length} 项待办`;
    const tail = extras.length > 0 ? `，${extras.join('，')}` : '';
    return truncateSentence(`${head}（${sample}${todos.length > 2 ? '等' : ''}）${tail}`);
  }

  if (hasTitle) {
    const tail = extras.length > 0 ? `，${extras.join('，')}` : '';
    return truncateSentence(`记录了「${cleanTitle}」相关内容${tail}`);
  }

  if (extras.length > 0) {
    return truncateSentence(`笔记记录${extras.join('，')}`);
  }

  return '';
}

function truncateSentence(text, maxLen = 96) {
  const clean = String(text || '').replace(/\s+/g, ' ').replace(/[。；;]+$/, '').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return `${clean}。`;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

const NOTE_TAG_SYNONYM_GROUPS = [
  ['工作', '办公', '职场', '项目', '上班', '业务'],
  ['学习', '读书', '教程', '课程', '进修', '笔记', '复习', '知识'],
  ['生活', '日常', '家庭', '个人', '健康', '作息'],
  ['购物', '采购', '买买买', '消费', '下单', '网购'],
  ['灵感', '想法', '创意', '点子', '随笔', '脑暴', '思考'],
  ['待办', '任务', '清单', '行动项', 'todo'],
  ['财务', '预算', '报销', '账单', '记账', '发票', '费用'],
  ['会议', '纪要', '周会', '例会', '评审', '复盘'],
  ['产品', '需求', '研发', '开发', '技术', '上线'],
  ['旅行', '出差', '出行', '旅游', '行程'],
];

const BUILTIN_TAG_RULES = [
  { tag: '工作', keywords: ['工作', '办公', '职场', '项目', '客户', '汇报', '周报', '日报', '排期', '进度', '部门', '同事', '老板', '合同', 'kpi', 'okr', 'ddl'] },
  { tag: '会议', keywords: ['会议', '纪要', '周会', '例会', '评审', '对齐', '讨论', '参会', '复盘', '同步会'] },
  { tag: '产品', keywords: ['产品', '需求', '路线图', '迭代', '上线', '研发', '接口', '设计稿', '原型', '前端', '后端', '联调', '发布', 'bug', '重构'] },
  { tag: '学习', keywords: ['学习', '读书', '教程', '课程', '笔记', '复习', '考试', '算法', '论文', '英语', '单词', '练习', '总结', '知识点'] },
  { tag: '生活', keywords: ['生活', '日常', '家庭', '个人', '锻炼', '跑步', '健身', '体检', '医院', '做饭', '水电', '物业', '房租', '休息', '睡觉', '周末'] },
  { tag: '购物', keywords: ['购物', '采购', '买', '购买', '下单', '快递', '清单', '淘宝', '京东', '超市', '补货', '纸巾', '咖啡', '测试机', '装备', '礼品'] },
  { tag: '财务', keywords: ['财务', '预算', '报销', '账单', '记账', '发票', '费用', '尾款', '报价', '付款', '缴费', '转账', '工资', '元', '万元', '¥', '$'] },
  { tag: '灵感', keywords: ['灵感', '想法', '创意', '点子', '随笔', '脑暴', '思考', '草稿', '假设', '构想', '方向'] },
  { tag: '旅行', keywords: ['旅行', '出差', '出行', '旅游', '行程', '机票', '高铁', '酒店', '住宿', '行李', '签证', '攻略'] },
  { tag: '待办', keywords: ['待办', 'todo', '行动项', '记得', '别忘', '需要', '务必', '准备', '跟进', '确认', '提交', '联系', '完成'] },
];

export function getTagSynonymGroupIndex(tag) {
  const lower = String(tag || '').replace(/^#/, '').trim().toLowerCase();
  if (!lower) return -1;
  for (let i = 0; i < NOTE_TAG_SYNONYM_GROUPS.length; i++) {
    if (NOTE_TAG_SYNONYM_GROUPS[i].some((term) => term.toLowerCase() === lower)) {
      return i;
    }
  }
  return -1;
}

function normalizeTagName(tag) {
  return String(tag || '').replace(/^#/, '').trim();
}

export function suggestNoteTags({
  title = '',
  content = '',
  todos = [],
  existingTags = [],
  knownTags = [],
  maxTags = 3,
} = {}) {
  const limit = Math.max(1, Math.min(5, Number(maxTags) || 3));
  const cleanedTitle = stripInlineMarkdown(title).toLowerCase();
  const cleanedBody = stripInlineMarkdown(stripFencedCodeBlocks(content)).toLowerCase();
  const todoText = (Array.isArray(todos) ? todos : [])
    .map((td) => (typeof td === 'string' ? td : (td?.text || td?.title || '')))
    .join(' ')
    .toLowerCase();

  const existingNorm = [];
  const existingSet = new Set();
  const usedGroups = new Set();
  for (const t of Array.isArray(existingTags) ? existingTags : []) {
    const clean = normalizeTagName(t);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (existingSet.has(key)) continue;
    existingSet.add(key);
    existingNorm.push(clean);
    const gIdx = getTagSynonymGroupIndex(clean);
    if (gIdx !== -1) usedGroups.add(gIdx);
  }

  // Deduplicate knownTags preserving order (most frequent / user-preferred first)
  const knownList = [];
  const knownSeen = new Set();
  const groupToKnownTag = new Map();
  for (const t of Array.isArray(knownTags) ? knownTags : []) {
    const clean = normalizeTagName(t);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (knownSeen.has(key)) continue;
    knownSeen.add(key);
    knownList.push(clean);
    const gIdx = getTagSynonymGroupIndex(clean);
    if (gIdx !== -1 && !groupToKnownTag.has(gIdx)) {
      groupToKnownTag.set(gIdx, clean);
    }
  }

  const scores = new Map(); // canonicalLower -> { label, score, groupIdx }
  const addScore = (candidateLabel, points) => {
    const clean = normalizeTagName(candidateLabel);
    if (!clean || points <= 0) return;
    const groupIdx = getTagSynonymGroupIndex(clean);
    // Prefer reusing an existing user tag within the same synonym group
    const resolved = groupIdx !== -1 && groupToKnownTag.has(groupIdx)
      ? groupToKnownTag.get(groupIdx)
      : clean;
    const key = resolved.toLowerCase();
    if (existingSet.has(key)) return;
    if (groupIdx !== -1 && usedGroups.has(groupIdx)) return;

    const bucketKey = groupIdx !== -1 ? `group:${groupIdx}` : `tag:${key}`;
    const prev = scores.get(bucketKey);
    if (prev) {
      prev.score += points;
    } else {
      scores.set(bucketKey, { label: resolved, score: points, groupIdx });
    }
  };

  // 1. Reuse existing known tags directly found in title or body
  for (const known of knownList) {
    const kw = known.toLowerCase();
    if (kw.length < 2) continue;
    if (cleanedTitle.includes(kw)) addScore(known, 6);
    if (cleanedBody.includes(kw)) addScore(known, 3);
    if (todoText.includes(kw)) addScore(known, 2);
  }

  // 2. Match builtin taxonomy rules (automatically resolved to known synonym tags if present)
  for (const rule of BUILTIN_TAG_RULES) {
    let pts = 0;
    for (const kw of rule.keywords) {
      const k = kw.toLowerCase();
      if (cleanedTitle.includes(k)) pts += 5;
      if (cleanedBody.includes(k)) pts += 2;
      if (todoText && todoText.includes(k)) pts += 1;
    }
    if (rule.tag === '待办' && Array.isArray(todos) && todos.length > 0) {
      pts += 3;
    }
    if (pts > 0) {
      addScore(rule.tag, pts);
    }
  }

  // 3. Fallback when note has enough content but matched no specific keyword
  const totalTextLen = cleanedTitle.length + cleanedBody.length;
  if (scores.size === 0 && totalTextLen >= 4) {
    if (Array.isArray(todos) && todos.length > 0) addScore('待办', 1);
    else addScore('灵感', 1);
  }

  return Array.from(scores.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.label);
}

export const localRuleNoteOrganizer = {
  id: 'local-rules',
  label: '本地规则引擎',
  async organize({ title = '', content = '', existingTags = [], knownTags = [], existingTodos = [] } = {}) {
    const dates = extractKeyDates(content);
    const amounts = extractKeyAmounts(content);
    const todos = extractNoteTodos(content);
    const summary = buildOneSentenceSummary({ title, content, dates, amounts, todos });
    const suggestedTags = suggestNoteTags({
      title,
      content,
      todos: todos.length > 0 ? todos : existingTodos,
      existingTags,
      knownTags,
      maxTags: 3,
    });
    return {
      summary,
      todos,
      dates,
      amounts,
      suggestedTags,
      source: 'local-rules',
      sourceLabel: '本地规则引擎',
    };
  },
};

export function registerNoteOrganizerAdapter(adapter) {
  if (adapter === null || adapter === undefined) {
    customOrganizerAdapter = null;
    return;
  }
  if (typeof adapter.organize !== 'function') {
    throw new Error('AI 整理适配器必须实现 async organize(input) 方法');
  }
  customOrganizerAdapter = adapter;
}

export function getNoteOrganizerAdapter() {
  if (customOrganizerAdapter && typeof customOrganizerAdapter.organize === 'function') {
    return customOrganizerAdapter;
  }
  const globalAdapter = typeof globalThis !== 'undefined' ? globalThis.__CLEARNOTE_AI_ORGANIZER__ : null;
  if (globalAdapter && typeof globalAdapter.organize === 'function') {
    return globalAdapter;
  }
  return localRuleNoteOrganizer;
}

function normalizeOrganizerOutput(raw, adapter) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const rawTags = Array.isArray(data.suggestedTags)
    ? data.suggestedTags
    : (Array.isArray(data.tags) ? data.tags : []);
  const suggestedTags = [];
  const seenTag = new Set();
  for (const t of rawTags) {
    const clean = normalizeTagName(t);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenTag.has(key)) continue;
    seenTag.add(key);
    suggestedTags.push(clean);
    if (suggestedTags.length >= 3) break;
  }
  return {
    summary: typeof data.summary === 'string' ? data.summary.trim() : '',
    todos: normalizeOrganizedTodos(data.todos),
    dates: Array.isArray(data.dates)
      ? data.dates.map((d) => String(d || '').trim()).filter(Boolean).slice(0, 8)
      : [],
    amounts: Array.isArray(data.amounts)
      ? data.amounts.map((a) => String(a || '').trim()).filter(Boolean).slice(0, 8)
      : [],
    suggestedTags,
    source: typeof data.source === 'string' && data.source.trim()
      ? data.source.trim()
      : (adapter?.id || 'local-rules'),
    sourceLabel: typeof data.sourceLabel === 'string' && data.sourceLabel.trim()
      ? data.sourceLabel.trim()
      : (adapter?.label || '本地规则引擎'),
  };
}

export async function organizeNoteWithAdapter(input = {}, adapterOverride = null) {
  const adapter = adapterOverride && typeof adapterOverride.organize === 'function'
    ? adapterOverride
    : getNoteOrganizerAdapter();
  try {
    const raw = await adapter.organize(input);
    return normalizeOrganizerOutput(raw, adapter);
  } catch {
    if (adapter !== localRuleNoteOrganizer) {
      const fallback = await localRuleNoteOrganizer.organize(input);
      return normalizeOrganizerOutput(fallback, localRuleNoteOrganizer);
    }
    throw new Error('笔记整理失败');
  }
}

export function mergeOrganizedTodos(existingTodos = [], incomingTodos = [], mode = 'merge') {
  const normalizedIncoming = normalizeOrganizedTodos(incomingTodos);
  if (mode === 'replace') {
    return normalizedIncoming;
  }
  const merged = normalizeOrganizedTodos(existingTodos);
  const seen = new Set(merged.map((t) => t.text.toLowerCase()));
  for (const item of normalizedIncoming) {
    const key = item.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}
