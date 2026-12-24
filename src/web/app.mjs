/**
 * ClearNote UI Controller — List / Kanban / Eisenhower Matrix / Markdown Notepad / Pomodoro / Command Palette
 */
import {
  getLocalDateStr,
  addDaysToDateStr,
  getNextWeekdayDateStr,
  parseQuickTask,
} from '../shared/quick-parse.mjs';
import {
  createNoteTodoId,
  organizeNoteWithAdapter,
  mergeOrganizedTodos,
  suggestNoteTags,
} from '../shared/note-organizer.mjs';
import {
  searchAndRankNotes,
  searchNotesWithSemanticOption,
  hasSemanticSearchAdapter,
  highlightSearchText,
} from '../shared/note-search.mjs';
import {
  formatNoteToMarkdown,
  formatAllNotesToMarkdown,
  sanitizeExportFilename,
  validateImportBackupPayload,
  evaluateBackupReminder,
  formatBackupDateTime,
} from '../shared/note-export.mjs';
import { escapeHtml, renderMarkdown, toggleMarkdownChecklistLine } from './markdown.mjs';
import { createTransport } from './transport.mjs';

const ICONS = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
  flagFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  checkCircle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6m4-6v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  kanban: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6m20 0-3-3M9 2h6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  restore: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/></svg>',
};

const LIST_COLORS = ['#2F6FED', '#16A34A', '#D97706', '#D95338', '#0D9488', '#DB2777', '#64748B'];
const RECURRENCE_LABELS = { none: '不重复', daily: '每天', weekdays: '工作日', weekly: '每周', monthly: '每月' };
const VIEW_META = {
  inbox: { title: '收集箱', subtitle: '待整理的临时想法与事务' },
  today: { title: '今天', subtitle: '聚焦当下最重要的事' },
  upcoming: { title: '最近 7 天', subtitle: '提前规划本周日程' },
  flagged: { title: '重要星标', subtitle: '高关注度待办事项' },
  all: { title: '全部任务', subtitle: '所有未完成的事项' },
  notes: { title: '记事本', subtitle: '支持 Markdown 与互动清单' },
  completed: { title: '已完成', subtitle: '成就回顾与历史记录' },
  trash: { title: '回收站', subtitle: '删除的任务与笔记暂存区' },
};

const ui = {
  transport: null,
  state: null,
  view: 'all',
  layout: 'list', // 'list' | 'kanban' | 'matrix' | 'notes'
  activeListId: null,
  activeTag: null,
  filterPriority: null,
  hideCompleted: false,
  sortBy: 'order',
  selectedTaskId: null,
  selectedNoteId: null,
  noteSearch: '',
  noteFilterTag: null,
  noteOnlyUnfinishedTodos: false,
  noteSemanticSearch: false,
  noteSemanticScores: null,
  noteSearchTimer: null,
  noteSearchComposing: false,
  noteTagSuggestions: {},
  dismissedAutoTags: {},
  noteEditorMode: 'split', // 'edit' | 'split' | 'preview'
  noteStructuredCollapsed: false,
  noteTodoComposerOpen: false,
  organizePreview: null,
  mobileNoteEditing: false,
  mobileKanbanStatus: 'todo',
  sidebarOpen: false,
  inspectorDescPreview: false,
  pomoOpen: false,
  pomoMode: 'focus', // 'focus' | 'shortBreak' | 'longBreak'
  pomoRunning: false,
  pomoSecondsLeft: 25 * 60,
  pomoTaskId: null,
  pomoTimerId: null,
  cmdOpen: false,
  cmdQuery: '',
  cmdIndex: 0,
  modal: null, // null | 'list' | 'settings' | 'confirm-trash'
  editingListId: null,
  noteSaveTimer: null,
  noteSaveStatus: '',
  taskDescSaveTimer: null,
  taskDescSaveStatus: '',
  pendingTaskDesc: null,
  taskTitleSaveTimer: null,
  _lastRenderedTaskId: null,
  _lastRenderedNoteId: null,
  _lastRenderedViewKey: '',
  dragTaskId: null,
  pollTimer: null,
  hostTheme: null,
  draft: {
    title: '',
    listId: null,
    listTouched: false,
    tags: [],
    priority: 4,
    dueDate: null,
    dueTouched: false,
    openPopover: null, // null | 'list' | 'tags' | 'due' | 'prio'
    newTagInput: '',
    newListName: '',
    newListColor: LIST_COLORS[0],
  },
  migrationImportMode: 'merge',
  pendingImport: null,
  importError: '',
  lastExportResult: null,
  lastMdExportResult: null,
  backupReminderDismissed: false,
  showPasteImport: false,
  pasteImportText: '',
  importPathValue: '',
};

function getAllKnownTags() {
  const seen = new Set();
  for (const t of ui.state?.tasks || []) {
    if (t.deletedAt) continue;
    for (const tg of t.tags || []) {
      const clean = String(tg || '').trim();
      if (clean) seen.add(clean);
    }
  }
  for (const n of ui.state?.notes || []) {
    if (n.deletedAt) continue;
    for (const tg of n.tags || []) {
      const clean = String(tg || '').trim();
      if (clean) seen.add(clean);
    }
  }
  for (const tg of ui.draft.tags || []) {
    const clean = String(tg || '').trim();
    if (clean) seen.add(clean);
  }
  return Array.from(seen).sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

function getEffectiveDraftListId() {
  if (ui.draft.listTouched && ui.draft.listId) return ui.draft.listId;
  return ui.activeListId || 'inbox';
}

function getEffectiveDraftDueDate() {
  if (ui.draft.dueTouched) return ui.draft.dueDate;
  if (ui.view === 'today' && !ui.activeListId) return getLocalDateStr();
  return null;
}

function resetDraftDefaults() {
  ui.draft.listTouched = false;
  ui.draft.listId = null;
  ui.draft.dueTouched = false;
  ui.draft.dueDate = null;
  ui.draft.openPopover = null;
}

function getRoot() {
  return document.getElementById('app');
}

function getEffectiveTheme() {
  const pref = ui.state?.settings?.theme || 'system';
  if (pref === 'light' || pref === 'dark') return pref;
  if (ui.hostTheme === 'dark' || ui.hostTheme === 'light') return ui.hostTheme;
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

function applyTheme() {
  const pref = ui.state?.settings?.theme || 'system';
  const effective = getEffectiveTheme();
  const root = document.documentElement;
  root.dataset.theme = effective;
  root.dataset.themeSource = (pref === 'light' || pref === 'dark') ? 'manual' : 'host';
  root.style.colorScheme = effective;
}

function showToast(message, actionLabel = null, actionFn = null, durationMs = 3200) {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (actionLabel && typeof actionFn === 'function') {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      actionFn();
      el.remove();
    });
    el.appendChild(btn);
  }
  container.appendChild(el);
  setTimeout(() => el.remove(), durationMs);
}

function applyStateSnapshot(nextState) {
  if (!nextState || nextState.unchanged) return;
  if (nextState.lists && nextState.tasks && nextState.notes) {
    if (ui.pendingTaskDesc) {
      const target = nextState.tasks.find((t) => t.id === ui.pendingTaskDesc.taskId);
      if (target) target.description = ui.pendingTaskDesc.description;
    }
    ui.state = nextState;
    applyTheme();
  }
}

async function invoke(tool, args = {}, skipRender = false) {
  try {
    const res = await ui.transport.callTool(tool, args);
    const sc = res?.structuredContent;
    if (sc?.state) applyStateSnapshot(sc.state);
    else if (sc?.lists && sc?.tasks) applyStateSnapshot(sc);
    if (!skipRender) render();
    return sc;
  } catch (err) {
    showToast(`操作失败：${err.message || err}`);
    throw err;
  }
}

function formatDueLabel(dueDate, dueTime) {
  if (!dueDate) return null;
  const todayStr = getLocalDateStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  let text = dueDate.slice(5);
  let cls = '';
  if (dueDate < todayStr) {
    text = `逾期 ${dueDate.slice(5)}`;
    cls = 'overdue';
  } else if (dueDate === todayStr) {
    text = '今天';
    cls = 'today';
  } else if (dueDate === tomorrowStr) {
    text = '明天';
  }
  if (dueTime) text += ` ${dueTime}`;
  return { text, cls };
}

function getFilteredTasks() {
  const all = ui.state?.tasks || [];
  const todayStr = getLocalDateStr();
  const weekEndStr = addDaysToDateStr(todayStr, 7);

  let items = all.filter((t) => {
    if (ui.view === 'trash') return Boolean(t.deletedAt);
    if (t.deletedAt) return false;
    if (ui.activeListId) return t.listId === ui.activeListId;
    if (ui.view === 'completed') return t.status === 'done';
    if (ui.view === 'inbox') return t.listId === 'inbox';
    if (ui.view === 'today') {
      const dueOrOverdue = t.dueDate && t.dueDate <= todayStr;
      const doneToday = t.status === 'done' && t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr;
      return Boolean(dueOrOverdue || doneToday);
    }
    if (ui.view === 'upcoming') return Boolean(t.dueDate && t.dueDate > todayStr && t.dueDate <= weekEndStr);
    if (ui.view === 'flagged') return t.flagged;
    return true; // 'all' or fallback
  });

  if (ui.view !== 'trash') {
    if (ui.hideCompleted && ui.view !== 'completed') {
      items = items.filter((t) => t.status !== 'done');
    }
    if (ui.activeTag) {
      items = items.filter((t) => (t.tags || []).includes(ui.activeTag));
    }
    if (ui.filterPriority) {
      items = items.filter((t) => t.priority === ui.filterPriority);
    }
  }

  items = items.slice();
  items.sort((a, b) => {
    if (ui.sortBy === 'priority') {
      return a.priority - b.priority || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.order - b.order;
    }
    if (ui.sortBy === 'dueDate') {
      return (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.priority - b.priority || a.order - b.order;
    }
    if (ui.sortBy === 'createdAt') {
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    }
    return (a.order ?? 0) - (b.order ?? 0) || a.priority - b.priority;
  });
  return items;
}

function getAllNoteKnownTags() {
  const counts = new Map();
  for (const n of ui.state?.notes || []) {
    if (n.deletedAt) continue;
    for (const tg of n.tags || []) {
      const clean = String(tg || '').replace(/^#/, '').trim();
      if (clean) counts.set(clean, (counts.get(clean) || 0) + 2);
    }
  }
  for (const t of ui.state?.tasks || []) {
    if (t.deletedAt) continue;
    for (const tg of t.tags || []) {
      const clean = String(tg || '').replace(/^#/, '').trim();
      if (clean) counts.set(clean, (counts.get(clean) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([tg]) => tg);
}

function getNoteTagFilterStats() {
  const counts = new Map();
  let total = 0;
  let unfinishedCount = 0;
  for (const n of ui.state?.notes || []) {
    if (n.deletedAt) continue;
    if (ui.activeTag && !(n.tags || []).includes(ui.activeTag)) continue;
    total += 1;
    if (Array.isArray(n.todos) && n.todos.some((td) => !td.done)) {
      unfinishedCount += 1;
    }
    const seen = new Set();
    for (const tg of n.tags || []) {
      const clean = String(tg || '').replace(/^#/, '').trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      counts.set(clean, (counts.get(clean) || 0) + 1);
    }
  }
  const tags = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  return { total, unfinishedCount, tags };
}

function refreshNoteTagSuggestions(note) {
  if (!note || !note.id) return [];
  const dismissed = ui.dismissedAutoTags[note.id] || new Set();
  const suggestions = suggestNoteTags({
    title: note.title || '',
    content: note.content || '',
    todos: note.todos || [],
    existingTags: note.tags || [],
    knownTags: getAllNoteKnownTags(),
    maxTags: 3,
  }).filter((tg) => !dismissed.has(tg.toLowerCase()));
  ui.noteTagSuggestions[note.id] = suggestions;
  return suggestions;
}

function renderTagSuggestionsHtml(suggestions) {
  if (!Array.isArray(suggestions) || suggestions.length === 0) return '';
  return `<span class="note-tag-suggest-label">推荐</span>` + suggestions
    .map((tg) => `<button type="button" class="note-tag-suggest" data-note-tag-accept="${escapeHtml(tg)}" title="点击添加标签">+ #${escapeHtml(tg)}</button>`)
    .join('');
}

function getFilteredNoteResults() {
  const notes = ui.state?.notes || [];
  let items = notes.filter((n) => (ui.view === 'trash' ? Boolean(n.deletedAt) : !n.deletedAt));
  if (ui.activeTag && ui.view !== 'trash') {
    items = items.filter((n) => (n.tags || []).includes(ui.activeTag));
  }
  if (ui.view !== 'trash' && ui.noteFilterTag) {
    items = items.filter((n) => (n.tags || []).includes(ui.noteFilterTag));
  }
  if (ui.view !== 'trash' && ui.noteOnlyUnfinishedTodos) {
    items = items.filter((n) => Array.isArray(n.todos) && n.todos.some((td) => !td.done));
  }
  const semanticScores = ui.noteSemanticSearch && hasSemanticSearchAdapter() ? ui.noteSemanticScores : null;
  return searchAndRankNotes(items, ui.noteSearch, { semanticScores });
}

function getFilteredNotes() {
  return getFilteredNoteResults().items.map((r) => r.note);
}

function renderNoteCardsHtml(results, activeId) {
  if (!Array.isArray(results) || results.length === 0) {
    if (ui.noteSearch.trim() || ui.noteFilterTag || ui.noteOnlyUnfinishedTodos) {
      return `<div class="empty-state" style="padding:28px 12px"><p>未找到匹配的笔记</p><p style="margin-top:4px;font-size:11.5px">可尝试清空搜索或切换筛选条件</p></div>`;
    }
    return `<div class="empty-state" style="padding:28px 10px"><p>暂无笔记，点击右上角 + 新建</p></div>`;
  }
  return results
    .map(({ note: n, matchedTerms, snippet }) => {
      const dateShort = (n.updatedAt || '').slice(5, 10);
      const todosArr = Array.isArray(n.todos) ? n.todos : [];
      const todosDone = todosArr.filter((td) => td.done).length;
      const todoBadge = todosArr.length > 0
        ? `<span class="note-card-todos${todosDone === todosArr.length ? ' done' : ''}">✓ ${todosDone}/${todosArr.length}</span>`
        : '';
      const tagsHtml = (n.tags || []).slice(0, 2)
        .map((tg) => `<span class="note-card-tag">${highlightSearchText(`#${tg}`, matchedTerms)}</span>`)
        .join('');
      const metaLeft = tagsHtml || escapeHtml(n.folder || '笔记');
      return `
        <button type="button" class="note-card${activeId === n.id ? ' active' : ''}" data-color="${escapeHtml(n.color || 'default')}" data-select-note="${escapeHtml(n.id)}">
          <div class="note-card-title">
            ${n.pinned ? `<span style="color:var(--accent)">${ICONS.pin}</span>` : ''}
            <span>${highlightSearchText(n.title || '无标题笔记', matchedTerms)}</span>
          </div>
          <div class="note-card-excerpt">${highlightSearchText(snippet || '空白笔记…', matchedTerms)}</div>
          <div class="note-card-meta">
            <span class="note-card-meta-left">${metaLeft}${todoBadge}</span>
            <span>${escapeHtml(dateShort)}</span>
          </div>
        </button>`;
    })
    .join('');
}

function updateNotesListDomOnly() {
  const scrollEl = document.getElementById('notes-list-scroll');
  if (!scrollEl) return;
  const searchRes = getFilteredNoteResults();
  scrollEl.innerHTML = renderNoteCardsHtml(searchRes.items, ui.selectedNoteId);
  const clearBtn = document.getElementById('notes-search-clear-btn');
  if (clearBtn) clearBtn.classList.toggle('hidden', !ui.noteSearch);
}

function getPomoDuration(mode) {
  const s = ui.state?.settings || {};
  if (mode === 'shortBreak') return (s.shortBreakMinutes || 5) * 60;
  if (mode === 'longBreak') return (s.longBreakMinutes || 15) * 60;
  return (s.pomodoroMinutes || 25) * 60;
}

function formatTimer(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
  } catch {
    // Ignore audio errors
  }
}

function updatePomoDomOnly() {
  const pillText = document.getElementById('pomo-pill-text');
  const pill = document.getElementById('pomo-toggle-btn');
  const timeEl = document.getElementById('pomo-time-display');
  const ring = document.getElementById('pomo-ring-progress');
  const str = formatTimer(ui.pomoSecondsLeft);
  if (pillText) pillText.textContent = str;
  if (pill) pill.classList.toggle('running', ui.pomoRunning);
  if (timeEl) timeEl.textContent = str;
  if (ring) {
    const total = getPomoDuration(ui.pomoMode);
    const circ = 2 * Math.PI * 64;
    const ratio = Math.max(0, Math.min(1, ui.pomoSecondsLeft / total));
    ring.style.strokeDasharray = `${circ}`;
    ring.style.strokeDashoffset = `${circ * (1 - ratio)}`;
  }
}

function stopPomoInterval() {
  if (ui.pomoTimerId) {
    clearInterval(ui.pomoTimerId);
    ui.pomoTimerId = null;
  }
  ui.pomoRunning = false;
}

function startOrPausePomo() {
  if (ui.pomoRunning) {
    stopPomoInterval();
    render();
    return;
  }
  ui.pomoRunning = true;
  ui.pomoTimerId = setInterval(async () => {
    if (ui.pomoSecondsLeft <= 1) {
      stopPomoInterval();
      const finishedMode = ui.pomoMode;
      const mins = Math.round(getPomoDuration(finishedMode) / 60);
      playChime();
      await invoke('record_pomodoro', {
        taskId: finishedMode === 'focus' ? ui.pomoTaskId : null,
        durationMinutes: mins,
        mode: finishedMode,
      });
      showToast(finishedMode === 'focus' ? `已完成 1 个专注番茄（${mins} 分钟）` : '休息结束，准备开始下一轮专注');
      ui.pomoMode = finishedMode === 'focus' ? 'shortBreak' : 'focus';
      ui.pomoSecondsLeft = getPomoDuration(ui.pomoMode);
      render();
      return;
    }
    ui.pomoSecondsLeft -= 1;
    updatePomoDomOnly();
  }, 1000);
  render();
}

function switchPomoMode(mode) {
  stopPomoInterval();
  ui.pomoMode = mode;
  ui.pomoSecondsLeft = getPomoDuration(mode);
  render();
}

function renderListName(listId) {
  if (!listId || listId === 'inbox') return { name: '收集箱', color: 'var(--text-muted)' };
  const l = (ui.state?.lists || []).find((x) => x.id === listId);
  return l ? { name: l.name, color: l.color } : { name: '收集箱', color: 'var(--text-muted)' };
}

function getHeaderInfo() {
  if (ui.activeListId) {
    const l = (ui.state?.lists || []).find((x) => x.id === ui.activeListId);
    return { title: l ? l.name : '自定义清单', subtitle: '自定义清单任务' };
  }
  if (ui.layout === 'notes' && ui.view !== 'trash') {
    return VIEW_META.notes;
  }
  return VIEW_META[ui.view] || VIEW_META.today;
}

function renderSidebar() {
  const stats = ui.state?.stats || {};
  const lists = ui.state?.lists || [];
  const tags = Object.entries(stats.byTag || {}).sort((a, b) => b[1] - a[1]);

  const smartItems = [
    { key: 'inbox', label: '收集箱', icon: ICONS.inbox, count: stats.inbox || 0 },
    { key: 'today', label: '今天', icon: ICONS.sun, count: stats.today || 0, overdue: (stats.overdue || 0) > 0 },
    { key: 'upcoming', label: '最近 7 天', icon: ICONS.calendar, count: stats.upcoming || 0 },
    { key: 'flagged', label: '重要星标', icon: ICONS.flag, count: stats.flagged || 0 },
    { key: 'all', label: '全部任务', icon: ICONS.layers, count: stats.all || 0 },
    { key: 'notes', label: '记事本', icon: ICONS.note, count: stats.notes || 0 },
    { key: 'completed', label: '已完成', icon: ICONS.checkCircle, count: stats.completed || 0 },
    { key: 'trash', label: '回收站', icon: ICONS.trash, count: stats.trash || 0 },
  ];

  return `
    <aside class="sidebar${ui.sidebarOpen ? ' open' : ''}" id="sidebar">
      <div class="sidebar-brand">
        <div class="brand-mark">
          <div class="brand-logo">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
          </div>
          <span>ClearNote</span>
        </div>
        <button class="icon-btn menu-btn" id="close-sidebar-btn" title="关闭菜单" aria-label="关闭菜单">${ICONS.x}</button>
      </div>
      <div class="sidebar-scroll">
        <div class="nav-section">
          ${smartItems
            .map((it) => {
              const isActive = !ui.activeListId && !ui.activeTag && ui.view === it.key;
              return `
                <button class="nav-item${isActive ? ' active' : ''}" data-nav-view="${it.key}">
                  ${it.icon}
                  <span class="nav-item-label">${it.label}</span>
                  ${it.count > 0 ? `<span class="nav-badge${it.overdue ? ' overdue' : ''}">${it.count}</span>` : ''}
                </button>`;
            })
            .join('')}
        </div>

        <div class="nav-section">
          <div class="nav-section-head">
            <span>自定义清单</span>
            <button class="nav-mini-btn" id="add-list-btn" title="新建清单" aria-label="新建清单">${ICONS.plus}</button>
          </div>
          ${lists
            .map((l) => {
              const count = stats.byList?.[l.id] || 0;
              const active = ui.activeListId === l.id;
              return `
                <div class="nav-item${active ? ' active' : ''}" data-nav-list="${escapeHtml(l.id)}" role="button" tabindex="0">
                  <span class="list-dot" style="background:${escapeHtml(l.color)}"></span>
                  <span class="nav-item-label">${escapeHtml(l.name)}</span>
                  <span class="nav-list-actions">
                    <button class="nav-mini-btn" data-edit-list="${escapeHtml(l.id)}" title="编辑清单" aria-label="编辑清单">${ICONS.edit}</button>
                    <button class="nav-mini-btn" data-delete-list="${escapeHtml(l.id)}" title="删除清单" aria-label="删除清单">${ICONS.trash}</button>
                  </span>
                  ${count > 0 ? `<span class="nav-badge">${count}</span>` : ''}
                </div>`;
            })
            .join('')}
        </div>

        ${
          tags.length > 0
            ? `<div class="nav-section">
                <div class="nav-section-head"><span>标签</span></div>
                <div class="tag-cloud">
                  ${tags
                    .slice(0, 18)
                    .map(
                      ([tg, cnt]) =>
                        `<button class="tag-chip-nav${ui.activeTag === tg ? ' active' : ''}" data-nav-tag="${escapeHtml(tg)}">#${escapeHtml(tg)} <span style="opacity:.6">${cnt}</span></button>`
                    )
                    .join('')}
                </div>
              </div>`
            : ''
        }
      </div>

      <div class="sidebar-footer">
        <span class="mode-pill" title="${escapeHtml(ui.state?.dataFile || ui.transport?.dataFile || '')}">
          <span class="mode-dot${ui.transport?.mode === 'offline' ? ' offline' : ''}"></span>
          ${escapeHtml(ui.transport?.modeLabel || '就绪')}
        </span>
        <button class="icon-btn" id="open-settings-btn" title="设置与备份" aria-label="设置与备份">${ICONS.settings}</button>
      </div>
    </aside>
  `;
}

function renderTopbar() {
  const info = getHeaderInfo();
  const isDark = getEffectiveTheme() === 'dark';
  return `
    <header class="topbar">
      <div class="topbar-left">
        <button class="icon-btn menu-btn" id="open-sidebar-btn" title="展开侧边栏" aria-label="展开侧边栏">${ICONS.menu}</button>
        <h1 class="view-title">${escapeHtml(info.title)}</h1>
        <span class="view-subtitle">${escapeHtml(info.subtitle)}</span>
      </div>
      <div class="topbar-right">
        <div class="view-switcher" role="tablist" aria-label="视图切换">
          <button class="view-tab${ui.layout === 'list' ? ' active' : ''}" data-layout="list" role="tab" aria-selected="${ui.layout === 'list'}">${ICONS.list}<span>清单</span></button>
          <button class="view-tab${ui.layout === 'kanban' ? ' active' : ''}" data-layout="kanban" role="tab" aria-selected="${ui.layout === 'kanban'}">${ICONS.kanban}<span>看板</span></button>
          <button class="view-tab${ui.layout === 'matrix' ? ' active' : ''}" data-layout="matrix" role="tab" aria-selected="${ui.layout === 'matrix'}">${ICONS.grid}<span>象限</span></button>
          <button class="view-tab${ui.layout === 'notes' ? ' active' : ''}" data-layout="notes" role="tab" aria-selected="${ui.layout === 'notes'}">${ICONS.note}<span>记事</span></button>
        </div>
        <button class="pomo-pill${ui.pomoRunning ? ' running' : ''}" id="pomo-toggle-btn" title="番茄钟专注计时器">
          ${ICONS.timer}<span class="pomo-pill-text" id="pomo-pill-text">${formatTimer(ui.pomoSecondsLeft)}</span>
        </button>
        <button class="icon-btn" id="open-cmd-btn" title="搜索与命令面板 (Ctrl+K)" aria-label="搜索">${ICONS.search}</button>
        <button class="icon-btn hide-xs" id="toggle-theme-btn" title="${isDark ? '切换到亮色主题' : '切换到暗色主题'}" aria-label="切换主题">${isDark ? ICONS.sun : ICONS.moon}</button>
      </div>
    </header>
  `;
}

function renderSubbar() {
  if (ui.layout === 'notes' || ui.view === 'trash') return '';
  return `
    <div class="subbar">
      <div class="filter-chips">
        <button class="chip-btn${ui.filterPriority === 1 ? ' active' : ''}" data-filter-prio="1">P1 紧急</button>
        <button class="chip-btn${ui.filterPriority === 2 ? ' active' : ''}" data-filter-prio="2">P2 重要</button>
        <button class="chip-btn${ui.filterPriority === 3 ? ' active' : ''}" data-filter-prio="3">P3 中</button>
        <button class="chip-btn${ui.hideCompleted ? ' active' : ''}" id="toggle-hide-done-btn">${ui.hideCompleted ? '已隐藏完成' : '隐藏已完成'}</button>
        ${ui.activeTag ? `<button class="chip-btn active" id="clear-tag-filter-btn">#${escapeHtml(ui.activeTag)} ×</button>` : ''}
      </div>
      <div class="subbar-right">
        <select class="select-mini" id="sort-select" aria-label="任务排序">
          <option value="order"${ui.sortBy === 'order' ? ' selected' : ''}>默认排序</option>
          <option value="priority"${ui.sortBy === 'priority' ? ' selected' : ''}>按优先级</option>
          <option value="dueDate"${ui.sortBy === 'dueDate' ? ' selected' : ''}>按截止日</option>
          <option value="createdAt"${ui.sortBy === 'createdAt' ? ' selected' : ''}>按创建时间</option>
        </select>
      </div>
    </div>
  `;
}

function renderQuickAddBar() {
  if (ui.view === 'trash' || ui.view === 'completed') return '';
  const lists = ui.state?.lists || [];
  const allTags = getAllKnownTags();
  const activeListId = getEffectiveDraftListId();
  const activeList = renderListName(activeListId);
  const effectiveDue = getEffectiveDraftDueDate();
  const dueInfo = effectiveDue ? formatDueLabel(effectiveDue, null) : null;
  const prio = ui.draft.priority || 4;
  const prioLabel = prio === 1 ? 'P1 紧急' : prio === 2 ? 'P2 重要' : prio === 3 ? 'P3 中' : '优先级';
  const todayStr = getLocalDateStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const nextMonStr = getNextWeekdayDateStr(1, new Date(), true);
  const openPop = ui.draft.openPopover;

  const listPopover = openPop === 'list' ? `
    <div class="qa-popover" data-qa-popover="list">
      <div class="qa-popover-title">选择所属清单</div>
      <div class="qa-option-list">
        <button type="button" class="qa-option${activeListId === 'inbox' ? ' active' : ''}" data-qa-pick-list="inbox">
          <span class="list-dot" style="background:var(--text-muted)"></span>
          <span>收集箱</span>
          ${activeListId === 'inbox' ? `<span class="qa-check">${ICONS.check}</span>` : ''}
        </button>
        ${lists.map((l) => `
          <button type="button" class="qa-option${activeListId === l.id ? ' active' : ''}" data-qa-pick-list="${escapeHtml(l.id)}">
            <span class="list-dot" style="background:${escapeHtml(l.color)}"></span>
            <span>${escapeHtml(l.name)}</span>
            ${activeListId === l.id ? `<span class="qa-check">${ICONS.check}</span>` : ''}
          </button>`).join('')}
      </div>
      <div class="qa-divider"></div>
      <div class="qa-inline-form" id="qa-new-list-form">
        <div class="qa-popover-title" style="padding:0">快速新建清单</div>
        <div class="qa-swatches">
          ${LIST_COLORS.map((c) => `
            <button type="button" class="swatch${ui.draft.newListColor === c ? ' active' : ''}" data-qa-list-color="${c}" style="background:${c}" aria-label="清单颜色"></button>`).join('')}
        </div>
        <div class="qa-inline-row">
          <input type="text" class="qa-inline-input" id="qa-new-list-name" value="${escapeHtml(ui.draft.newListName || '')}" placeholder="输入新清单名称…" />
          <button type="button" class="btn-primary" id="qa-create-list-btn" style="height:28px;padding:0 9px;font-size:12px">新建并选中</button>
        </div>
      </div>
    </div>` : '';

  const tagsPopover = openPop === 'tags' ? `
    <div class="qa-popover" data-qa-popover="tags">
      <div class="qa-popover-title">选择已有标签</div>
      ${allTags.length > 0 ? `
        <div class="qa-tag-grid">
          ${allTags.map((tg) => {
            const selected = (ui.draft.tags || []).includes(tg);
            return `<button type="button" class="qa-tag-chip${selected ? ' active' : ''}" data-qa-toggle-tag="${escapeHtml(tg)}">#${escapeHtml(tg)}${selected ? ' ✓' : ''}</button>`;
          }).join('')}
        </div>` : `<div style="font-size:12px;color:var(--text-muted);padding:2px 4px">暂无已有标签，可在下方新建</div>`}
      <div class="qa-divider"></div>
      <div class="qa-inline-form" id="qa-new-tag-form">
        <div class="qa-popover-title" style="padding:0">新建标签</div>
        <div class="qa-inline-row">
          <input type="text" class="qa-inline-input" id="qa-new-tag-input" value="${escapeHtml(ui.draft.newTagInput || '')}" placeholder="输入新标签名…" />
          <button type="button" class="btn-primary" id="qa-create-tag-btn" style="height:28px;padding:0 9px;font-size:12px">新建</button>
        </div>
      </div>
    </div>` : '';

  const duePopover = openPop === 'due' ? `
    <div class="qa-popover" data-qa-popover="due">
      <div class="qa-popover-title">截止日期</div>
      <div class="qa-option-list">
        <button type="button" class="qa-option${effectiveDue === todayStr ? ' active' : ''}" data-qa-pick-due="${todayStr}">${ICONS.sun}<span>今天</span></button>
        <button type="button" class="qa-option${effectiveDue === tomorrowStr ? ' active' : ''}" data-qa-pick-due="${tomorrowStr}">${ICONS.calendar}<span>明天</span></button>
        <button type="button" class="qa-option${effectiveDue === nextMonStr ? ' active' : ''}" data-qa-pick-due="${nextMonStr}">${ICONS.calendar}<span>下周一</span></button>
      </div>
      <div class="qa-divider"></div>
      <div class="qa-inline-row">
        <input type="date" class="qa-inline-input" id="qa-due-date-input" value="${escapeHtml(effectiveDue || '')}" />
        <button type="button" class="btn-secondary" data-qa-pick-due="" style="height:28px;padding:0 8px;font-size:12px">清除</button>
      </div>
    </div>` : '';

  const prioPopover = openPop === 'prio' ? `
    <div class="qa-popover align-right" data-qa-popover="prio">
      <div class="qa-popover-title">优先级</div>
      <div class="qa-option-list">
        ${[
          [1, 'P1 紧急', 'var(--p1)'],
          [2, 'P2 重要', 'var(--p2)'],
          [3, 'P3 中等', 'var(--p3)'],
          [4, 'P4 普通', 'var(--p4)'],
        ].map(([val, lbl, col]) => `
          <button type="button" class="qa-option${prio === val ? ' active' : ''}" data-qa-pick-prio="${val}">
            <span class="list-dot" style="background:${col}"></span>
            <span>${lbl}</span>
            ${prio === val ? `<span class="qa-check">${ICONS.check}</span>` : ''}
          </button>`).join('')}
      </div>
    </div>` : '';

  return `
    <div class="quick-add-wrap">
      <form class="quick-add-card" id="quick-add-form">
        <div class="quick-add-top">
          <span style="color:var(--accent);display:grid;place-items:center;flex-shrink:0">${ICONS.plus}</span>
          <input class="quick-add-input" id="quick-add-input" type="text" value="${escapeHtml(ui.draft.title || '')}" placeholder="输入任务标题，按回车添加…" autocomplete="off" />
          <button type="submit" class="btn-primary" id="quick-add-submit">添加</button>
        </div>
        <div class="quick-add-toolbar">
          <div class="qa-picker-wrap">
            <button type="button" class="qa-trigger${openPop === 'list' ? ' active' : ''}" id="qa-list-btn" title="选择或新建清单">
              <span class="list-dot" style="background:${escapeHtml(activeList.color)};width:8px;height:8px"></span>
              <span>${escapeHtml(activeList.name)}</span>
            </button>
            ${listPopover}
          </div>
          <div class="qa-picker-wrap">
            <button type="button" class="qa-trigger${openPop === 'tags' || ui.draft.tags.length > 0 ? ' active' : ''}" id="qa-tags-btn" title="选择或新建标签">
              <span># 标签${ui.draft.tags.length > 0 ? ` (${ui.draft.tags.length})` : ''}</span>
            </button>
            ${tagsPopover}
          </div>
          <div class="qa-picker-wrap">
            <button type="button" class="qa-trigger${openPop === 'due' || dueInfo ? ' active' : ''}" id="qa-due-btn" title="设置截止日期">
              ${ICONS.calendar}
              <span>${dueInfo ? escapeHtml(dueInfo.text) : '截止日期'}</span>
            </button>
            ${duePopover}
          </div>
          <div class="qa-picker-wrap">
            <button type="button" class="qa-trigger${prio < 4 ? ` prio-${prio}` : ''}${openPop === 'prio' && prio === 4 ? ' active' : ''}" id="qa-prio-btn" title="设置优先级">
              ${ICONS.flag}
              <span>${prioLabel}</span>
            </button>
            ${prioPopover}
          </div>
        </div>
        ${ui.draft.tags.length > 0 ? `
          <div class="qa-tags-selected">
            ${ui.draft.tags.map((tg) => `
              <span class="tag-pill-rem">#${escapeHtml(tg)} <button type="button" data-qa-remove-tag="${escapeHtml(tg)}" aria-label="移除标签">×</button></span>`).join('')}
          </div>` : ''}
      </form>
    </div>
  `;
}

function renderTaskRow(task) {
  const isDone = task.status === 'done';
  const due = formatDueLabel(task.dueDate, task.dueTime);
  const listInfo = renderListName(task.listId);
  const subTotal = (task.subtasks || []).length;
  const subDone = (task.subtasks || []).filter((s) => s.done).length;
  const isSelected = ui.selectedTaskId === task.id;
  const isTrash = ui.view === 'trash';

  return `
    <div class="task-row${isDone ? ' done' : ''}${isSelected ? ' selected' : ''}" data-task-id="${escapeHtml(task.id)}" draggable="${isTrash ? 'false' : 'true'}">
      <button class="check-btn p${task.priority}${isDone ? ' checked' : ''}" data-toggle-task="${escapeHtml(task.id)}" title="${isDone ? '标为未完成' : '标为已完成'}" aria-label="切换完成状态">
        ${isDone ? ICONS.check : ''}
      </button>
      <div class="task-row-main">
        <div class="task-row-title">${escapeHtml(task.title)}</div>
        <div class="task-meta">
          ${task.priority <= 3 ? `<span class="meta-pill p${task.priority}">P${task.priority}</span>` : ''}
          ${task.status === 'in_progress' ? `<span class="meta-pill in-progress">进行中</span>` : ''}
          ${due ? `<span class="meta-pill ${due.cls}">${ICONS.calendar}${escapeHtml(due.text)}</span>` : ''}
          ${subTotal > 0 ? `<span class="meta-pill">${subDone}/${subTotal} 子任务</span>` : ''}
          ${task.recurrence && task.recurrence !== 'none' ? `<span class="meta-pill">${ICONS.repeat}${RECURRENCE_LABELS[task.recurrence] || ''}</span>` : ''}
          ${task.pomodoroCount > 0 ? `<span class="meta-pill">🍅 ${task.pomodoroCount}</span>` : ''}
          ${!ui.activeListId && task.listId !== 'inbox' ? `<span class="meta-pill"><span class="list-dot" style="background:${escapeHtml(listInfo.color)};width:6px;height:6px"></span>${escapeHtml(listInfo.name)}</span>` : ''}
          ${(task.tags || []).map((tg) => `<span class="meta-pill">#${escapeHtml(tg)}</span>`).join('')}
        </div>
      </div>
      <div class="task-row-actions">
        ${
          isTrash
            ? `<button class="btn-secondary" data-restore-task="${escapeHtml(task.id)}">${ICONS.restore}恢复</button>
               <button class="icon-btn" data-perm-delete-task="${escapeHtml(task.id)}" title="永久删除">${ICONS.trash}</button>`
            : `<button class="flag-btn${task.flagged ? ' flagged' : ''}" data-flag-task="${escapeHtml(task.id)}" title="${task.flagged ? '取消星标' : '标为重要'}" aria-label="重要星标">${task.flagged ? ICONS.flagFilled : ICONS.flag}</button>`
        }
      </div>
    </div>
  `;
}

function renderListView() {
  const tasks = getFilteredTasks();
  const todayStr = getLocalDateStr();
  let banner = '';
  if (ui.view === 'trash') {
    const trashedNotes = getFilteredNotes();
    banner = `
      <div class="trash-banner">
        <span>回收站中共有 ${tasks.length} 条任务、${trashedNotes.length} 篇笔记</span>
        ${tasks.length + trashedNotes.length > 0 ? `<button class="btn-danger" id="empty-trash-btn">清空回收站</button>` : ''}
      </div>
    `;
  }

  let body = '';
  if (tasks.length === 0 && ui.view !== 'trash') {
    body = `
      <div class="empty-state">
        ${ICONS.checkCircle}
        <h3>当前列表很清爽</h3>
        <p>在上方输入任务，支持 #标签、!p1、@明天 等快捷语法</p>
      </div>`;
  } else if (ui.view === 'today' && !ui.activeListId) {
    const overdue = tasks.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < todayStr);
    const active = tasks.filter((t) => t.status !== 'done' && (!t.dueDate || t.dueDate >= todayStr));
    const done = tasks.filter((t) => t.status === 'done');
    if (overdue.length) {
      body += `<div class="task-group"><div class="task-group-header overdue"><span>逾期提醒<span class="task-group-count">${overdue.length}</span></span></div>${overdue.map(renderTaskRow).join('')}</div>`;
    }
    if (active.length) {
      body += `<div class="task-group"><div class="task-group-header"><span>今日待办<span class="task-group-count">${active.length}</span></span></div>${active.map(renderTaskRow).join('')}</div>`;
    }
    if (done.length) {
      body += `<div class="task-group"><div class="task-group-header"><span>今日已完成<span class="task-group-count">${done.length}</span></span></div>${done.map(renderTaskRow).join('')}</div>`;
    }
  } else {
    body = tasks.map(renderTaskRow).join('');
  }

  if (ui.view === 'trash') {
    const trashedNotes = getFilteredNotes();
    if (trashedNotes.length > 0) {
      body += `<div class="task-group" style="margin-top:16px"><div class="task-group-header"><span>已删除笔记<span class="task-group-count">${trashedNotes.length}</span></span></div>${trashedNotes
        .map(
          (n) => `
        <div class="task-row">
          <div class="task-row-main">
            <div class="task-row-title">${escapeHtml(n.title)}</div>
            <div class="task-meta"><span class="meta-pill">笔记</span></div>
          </div>
          <div class="task-row-actions">
            <button class="btn-secondary" data-restore-note="${escapeHtml(n.id)}">${ICONS.restore}恢复</button>
            <button class="icon-btn" data-perm-delete-note="${escapeHtml(n.id)}" title="永久删除">${ICONS.trash}</button>
          </div>
        </div>`
        )
        .join('')}</div>`;
    }
  }

  return `${renderQuickAddBar()}${banner}<div class="task-list-container">${body}</div>`;
}

function renderKanbanView() {
  const tasks = getFilteredTasks();
  const cols = [
    { status: 'todo', label: '待处理', prev: null, next: 'in_progress' },
    { status: 'in_progress', label: '进行中', prev: 'todo', next: 'done' },
    { status: 'done', label: '已完成', prev: 'in_progress', next: null },
  ];
  const counts = {};
  for (const c of cols) counts[c.status] = tasks.filter((t) => t.status === c.status);

  return `
    ${renderQuickAddBar()}
    <div class="kanban-mobile-tabs">
      ${cols
        .map(
          (c) =>
            `<button class="chip-btn${ui.mobileKanbanStatus === c.status ? ' active' : ''}" data-kanban-tab="${c.status}">${c.label} (${counts[c.status].length})</button>`
        )
        .join('')}
    </div>
    <div class="kanban-wrap">
      ${cols
        .map((c) => {
          const colTasks = counts[c.status];
          return `
            <div class="kanban-col${ui.mobileKanbanStatus === c.status ? ' mobile-active' : ''}" data-kanban-col="${c.status}">
              <div class="kanban-col-head">
                <div class="kanban-col-title"><span class="status-dot ${c.status}"></span>${c.label}</div>
                <span class="nav-badge">${colTasks.length}</span>
              </div>
              <div class="kanban-cards">
                ${colTasks
                  .map((t) => {
                    const due = formatDueLabel(t.dueDate, t.dueTime);
                    return `
                      <div class="kanban-card${t.status === 'done' ? ' done' : ''}${ui.selectedTaskId === t.id ? ' selected' : ''}" draggable="true" data-task-id="${escapeHtml(t.id)}">
                        <div class="kanban-card-top">
                          <button class="check-btn p${t.priority}${t.status === 'done' ? ' checked' : ''}" data-toggle-task="${escapeHtml(t.id)}" aria-label="切换完成">${t.status === 'done' ? ICONS.check : ''}</button>
                          <div class="kanban-card-title">${escapeHtml(t.title)}</div>
                        </div>
                        <div class="kanban-card-foot">
                          <div class="task-meta" style="margin-top:0">
                            ${t.priority <= 3 ? `<span class="meta-pill p${t.priority}">P${t.priority}</span>` : ''}
                            ${due ? `<span class="meta-pill ${due.cls}">${escapeHtml(due.text)}</span>` : ''}
                          </div>
                          <div class="kanban-move-btns">
                            ${c.prev ? `<button class="move-btn" data-move-task="${escapeHtml(t.id)}" data-move-status="${c.prev}" title="移到上一列">←</button>` : ''}
                            ${c.next ? `<button class="move-btn" data-move-task="${escapeHtml(t.id)}" data-move-status="${c.next}" title="移到下一列">→</button>` : ''}
                          </div>
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>
              <form class="col-quick-add" data-col-add-form="${c.status}">
                <input type="text" placeholder="+ 在「${c.label}」新建…" />
                <button type="submit" class="btn-secondary" style="height:30px;padding:0 9px">加</button>
              </form>
            </div>`;
        })
        .join('')}
    </div>
  `;
}

function renderMatrixView() {
  const tasks = getFilteredTasks().filter((t) => t.status !== 'done');
  const quads = [
    { key: 'q1', title: 'I · 重要且紧急', hint: '立刻去做', important: true, urgent: true },
    { key: 'q2', title: 'II · 重要不紧急', hint: '计划推进', important: true, urgent: false },
    { key: 'q3', title: 'III · 紧急不重要', hint: '委派/速决', important: false, urgent: true },
    { key: 'q4', title: 'IV · 不重要不紧急', hint: '暂缓/删减', important: false, urgent: false },
  ];

  return `
    ${renderQuickAddBar()}
    <div class="matrix-grid">
      ${quads
        .map((q) => {
          const items = tasks.filter((t) => Boolean(t.important) === q.important && Boolean(t.urgent) === q.urgent);
          return `
            <div class="quadrant quadrant-${q.key}" data-quad-important="${q.important}" data-quad-urgent="${q.urgent}">
              <div class="quadrant-head">
                <span class="quadrant-badge">${q.title} (${items.length})</span>
                <span class="quadrant-hint">${q.hint}</span>
              </div>
              <div class="quadrant-list">
                ${items
                  .map(
                    (t) => `
                  <div class="quadrant-item" draggable="true" data-task-id="${escapeHtml(t.id)}">
                    <button class="check-btn p${t.priority}" data-toggle-task="${escapeHtml(t.id)}" aria-label="完成任务"></button>
                    <div style="flex:1;min-width:0">
                      <div style="font-weight:500;word-break:break-word">${escapeHtml(t.title)}</div>
                      ${t.dueDate ? `<div style="font-size:11px;color:var(--text-muted)">截止 ${escapeHtml(t.dueDate)}</div>` : ''}
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>
              <form class="col-quick-add" data-quad-add-form="${q.key}" data-quad-important="${q.important}" data-quad-urgent="${q.urgent}">
                <input type="text" placeholder="+ 添加到此象限…" />
                <button type="submit" class="btn-secondary" style="height:30px;padding:0 9px">加</button>
              </form>
            </div>`;
        })
        .join('')}
    </div>
  `;
}

function renderNotesView() {
  const searchRes = getFilteredNoteResults();
  const notes = searchRes.items.map((r) => r.note);
  const filterStats = getNoteTagFilterStats();
  const semanticReady = hasSemanticSearchAdapter();
  let active = notes.find((n) => n.id === ui.selectedNoteId);
  if (!active && ui.selectedNoteId && ui.view !== 'trash') {
    active = (ui.state?.notes || []).find((n) => n.id === ui.selectedNoteId && !n.deletedAt) || null;
  }
  if (!active && notes.length > 0 && !ui.mobileNoteEditing) {
    active = notes[0];
    ui.selectedNoteId = active.id;
  }
  const activeSuggestions = active ? refreshNoteTagSuggestions(active) : [];

  const noteColors = ['default', 'sand', 'sage', 'sky', 'rose'];

  return `
    <div class="notes-layout${ui.mobileNoteEditing ? ' mobile-editing' : ''}">
      <div class="notes-list-pane">
        <div class="notes-list-top">
          <div class="notes-search-wrap">
            <input class="notes-search" id="notes-search-input" type="text" value="${escapeHtml(ui.noteSearch)}" placeholder="搜索标题/正文/摘要/标签/待办…" autocomplete="off" />
            <button type="button" class="notes-search-clear${ui.noteSearch ? '' : ' hidden'}" id="notes-search-clear-btn" title="清空搜索" aria-label="清空搜索">${ICONS.x}</button>
          </div>
          <button type="button" class="notes-semantic-btn${ui.noteSemanticSearch && semanticReady ? ' active' : ''}" id="notes-semantic-toggle" title="${semanticReady ? '切换 AI 语义重排' : '未接入 AI 语义接口，当前使用本地加权排序'}">语义</button>
          <button type="button" class="btn-primary" id="new-note-btn" style="width:30px;min-width:30px;height:30px;padding:0;flex-shrink:0" title="新建笔记" aria-label="新建笔记">${ICONS.plus}</button>
        </div>
        <div class="notes-filter-bar" id="notes-filter-bar">
          <button type="button" class="notes-filter-pill${!ui.noteFilterTag && !ui.noteOnlyUnfinishedTodos ? ' active' : ''}" data-note-filter-all>全部 <span class="nf-count">${filterStats.total}</span></button>
          <button type="button" class="notes-filter-pill${ui.noteOnlyUnfinishedTodos ? ' active' : ''}" data-note-filter-unfinished>有未完成待办 <span class="nf-count">${filterStats.unfinishedCount}</span></button>
          ${filterStats.tags
            .map(
              ([tg, cnt]) =>
                `<button type="button" class="notes-filter-pill${ui.noteFilterTag === tg ? ' active' : ''}" data-note-filter-tag="${escapeHtml(tg)}">#${escapeHtml(tg)} <span class="nf-count">${cnt}</span></button>`
            )
            .join('')}
        </div>
        <div class="notes-list-scroll" id="notes-list-scroll">
          ${renderNoteCardsHtml(searchRes.items, active?.id || ui.selectedNoteId)}
        </div>
      </div>

      <div class="note-editor-pane">
        ${
          !active
            ? `<div class="empty-state">${ICONS.note}<h3>选择或新建一篇 Markdown 笔记</h3><p>支持实时预览、互动复选框以及一键转为待办任务</p></div>`
            : `
          <div class="note-editor-head">
            <div class="note-head-left">
              <button class="icon-btn note-back-btn" id="note-back-btn" title="返回笔记列表">${ICONS.back}</button>
              <div class="view-switcher">
                <button class="view-tab${ui.noteEditorMode === 'edit' ? ' active' : ''}" data-note-mode="edit">编辑</button>
                <button class="view-tab${ui.noteEditorMode === 'split' ? ' active' : ''}" data-note-mode="split">分栏</button>
                <button class="view-tab${ui.noteEditorMode === 'preview' ? ' active' : ''}" data-note-mode="preview">预览</button>
              </div>
              <span id="note-save-status" style="font-size:11.5px;color:var(--text-muted)">${escapeHtml(ui.noteSaveStatus || '已同步')}</span>
            </div>
            <div class="note-head-right">
              <button class="icon-btn${active.pinned ? ' active' : ''}" id="note-pin-btn" title="${active.pinned ? '取消置顶' : '置顶笔记'}">${ICONS.pin}</button>
              <button class="btn-secondary note-organize-btn" id="note-organize-btn" title="智能提取摘要、待办与关键日期/金额（不修改原文）">${ICONS.sparkles}一键整理</button>
              <button class="btn-secondary" id="note-to-task-btn" title="转为待办任务">转为待办</button>
              <button class="btn-secondary hide-xs" id="note-copy-md-btn" title="复制结构化 Markdown（含标签/摘要/待办）">复制 MD</button>
              <button class="btn-secondary hide-xs" id="note-export-md-btn" title="导出当前笔记为 .md 文件">导出 MD</button>
              ${ui.transport?.canMessageAgent ? `<button class="btn-secondary" id="note-send-agent-btn">${ICONS.send}发给 Agent</button>` : ''}
              <button class="icon-btn" id="note-delete-btn" title="移入回收站">${ICONS.trash}</button>
            </div>
          </div>
          <input class="note-title-input" id="note-title-input" value="${escapeHtml(active.title)}" placeholder="笔记标题…" />
          <div class="note-submeta">
            <div class="color-swatches" aria-label="笔记底色">
              ${noteColors
                .map(
                  (c) =>
                    `<button class="swatch${(active.color || 'default') === c ? ' active' : ''}" data-color="${c}" data-note-color="${c}" title="切换底色: ${c}"></button>`
                )
                .join('')}
            </div>
            <div class="note-tag-bar">
              ${(active.tags || [])
                .map(
                  (tg) =>
                    `<span class="note-tag-pill">#${escapeHtml(tg)}<button type="button" class="note-tag-remove" data-note-tag-remove="${escapeHtml(tg)}" title="移除标签" aria-label="移除标签 ${escapeHtml(tg)}">×</button></span>`
                )
                .join('')}
              <input type="text" id="note-tag-add-input" class="note-tag-add-input" placeholder="+ 标签…" />
            </div>
            ${
              !active.summary && !(active.todos && active.todos.length > 0) && !ui.noteTodoComposerOpen
                ? `<button type="button" class="note-mini-link" id="note-open-todos-btn">+ 笔记待办</button>`
                : ''
            }
            <div class="note-tag-suggestions${activeSuggestions.length ? '' : ' empty'}" id="note-tag-suggestions">${renderTagSuggestionsHtml(activeSuggestions)}</div>
          </div>
          ${(() => {
            const noteTodos = Array.isArray(active.todos) ? active.todos : [];
            const noteSummary = (active.summary || '').trim();
            const showPanel = Boolean(noteSummary || noteTodos.length > 0 || ui.noteTodoComposerOpen);
            if (!showPanel) return '';
            const doneCount = noteTodos.filter((td) => td.done).length;
            return `
              <div class="note-structured-panel${ui.noteStructuredCollapsed ? ' collapsed' : ''}" id="note-structured-panel">
                <div class="note-structured-head">
                  <button type="button" class="note-structured-toggle" id="note-structured-toggle-btn">
                    <span class="note-structured-caret">${ui.noteStructuredCollapsed ? '▸' : '▾'}</span>
                    <span>摘要与待办</span>
                    ${noteTodos.length > 0 ? `<span class="note-card-todos${doneCount === noteTodos.length ? ' done' : ''}">✓ ${doneCount}/${noteTodos.length}</span>` : ''}
                  </button>
                  <button type="button" class="note-mini-link" id="note-panel-reorg-btn">${ICONS.sparkles}重新整理</button>
                </div>
                ${ui.noteStructuredCollapsed ? '' : `
                  <div class="note-structured-body">
                    ${noteSummary ? `
                      <div class="note-summary-row">
                        <span class="note-summary-label">摘要</span>
                        <input type="text" id="note-summary-input" class="note-summary-input" value="${escapeHtml(noteSummary)}" placeholder="一句话摘要…" />
                        <button type="button" class="icon-btn note-row-action" id="note-clear-summary-btn" title="清除摘要">${ICONS.x}</button>
                      </div>
                    ` : ''}
                    ${noteTodos.length > 0 ? `
                      <div class="note-todos-list">
                        ${noteTodos.map((td) => `
                          <div class="note-todo-row${td.done ? ' done' : ''}">
                            <label class="note-todo-label">
                              <input type="checkbox" class="md-checkbox" data-note-todo-toggle="${escapeHtml(td.id)}"${td.done ? ' checked' : ''} />
                              <span>${escapeHtml(td.text)}</span>
                            </label>
                            <button type="button" class="icon-btn note-row-action" data-note-todo-delete="${escapeHtml(td.id)}" title="删除待办">${ICONS.x}</button>
                          </div>
                        `).join('')}
                      </div>
                    ` : ''}
                    <form class="note-todo-add-form" id="note-todo-add-form">
                      <input type="text" id="note-todo-new-input" class="note-todo-new-input" placeholder="+ 新增笔记待办，回车保存…" />
                      <button type="submit" class="btn-secondary note-todo-add-btn">添加</button>
                    </form>
                  </div>
                `}
              </div>`;
          })()}
          ${
            ui.noteEditorMode !== 'preview'
              ? `<div class="md-toolbar">
                  <button class="md-tool-btn" data-md-insert="h2">H2</button>
                  <button class="md-tool-btn" data-md-insert="bold">B</button>
                  <button class="md-tool-btn" data-md-insert="italic">I</button>
                  <button class="md-tool-btn" data-md-insert="task">- [ ] 清单</button>
                  <button class="md-tool-btn" data-md-insert="code">代码</button>
                  <button class="md-tool-btn" data-md-insert="quote">引用</button>
                </div>`
              : ''
          }
          <div class="note-body-grid mode-${ui.noteEditorMode}">
            ${
              ui.noteEditorMode !== 'preview'
                ? `<textarea class="note-textarea" id="note-content-input" placeholder="使用 Markdown 记录想法、会议纪要或 - [ ] 待办清单…">${escapeHtml(active.content || '')}</textarea>`
                : ''
            }
            ${
              ui.noteEditorMode !== 'edit'
                ? `<div class="note-preview" id="note-preview-area">${renderMarkdown(active.content || '', { interactiveCheckboxes: true })}</div>`
                : ''
            }
          </div>
        `
        }
      </div>
    </div>
  `;
}

function renderInspector() {
  const task = ui.selectedTaskId ? (ui.state?.tasks || []).find((t) => t.id === ui.selectedTaskId) : null;
  if (!task || ui.layout === 'notes') return `<aside class="inspector hidden" id="inspector"></aside>`;

  const lists = ui.state?.lists || [];
  const subTotal = (task.subtasks || []).length;
  const subDone = (task.subtasks || []).filter((s) => s.done).length;
  const pct = subTotal > 0 ? Math.round((subDone / subTotal) * 100) : 0;
  const todayStr = getLocalDateStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const nextMonStr = getNextWeekdayDateStr(1, new Date(), true);

  return `
    <aside class="inspector" id="inspector">
      <div class="inspector-head">
        <div style="display:flex;align-items:center;gap:8px">
          <button type="button" class="check-btn p${task.priority}${task.status === 'done' ? ' checked' : ''}" data-toggle-task="${escapeHtml(task.id)}" aria-label="完成任务">${task.status === 'done' ? ICONS.check : ''}</button>
          <span style="font-size:12.5px;font-weight:600;color:var(--text-secondary)">任务详情</span>
        </div>
        <div style="display:flex;align-items:center;gap:4px">
          <button type="button" class="flag-btn${task.flagged ? ' flagged' : ''}" data-flag-task="${escapeHtml(task.id)}" title="重要星标">${task.flagged ? ICONS.flagFilled : ICONS.flag}</button>
          <button type="button" class="icon-btn" id="close-inspector-btn" title="关闭详情">${ICONS.x}</button>
        </div>
      </div>

      <div class="inspector-scroll">
        <textarea class="insp-title" id="insp-title-input" rows="2">${escapeHtml(task.title)}</textarea>

        <div class="insp-field">
          <span class="insp-label">状态</span>
          <div class="pill-group">
            ${[
              ['todo', '待处理'],
              ['in_progress', '进行中'],
              ['done', '已完成'],
            ]
              .map(
                ([k, label]) =>
                  `<button type="button" class="seg-pill${task.status === k ? ' active' : ''}" data-insp-status="${k}">${label}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="insp-field">
          <span class="insp-label">优先级</span>
          <div class="pill-group">
            ${[1, 2, 3, 4]
              .map(
                (p) =>
                  `<button type="button" class="seg-pill p${p}${task.priority === p ? ' active' : ''}" data-insp-prio="${p}">P${p}${p === 1 ? ' 紧急' : p === 2 ? ' 重要' : p === 3 ? ' 中' : ' 低'}</button>`
              )
              .join('')}
          </div>
        </div>

        <div class="insp-row">
          <div class="insp-field">
            <span class="insp-label">所属清单</span>
            <div class="insp-list-row">
              <select class="insp-select" id="insp-list-select">
                <option value="inbox"${task.listId === 'inbox' ? ' selected' : ''}>收集箱</option>
                ${lists.map((l) => `<option value="${escapeHtml(l.id)}"${task.listId === l.id ? ' selected' : ''}>${escapeHtml(l.name)}</option>`).join('')}
              </select>
              <button type="button" class="icon-btn" id="insp-new-list-btn" style="width:30px;height:30px;border:1px solid var(--border)" title="新建清单" aria-label="新建清单">${ICONS.plus}</button>
            </div>
          </div>
          <div class="insp-field">
            <span class="insp-label">重复周期</span>
            <select class="insp-select" id="insp-recurrence-select">
              ${Object.entries(RECURRENCE_LABELS)
                .map(([k, lbl]) => `<option value="${k}"${task.recurrence === k ? ' selected' : ''}>${lbl}</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div class="insp-field">
          <span class="insp-label">截止日期与时间</span>
          <div class="insp-row">
            <input type="date" class="insp-input" id="insp-date-input" value="${escapeHtml(task.dueDate || '')}" />
            <input type="time" class="insp-input" id="insp-time-input" value="${escapeHtml(task.dueTime || '')}" />
          </div>
          <div class="pill-group">
            <button type="button" class="chip-btn" data-quick-date="${todayStr}">今天</button>
            <button type="button" class="chip-btn" data-quick-date="${tomorrowStr}">明天</button>
            <button type="button" class="chip-btn" data-quick-date="${nextMonStr}">下周一</button>
            <button type="button" class="chip-btn" data-quick-date="">清除</button>
          </div>
        </div>

        <div class="insp-field">
          <span class="insp-label">四象限属性</span>
          <div class="pill-group">
            <button type="button" class="seg-pill${task.important ? ' active' : ''}" id="insp-toggle-important">重要</button>
            <button type="button" class="seg-pill${task.urgent ? ' active' : ''}" id="insp-toggle-urgent">紧急</button>
          </div>
        </div>

        <div class="insp-field">
          <span class="insp-label">标签</span>
          <div class="tag-list-inline">
            ${(task.tags || [])
              .map(
                (tg) =>
                  `<span class="tag-pill-rem">#${escapeHtml(tg)} <button type="button" data-remove-tag="${escapeHtml(tg)}" aria-label="移除标签">×</button></span>`
              )
              .join('')}
          </div>
          ${(() => {
            const avail = getAllKnownTags().filter((tg) => !(task.tags || []).includes(tg));
            if (avail.length === 0) return '';
            return `<div class="insp-quick-tags"><span class="insp-quick-tags-label">快速添加已有标签</span>${avail
              .map((tg) => `<button type="button" class="qa-tag-chip" data-insp-pick-tag="${escapeHtml(tg)}">+ #${escapeHtml(tg)}</button>`)
              .join('')}</div>`;
          })()}
          <form style="display:flex;gap:6px" id="insp-add-tag-form">
            <input type="text" class="insp-input" id="insp-new-tag-input" placeholder="新建标签…" />
            <button type="submit" class="btn-secondary">添加</button>
          </form>
        </div>

        <div class="insp-field">
          <span class="insp-label"><span>子任务 (${subDone}/${subTotal})</span><span>${pct}%</span></span>
          ${subTotal > 0 ? `<div class="subtask-bar"><div class="subtask-bar-fill" style="width:${pct}%"></div></div>` : ''}
          <div class="subtask-list">
            ${(task.subtasks || [])
              .map(
                (s) => `
              <div class="subtask-item${s.done ? ' done' : ''}">
                <input type="checkbox" data-toggle-sub="${escapeHtml(s.id)}"${s.done ? ' checked' : ''} />
                <span>${escapeHtml(s.title)}</span>
                <button type="button" class="nav-mini-btn" data-del-sub="${escapeHtml(s.id)}" title="删除子任务">×</button>
              </div>`
              )
              .join('')}
          </div>
          <form style="display:flex;gap:6px" id="insp-add-sub-form">
            <input type="text" class="insp-input" id="insp-new-sub-input" placeholder="添加子步骤按回车…" />
            <button type="submit" class="btn-secondary">加</button>
          </form>
        </div>

        <div class="insp-field" id="insp-desc-field">
          <span class="insp-label">
            <span>备注（Markdown）<span id="insp-desc-status" class="insp-save-status">${escapeHtml(ui.taskDescSaveStatus || '')}</span></span>
            <button type="button" class="chip-btn${ui.inspectorDescPreview ? ' active' : ''}" id="insp-desc-toggle" style="font-size:11px;padding:1px 8px">${ui.inspectorDescPreview ? '编辑' : '预览'}</button>
          </span>
          ${
            ui.inspectorDescPreview
              ? `<div class="insp-desc-preview" id="insp-desc-preview">${
                  (task.description || '').trim()
                    ? renderMarkdown(task.description, { interactiveCheckboxes: true })
                    : '<div class="insp-desc-empty">暂无备注，点击右上角「编辑」或双击此处添加 Markdown 内容</div>'
                }</div>`
              : `<textarea class="insp-textarea" id="insp-desc-input" placeholder="支持 Markdown（标题、列表、- [ ] 复选框、表格、代码块、链接）…">${escapeHtml(task.description || '')}</textarea>`
          }
        </div>
      </div>

      <div class="inspector-foot">
        <div style="display:flex;gap:5px;flex-wrap:nowrap;min-width:0">
          <button type="button" class="btn-secondary" id="insp-start-pomo-btn" title="绑定番茄钟开始专注">${ICONS.timer}专注 (${task.pomodoroCount || 0})</button>
          <button type="button" class="btn-secondary" id="insp-agent-btn">${ICONS.send}${ui.transport?.canMessageAgent ? '发给 Agent' : '复制指令'}</button>
        </div>
        <button type="button" class="btn-danger" id="insp-delete-btn">${ICONS.trash}删除</button>
      </div>
    </aside>
  `;
}

function renderPomoPopover() {
  if (!ui.pomoOpen) return '';
  const total = getPomoDuration(ui.pomoMode);
  const circ = 2 * Math.PI * 64;
  const ratio = Math.max(0, Math.min(1, ui.pomoSecondsLeft / total));
  const activeTask = ui.pomoTaskId ? (ui.state?.tasks || []).find((t) => t.id === ui.pomoTaskId) : null;
  const openTasks = (ui.state?.tasks || []).filter((t) => !t.deletedAt && t.status !== 'done').slice(0, 20);

  return `
    <div class="pomo-popover" id="pomo-popover">
      <div class="pomo-modes">
        <button class="pomo-mode-btn${ui.pomoMode === 'focus' ? ' active' : ''}" data-pomo-mode="focus">专注</button>
        <button class="pomo-mode-btn${ui.pomoMode === 'shortBreak' ? ' active' : ''}" data-pomo-mode="shortBreak">短休</button>
        <button class="pomo-mode-btn${ui.pomoMode === 'longBreak' ? ' active' : ''}" data-pomo-mode="longBreak">长休</button>
      </div>
      <div class="pomo-ring-wrap">
        <svg viewBox="0 0 148 148" width="148" height="148">
          <circle cx="74" cy="74" r="64" fill="none" stroke="var(--bg-subtle)" stroke-width="8"/>
          <circle id="pomo-ring-progress" cx="74" cy="74" r="64" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" style="stroke-dasharray:${circ};stroke-dashoffset:${circ * (1 - ratio)};transition:stroke-dashoffset 0.5s linear"/>
        </svg>
        <div class="pomo-time" id="pomo-time-display">${formatTimer(ui.pomoSecondsLeft)}</div>
      </div>
      <div class="pomo-task-label">${activeTask ? `正在专注：${escapeHtml(activeTask.title)}` : `今日已完成 ${ui.state?.stats?.todayPomodoros || 0} 个番茄`}</div>
      <div style="margin-bottom:10px">
        <select class="insp-select" id="pomo-task-select" aria-label="绑定任务">
          <option value="">不绑定具体任务</option>
          ${openTasks.map((t) => `<option value="${escapeHtml(t.id)}"${ui.pomoTaskId === t.id ? ' selected' : ''}>${escapeHtml(t.title)}</option>`).join('')}
        </select>
      </div>
      <div class="pomo-controls">
        <button class="btn-primary" id="pomo-start-btn" style="min-width:96px">${ui.pomoRunning ? '暂停' : '开始专注'}</button>
        <button class="btn-secondary" id="pomo-reset-btn">重置</button>
      </div>
    </div>
  `;
}

function getCommandItems() {
  const q = ui.cmdQuery.trim().toLowerCase();
  const items = [];
  const actions = [
    { group: '快捷操作', label: '切换到「清单」视图', kbd: '1', run: () => { ui.layout = 'list'; } },
    { group: '快捷操作', label: '切换到「看板」视图', kbd: '2', run: () => { ui.layout = 'kanban'; } },
    { group: '快捷操作', label: '切换到「四象限」视图', kbd: '3', run: () => { ui.layout = 'matrix'; } },
    { group: '快捷操作', label: '切换到「Markdown 记事本」', kbd: '4', run: () => { ui.layout = 'notes'; ui.view = 'notes'; } },
    { group: '快捷操作', label: '新建 Markdown 笔记', kbd: 'N', run: async () => { await createNewNote(); } },
    { group: '快捷操作', label: ui.pomoRunning ? '暂停番茄钟' : '启动番茄钟', kbd: 'P', run: () => { ui.pomoOpen = true; startOrPausePomo(); } },
    { group: '快捷操作', label: '切换亮色 / 暗色主题', kbd: 'T', run: async () => { await toggleTheme(); } },
    { group: '快捷操作', label: '导出今日待办 Markdown', kbd: 'E', run: async () => { await exportTodayMd(); } },
    { group: '快捷操作', label: '导出全部笔记 Markdown', kbd: 'M', run: async () => { await exportAllNotesMd(); } },
    { group: '快捷操作', label: '导出数据与本地备份设置', kbd: 'B', run: () => { ui.modal = 'settings'; } },
  ];
  for (const a of actions) {
    if (!q || a.label.toLowerCase().includes(q)) items.push(a);
  }
  for (const t of (ui.state?.tasks || []).filter((x) => !x.deletedAt)) {
    if (!q || t.title.toLowerCase().includes(q) || (t.tags || []).some((g) => g.toLowerCase().includes(q))) {
      items.push({
        group: '任务',
        label: `${t.status === 'done' ? '[已完成] ' : ''}${t.title}`,
        kbd: `P${t.priority}`,
        run: () => {
          ui.selectedTaskId = t.id;
          if (ui.layout === 'notes') ui.layout = 'list';
        },
      });
    }
  }
  for (const n of (ui.state?.notes || []).filter((x) => !x.deletedAt)) {
    if (!q || n.title.toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q)) {
      items.push({
        group: '笔记',
        label: n.title,
        kbd: 'MD',
        run: () => {
          ui.layout = 'notes';
          ui.view = 'notes';
          ui.selectedNoteId = n.id;
          ui.mobileNoteEditing = true;
        },
      });
    }
  }
  return items.slice(0, 24);
}

function renderCommandPalette() {
  if (!ui.cmdOpen) return '';
  const items = getCommandItems();
  if (ui.cmdIndex >= items.length) ui.cmdIndex = 0;
  let lastGroup = '';
  return `
    <div class="backdrop" id="cmd-backdrop">
      <div class="modal" style="max-width:540px">
        <input class="cmd-input" id="cmd-input" type="text" value="${escapeHtml(ui.cmdQuery)}" placeholder="搜索任务、笔记或执行命令…" autocomplete="off" />
        <div class="cmd-list">
          ${
            items.length === 0
              ? `<div class="empty-state" style="padding:24px"><p>无匹配结果</p></div>`
              : items
                  .map((it, i) => {
                    const hdr = it.group !== lastGroup ? `<div class="cmd-group-label">${it.group}</div>` : '';
                    lastGroup = it.group;
                    return `${hdr}<button class="cmd-item${i === ui.cmdIndex ? ' active' : ''}" data-cmd-idx="${i}"><span class="cmd-item-title">${escapeHtml(it.label)}</span><span class="cmd-kbd">${escapeHtml(it.kbd)}</span></button>`;
                  })
                  .join('')
          }
        </div>
      </div>
    </div>
  `;
}

function renderModal() {
  if (!ui.modal) return '';
  if (ui.modal === 'list') {
    const editing = ui.editingListId ? (ui.state?.lists || []).find((l) => l.id === ui.editingListId) : null;
    const selectedColor = editing?.color || LIST_COLORS[0];
    return `
      <div class="backdrop" id="modal-backdrop">
        <form class="modal" id="list-modal-form" style="max-width:400px">
          <div class="modal-head">
            <span>${editing ? '编辑清单' : '新建清单'}</span>
            <button type="button" class="icon-btn" id="modal-close-btn">${ICONS.x}</button>
          </div>
          <div class="modal-body">
            <div class="insp-field">
              <span class="insp-label">清单名称</span>
              <input class="insp-input" id="list-name-input" value="${escapeHtml(editing?.name || '')}" placeholder="例如：研发冲刺、家庭生活…" required />
            </div>
            <div class="insp-field">
              <span class="insp-label">标识颜色</span>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${LIST_COLORS.map(
                  (c) =>
                    `<button type="button" class="swatch${c === selectedColor ? ' active' : ''}" data-pick-list-color="${c}" style="background:${c};width:24px;height:24px"></button>`
                ).join('')}
              </div>
              <input type="hidden" id="list-color-input" value="${escapeHtml(selectedColor)}" />
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-secondary" id="modal-cancel-btn">取消</button>
            <button type="submit" class="btn-primary">保存</button>
          </div>
        </form>
      </div>
    `;
  }

  if (ui.modal === 'settings') {
    const s = ui.state?.settings || {};
    const exp = ui.lastExportResult;
    const mdExp = ui.lastMdExportResult;
    const pend = ui.pendingImport;
    const modeLabel = ui.migrationImportMode === 'replace' ? '覆盖' : '合并';
    const canPathIo = ui.transport?.mode === 'mcp-app' || ui.transport?.mode === 'standalone';
    const reminder = evaluateBackupReminder(ui.state);
    const lastBackupLabel = reminder.lastBackupAt ? formatBackupDateTime(reminder.lastBackupAt) : '尚未备份';
    return `
      <div class="backdrop" id="modal-backdrop">
        <div class="modal" style="max-width:540px">
          <div class="modal-head">
            <span>设置与数据备份</span>
            <button type="button" class="icon-btn" id="modal-close-btn">${ICONS.x}</button>
          </div>
          <div class="modal-body">
            <div class="insp-field">
              <span class="insp-label">外观主题</span>
              <div class="pill-group">
                ${[
                  ['system', '跟随系统/宿主'],
                  ['light', '亮色纸感'],
                  ['dark', '深色护眼'],
                ]
                  .map(([k, lbl]) => `<button type="button" class="seg-pill${s.theme === k ? ' active' : ''}" data-set-theme="${k}">${lbl}</button>`)
                  .join('')}
              </div>
            </div>
            <div class="insp-row">
              <div class="insp-field">
                <span class="insp-label">专注时长（分钟）</span>
                <input type="number" min="1" max="120" class="insp-input" id="set-pomo-min" value="${s.pomodoroMinutes || 25}" />
              </div>
              <div class="insp-field">
                <span class="insp-label">短休息（分钟）</span>
                <input type="number" min="1" max="60" class="insp-input" id="set-short-min" value="${s.shortBreakMinutes || 5}" />
              </div>
            </div>
            <div class="insp-field">
              <span class="insp-label">导出数据与导入恢复</span>
              <div class="migration-box">
                <div class="backup-status-bar" id="backup-status-bar">
                  <span>上次 JSON 备份：<strong>${escapeHtml(lastBackupLabel)}</strong></span>
                  <span class="backup-status-badge${reminder.shouldRemind ? ' warn' : ' ok'}">${reminder.shouldRemind ? `超过 7 天未备份（${reminder.modifiedNotesCount} 篇有更新）` : (reminder.lastBackupAt ? '备份状态良好' : '建议导出一次备份')}</span>
                </div>
                <div class="pill-group">
                  <button type="button" class="btn-primary" id="btn-export-bundle">导出为 JSON（完整备份）</button>
                  <button type="button" class="btn-secondary" id="btn-export-notes-md">导出全部笔记 Markdown</button>
                  <button type="button" class="btn-secondary" id="btn-export-md">导出今日待办 MD</button>
                </div>
                ${exp ? `
                  <div class="migration-result" id="migration-export-result">
                    <div style="font-weight:600;color:var(--success)">✓ JSON 备份已生成（${exp.summary.lists} 清单 / ${exp.summary.tasks} 任务 / ${exp.summary.notes} 笔记 / ${exp.summary.pomodoroLog} 番茄记录）</div>
                    ${exp.savedPath ? `<div>已保存到本机：<code>${escapeHtml(exp.savedPath)}</code></div>` : `<div>文件名：<code>${escapeHtml(exp.filename)}</code>（已触发浏览器下载）</div>`}
                    <div class="pill-group">
                      ${exp.savedPath ? `<button type="button" class="btn-secondary" id="btn-copy-export-path" style="height:26px;font-size:11.5px">复制路径</button>` : ''}
                      <button type="button" class="btn-secondary" id="btn-copy-export-json" style="height:26px;font-size:11.5px">复制备份 JSON</button>
                    </div>
                  </div>` : ''}
                ${mdExp ? `
                  <div class="migration-result" id="md-export-result">
                    <div style="font-weight:600;color:var(--success)">✓ 已生成 ${mdExp.noteCount} 篇笔记的 Markdown（<code>${escapeHtml(mdExp.filename)}</code>）</div>
                    <div class="pill-group">
                      <button type="button" class="btn-secondary" id="btn-copy-export-md" style="height:26px;font-size:11.5px">复制全部 Markdown</button>
                    </div>
                  </div>` : ''}

                <div class="qa-divider"></div>

                <div class="insp-field" style="gap:5px">
                  <span class="insp-label">导入模式</span>
                  <div class="pill-group">
                    <button type="button" class="seg-pill${ui.migrationImportMode === 'merge' ? ' active' : ''}" data-import-mode="merge">合并导入（按 ID 去重）</button>
                    <button type="button" class="seg-pill${ui.migrationImportMode === 'replace' ? ' active' : ''}" data-import-mode="replace">覆盖导入（先自动留备份）</button>
                  </div>
                </div>

                <div class="pill-group">
                  <button type="button" class="btn-secondary" id="btn-import-json">选择 JSON 备份文件</button>
                  <button type="button" class="btn-secondary" id="btn-toggle-paste-import">${ui.showPasteImport ? '收起粘贴框' : '粘贴 JSON 导入'}</button>
                  <input type="file" id="import-json-file" accept=".json,application/json" class="sr-only" />
                </div>

                ${canPathIo ? `
                  <div class="migration-path-row">
                    <input type="text" class="insp-input" id="import-path-input" value="${escapeHtml(ui.importPathValue || '')}" placeholder="或输入本机备份文件绝对路径…" />
                    <button type="button" class="btn-secondary" id="btn-import-path" style="height:30px">路径导入</button>
                  </div>` : ''}

                ${ui.showPasteImport ? `
                  <div style="display:flex;flex-direction:column;gap:6px">
                    <textarea class="insp-textarea" id="paste-import-textarea" style="min-height:84px" placeholder="粘贴导出的 JSON 备份内容…">${escapeHtml(ui.pasteImportText || '')}</textarea>
                    <div style="display:flex;justify-content:flex-end">
                      <button type="button" class="btn-secondary" id="btn-parse-paste-import">解析并预览</button>
                    </div>
                  </div>` : ''}

                ${ui.importError ? `<div class="import-error-box" id="import-error-box">⚠ ${escapeHtml(ui.importError)}</div>` : ''}

                ${pend ? `
                  <div class="import-preview-card" id="import-preview-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap">
                      <strong>待导入预览：${escapeHtml(pend.filename)}</strong>
                      <span class="migration-badge${pend.hasChecksum ? ' ok' : ''}">${pend.hasChecksum ? '含 SHA-256 校验' : 'JSON 备份'}</span>
                    </div>
                    <div style="color:var(--text-secondary);line-height:1.55">
                      检测到 <strong>${pend.summary.notes}</strong> 篇笔记（含 ${pend.summary.noteTodos || 0} 条待办）、<strong>${pend.summary.tasks}</strong> 条任务、${pend.summary.lists} 个清单、${pend.summary.pomodoroLog} 条番茄记录
                      ${ui.migrationImportMode === 'merge' && pend.dedup
                        ? `<br />去重合并预计：新增 <strong>${pend.dedup.newNotes}</strong> 篇笔记（跳过 ${pend.dedup.duplicateNotes} 篇重复 ID），新增 <strong>${pend.dedup.newTasks}</strong> 条任务（跳过 ${pend.dedup.duplicateTasks} 条重复 ID）。`
                        : `<br />注意：覆盖模式会先在本地生成安全备份，再用导入内容替换当前数据。`}
                      ${pend.exportedAt ? `<br />导出时间：${escapeHtml(formatBackupDateTime(pend.exportedAt))}` : ''}
                    </div>
                    <div class="pill-group" style="justify-content:flex-end">
                      <button type="button" class="btn-secondary" id="btn-cancel-import" style="height:28px">取消</button>
                      <button type="button" class="btn-primary" id="btn-confirm-import" style="height:28px">确认${modeLabel}导入</button>
                    </div>
                  </div>` : ''}
              </div>
            </div>
            <div class="insp-field">
              <span class="insp-label">运行环境与存储</span>
              <div style="font-size:12px;color:var(--text-secondary);background:var(--bg-inset);padding:10px;border-radius:8px;word-break:break-all">
                <div>模式：<strong>${escapeHtml(ui.transport?.modeLabel || '')}</strong>（${escapeHtml(ui.transport?.mode || '')}）</div>
                <div>数据文件：<code>${escapeHtml(ui.state?.dataFile || ui.transport?.dataFile || '共享存储')}</code></div>
                <div>当前版本戳：<code>rev ${ui.state?.revision || 0}</code></div>
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-secondary" id="modal-cancel-btn">关闭</button>
            <button type="button" class="btn-primary" id="save-settings-btn">保存设置</button>
          </div>
        </div>
      </div>
    `;
  }

  if (ui.modal === 'note-organize' && ui.organizePreview) {
    const p = ui.organizePreview;
    const selectedCount = (p.todos || []).filter((td) => td.selected).length;
    const hasMeta = (p.dates && p.dates.length > 0) || (p.amounts && p.amounts.length > 0);
    return `
      <div class="backdrop" id="modal-backdrop">
        <div class="modal" style="max-width:540px">
          <div class="modal-head">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <span style="display:inline-flex;align-items:center;gap:5px">${ICONS.sparkles}一键整理预览</span>
              <span class="org-source-badge">${escapeHtml(p.sourceLabel || '本地规则引擎')}</span>
            </div>
            <button type="button" class="icon-btn" id="modal-close-btn">${ICONS.x}</button>
          </div>
          <div class="modal-body org-preview-body">
            <div class="org-safe-banner">仅写入「摘要」和「笔记待办」，<strong>不会修改笔记原文</strong>。</div>

            <div class="insp-field">
              <div class="org-section-head">
                <label class="org-check-label">
                  <input type="checkbox" class="md-checkbox" id="org-apply-summary"${p.applySummary ? ' checked' : ''} />
                  <span class="insp-label" style="margin:0">一句话摘要</span>
                </label>
                ${hasMeta ? `<button type="button" class="note-mini-link" id="btn-org-append-meta">将日期/金额附注到摘要</button>` : ''}
              </div>
              <textarea class="insp-textarea org-summary-textarea" id="org-summary-input" rows="2" placeholder="未提取到摘要，可手动输入…">${escapeHtml(p.summary || '')}</textarea>
            </div>

            ${hasMeta ? `
              <div class="insp-field">
                <span class="insp-label">识别到的关键日期与金额</span>
                <div class="org-chip-list">
                  ${(p.dates || []).map((d) => `<span class="org-chip date">${escapeHtml(d)}</span>`).join('')}
                  ${(p.amounts || []).map((a) => `<span class="org-chip amount">${escapeHtml(a)}</span>`).join('')}
                </div>
              </div>
            ` : ''}

            ${(p.suggestedTags || []).length > 0 ? `
              <div class="insp-field">
                <span class="insp-label">推荐标签（优先复用已有标签）</span>
                <div class="org-chip-list">
                  ${p.suggestedTags.map((tg, idx) => `
                    <label class="org-tag-pick${tg.selected ? ' active' : ''}">
                      <input type="checkbox" class="md-checkbox" data-org-tag-select="${idx}"${tg.selected ? ' checked' : ''} />
                      <span>#${escapeHtml(tg.name)}</span>
                    </label>
                  `).join('')}
                </div>
              </div>
            ` : ''}

            <div class="insp-field">
              <div class="org-section-head">
                <span class="insp-label" style="margin:0">提取的待办事项（已选 ${selectedCount}/${(p.todos || []).length}）</span>
                <div class="pill-group">
                  <button type="button" class="seg-pill${p.mode === 'merge' ? ' active' : ''}" data-org-mode="merge" style="height:24px;font-size:11px;padding:0 8px">追加并去重</button>
                  <button type="button" class="seg-pill${p.mode === 'replace' ? ' active' : ''}" data-org-mode="replace" style="height:24px;font-size:11px;padding:0 8px">替换现有待办</button>
                </div>
              </div>
              ${
                (p.todos || []).length === 0
                  ? `<div class="org-empty">未从正文中识别出明确待办语句，确认后仅应用上方摘要设置。</div>`
                  : `<div class="org-todos-list">
                      ${p.todos.map((td, idx) => `
                        <div class="org-todo-row${td.selected ? '' : ' muted'}">
                          <input type="checkbox" class="md-checkbox" data-org-todo-select="${idx}"${td.selected ? ' checked' : ''} />
                          <input type="text" class="org-todo-input" data-org-todo-text="${idx}" value="${escapeHtml(td.text)}" />
                          ${td.done ? `<span class="org-done-pill">已完成</span>` : ''}
                        </div>
                      `).join('')}
                    </div>`
              }
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn-secondary" id="modal-cancel-btn">取消</button>
            <button type="button" class="btn-primary" id="btn-confirm-organize">确认写入</button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}

function renderBackupReminder() {
  if (ui.backupReminderDismissed || ui.modal === 'settings') return '';
  const rem = evaluateBackupReminder(ui.state);
  if (!rem.shouldRemind) return '';
  const msg = rem.lastBackupAt
    ? `已超过 ${rem.daysSinceBackup} 天未备份，${rem.modifiedNotesCount} 篇笔记有新改动`
    : `尚无备份记录，当前 ${rem.totalActiveNotes} 篇笔记建议导出本地备份`;
  return `
    <div class="backup-reminder-card" id="backup-reminder-card" role="status">
      <div class="backup-reminder-text">${escapeHtml(msg)}</div>
      <div class="backup-reminder-actions">
        <button type="button" class="btn-primary backup-reminder-btn" id="backup-reminder-open-btn">去备份</button>
        <button type="button" class="icon-btn note-row-action" id="backup-reminder-dismiss-btn" title="暂不提醒" aria-label="关闭备份提醒">${ICONS.x}</button>
      </div>
    </div>
  `;
}

function render() {
  const root = getRoot();
  if (!root || !ui.state) return;

  // Preserve active input focus/selection across re-renders when typing in notes/search
  const activeEl = document.activeElement;
  const activeId = activeEl?.id || null;
  const selStart = activeEl && 'selectionStart' in activeEl ? activeEl.selectionStart : null;
  const selEnd = activeEl && 'selectionEnd' in activeEl ? activeEl.selectionEnd : null;

  // Preserve scroll positions across re-renders
  const prevInspectorScroll = root.querySelector('.inspector-scroll')?.scrollTop ?? 0;
  const prevContentScroll = root.querySelector('.content-body')?.scrollTop ?? 0;
  const prevSidebarScroll = root.querySelector('.sidebar-scroll')?.scrollTop ?? 0;
  const prevNotesListScroll = root.querySelector('.notes-list-scroll')?.scrollTop ?? 0;
  const prevNotePreviewScroll = root.querySelector('.note-preview')?.scrollTop ?? 0;
  const prevNoteInputScroll = root.querySelector('#note-content-input')?.scrollTop ?? 0;
  const nextViewKey = `${ui.layout}|${ui.view}|${ui.activeListId || ''}|${ui.activeTag || ''}`;

  let mainContent = '';
  if (ui.layout === 'notes' && ui.view !== 'trash') mainContent = renderNotesView();
  else if (ui.layout === 'kanban' && ui.view !== 'trash') mainContent = renderKanbanView();
  else if (ui.layout === 'matrix' && ui.view !== 'trash') mainContent = renderMatrixView();
  else mainContent = renderListView();

  const isNoPad = ui.layout === 'notes' && ui.view !== 'trash';

  root.innerHTML = `
    <div class="app-shell">
      <div class="drawer-scrim${ui.sidebarOpen ? ' open' : ''}" id="drawer-scrim"></div>
      ${renderSidebar()}
      <main class="main-area">
        ${renderTopbar()}
        ${renderSubbar()}
        <div class="content-body${isNoPad ? ' no-pad' : ''}">${mainContent}</div>
      </main>
      ${renderInspector()}
    </div>
    ${renderPomoPopover()}
    ${renderCommandPalette()}
    ${renderModal()}
    ${renderBackupReminder()}
  `;

  bindEvents();

  const inspectorEl = root.querySelector('.inspector-scroll');
  if (inspectorEl) {
    inspectorEl.scrollTop = ui._lastRenderedTaskId === ui.selectedTaskId ? prevInspectorScroll : 0;
  }
  const contentEl = root.querySelector('.content-body');
  if (contentEl) {
    contentEl.scrollTop = ui._lastRenderedViewKey === nextViewKey ? prevContentScroll : 0;
  }
  const sidebarEl = root.querySelector('.sidebar-scroll');
  if (sidebarEl) sidebarEl.scrollTop = prevSidebarScroll;
  const notesListEl = root.querySelector('.notes-list-scroll');
  if (notesListEl) notesListEl.scrollTop = prevNotesListScroll;
  if (ui._lastRenderedNoteId === ui.selectedNoteId) {
    const npEl = root.querySelector('.note-preview');
    if (npEl) npEl.scrollTop = prevNotePreviewScroll;
    const niEl = root.querySelector('#note-content-input');
    if (niEl) niEl.scrollTop = prevNoteInputScroll;
  }
  ui._lastRenderedTaskId = ui.selectedTaskId;
  ui._lastRenderedNoteId = ui.selectedNoteId;
  ui._lastRenderedViewKey = nextViewKey;

  if (activeId) {
    const nextEl = document.getElementById(activeId);
    if (nextEl && (nextEl.tagName === 'INPUT' || nextEl.tagName === 'TEXTAREA')) {
      nextEl.focus({ preventScroll: true });
      if (selStart !== null && typeof nextEl.setSelectionRange === 'function') {
        try {
          nextEl.setSelectionRange(selStart, selEnd ?? selStart);
        } catch {
          // Date/search inputs may not support selectionRange
        }
      }
    }
  }
}

async function createNewNote() {
  const res = await invoke('create_note', {
    title: '新笔记',
    content: '',
    color: 'default',
  });
  if (res?.note) {
    ui.view = 'notes';
    ui.layout = 'notes';
    ui.activeListId = null;
    ui.selectedNoteId = res.note.id;
    ui.mobileNoteEditing = true;
    render();
    const titleEl = document.getElementById('note-title-input');
    if (titleEl) { titleEl.focus(); titleEl.select(); }
  }
}

async function toggleTheme() {
  const next = getEffectiveTheme() === 'dark' ? 'light' : 'dark';
  await invoke('sync_state', { action: 'update_settings', payload: { theme: next } });
}

function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportTodayMd() {
  const sc = await invoke('sync_state', { action: 'export_today_markdown' }, true);
  if (sc?.markdown) {
    downloadFile(`clearnote-today-${getLocalDateStr()}.md`, sc.markdown, 'text/markdown;charset=utf-8');
    showToast('已导出今日待办 Markdown');
  }
}

async function exportAllNotesMd() {
  let markdown = '';
  let filename = `clearnote-notes-${getLocalDateStr()}.md`;
  let noteCount = (ui.state?.notes || []).filter((n) => !n.deletedAt).length;
  try {
    const sc = await invoke('sync_state', { action: 'export_notes_markdown' }, true);
    if (sc?.markdown) {
      markdown = sc.markdown;
      filename = sc.filename || filename;
      noteCount = Number.isFinite(sc.noteCount) ? sc.noteCount : noteCount;
    }
  } catch {
    // Fallback to client-side formatter if needed
  }
  if (!markdown) {
    markdown = formatAllNotesToMarkdown(ui.state?.notes || []);
  }
  ui.lastMdExportResult = { filename, noteCount, markdown };
  try {
    downloadFile(filename, markdown, 'text/markdown;charset=utf-8');
  } catch {
    // Sandboxed iframe may block downloads; copy button remains available
  }
  if (ui.modal === 'settings') render();
  showToast(`已导出 ${noteCount} 篇笔记的 Markdown`);
}

function flushNoteSave(noteId, patch, immediate = false) {
  const run = async () => {
    ui.noteSaveStatus = '保存中…';
    const stEl = document.getElementById('note-save-status');
    if (stEl) stEl.textContent = '保存中…';
    await invoke('update_note', { id: noteId, ...patch }, true);
    ui.noteSaveStatus = '已保存';
    const stEl2 = document.getElementById('note-save-status');
    if (stEl2) stEl2.textContent = '已保存';
    if (patch.title !== undefined || patch.content !== undefined) {
      const savedNote = (ui.state?.notes || []).find((n) => n.id === noteId);
      if (savedNote && ui.selectedNoteId === noteId) {
        const nextSug = refreshNoteTagSuggestions(savedNote);
        const sugEl = document.getElementById('note-tag-suggestions');
        if (sugEl) {
          sugEl.innerHTML = renderTagSuggestionsHtml(nextSug);
          sugEl.classList.toggle('empty', nextSug.length === 0);
        }
      }
    }
  };
  if (ui.noteSaveTimer) clearTimeout(ui.noteSaveTimer);
  if (immediate) run();
  else ui.noteSaveTimer = setTimeout(run, 420);
}

const EDITING_INPUT_IDS = new Set([
  'notes-search-input',
  'note-content-input',
  'note-title-input',
  'note-tags-input',
  'note-tag-add-input',
  'note-summary-input',
  'note-todo-new-input',
  'org-summary-input',
  'quick-add-input',
  'qa-new-list-name',
  'qa-new-tag-input',
  'insp-desc-input',
  'insp-title-input',
  'insp-new-tag-input',
  'insp-new-sub-input',
  'paste-import-textarea',
  'import-path-input',
]);

function isEditingTextInput() {
  return EDITING_INPUT_IDS.has(document.activeElement?.id || '');
}

function setInspDescStatusText(text) {
  ui.taskDescSaveStatus = text;
  const stEl = document.getElementById('insp-desc-status');
  if (stEl) stEl.textContent = text;
}

function flushTaskDescSave(taskId, description, immediate = false) {
  if (!taskId) return;
  const task = (ui.state?.tasks || []).find((t) => t.id === taskId);
  if (task) task.description = description;
  ui.pendingTaskDesc = { taskId, description };
  setInspDescStatusText('未保存…');

  const run = async () => {
    ui.taskDescSaveTimer = null;
    const desc = description;
    setInspDescStatusText('保存中…');
    try {
      await invoke('update_task', { id: taskId, description: desc }, true);
      if (ui.pendingTaskDesc && ui.pendingTaskDesc.taskId === taskId && ui.pendingTaskDesc.description === desc) {
        ui.pendingTaskDesc = null;
      }
      if (ui.selectedTaskId === taskId && !ui.pendingTaskDesc) {
        setInspDescStatusText('已保存');
      }
    } catch {
      if (ui.selectedTaskId === taskId) {
        setInspDescStatusText('保存失败');
      }
    }
  };
  if (ui.taskDescSaveTimer) {
    clearTimeout(ui.taskDescSaveTimer);
    ui.taskDescSaveTimer = null;
  }
  if (immediate) run();
  else ui.taskDescSaveTimer = setTimeout(run, 420);
}

function flushPendingTaskEdits() {
  const descEl = document.getElementById('insp-desc-input');
  if (ui.selectedTaskId && descEl) {
    const task = (ui.state?.tasks || []).find((t) => t.id === ui.selectedTaskId);
    if (task && descEl.value !== (task.description || '')) {
      flushTaskDescSave(ui.selectedTaskId, descEl.value, true);
    }
  }
  if (ui.pendingTaskDesc && ui.taskDescSaveTimer) {
    const { taskId, description } = ui.pendingTaskDesc;
    flushTaskDescSave(taskId, description, true);
  }
  const titleEl = document.getElementById('insp-title-input');
  if (ui.selectedTaskId && titleEl) {
    const val = titleEl.value.trim();
    const task = (ui.state?.tasks || []).find((t) => t.id === ui.selectedTaskId);
    if (val && task && val !== task.title) {
      task.title = val;
      invoke('update_task', { id: task.id, title: val }, true).catch(() => {});
    }
  }
}

function bindMarkdownLinks(container) {
  if (!container || !ui.transport?.openLink) return;
  container.querySelectorAll('.md-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      if (!href) return;
      e.preventDefault();
      ui.transport.openLink(href).catch(() => {
        try {
          window.open(href, '_blank', 'noopener,noreferrer');
        } catch {
          // Ignore blocked popup inside sandbox
        }
      });
    });
  });
}

function bindInspectorDescCheckboxes(taskId) {
  document.querySelectorAll('#insp-desc-preview .md-checkbox').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const task = (ui.state?.tasks || []).find((t) => t.id === taskId);
      if (!task) return;
      const lineIndex = Number(cb.dataset.lineIndex);
      const nextDesc = toggleMarkdownChecklistLine(task.description || '', lineIndex);
      if (nextDesc === (task.description || '')) return;
      task.description = nextDesc;
      ui.pendingTaskDesc = null;
      if (ui.taskDescSaveTimer) {
        clearTimeout(ui.taskDescSaveTimer);
        ui.taskDescSaveTimer = null;
      }
      ui.taskDescSaveStatus = '已保存';
      await invoke('update_task', { id: taskId, description: nextDesc });
    });
  });
}

function updateQuickParsePreview() {
  const input = document.getElementById('quick-add-input');
  const box = document.getElementById('quick-parse-preview');
  if (!input || !box) return;
  const val = input.value.trim();
  if (!val) {
    box.innerHTML = `<span class="parse-hint">提示：试试输入 <code>提交方案 !p1 @明天 #工作 +工作</code></span>`;
    return;
  }
  const p = parseQuickTask(val, ui.state?.lists || []);
  const pills = [];
  if (p.priority) pills.push(`<span class="parse-pill prio-${p.priority}">优先级 P${p.priority}</span>`);
  if (p.dueDate) pills.push(`<span class="parse-pill">截止 ${escapeHtml(p.dueDate)}</span>`);
  if (p.listId) {
    const ln = renderListName(p.listId);
    pills.push(`<span class="parse-pill">+ ${escapeHtml(ln.name)}</span>`);
  }
  if (p.recurrence) pills.push(`<span class="parse-pill">重复: ${RECURRENCE_LABELS[p.recurrence]}</span>`);
  for (const tg of p.tags) pills.push(`<span class="parse-pill">#${escapeHtml(tg)}</span>`);
  box.innerHTML = pills.length
    ? pills.join('')
    : `<span class="parse-hint">按回车直接添加任务</span>`;
}

function bindDragDrop() {
  document.querySelectorAll('[draggable="true"][data-task-id]').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      ui.dragTaskId = el.dataset.taskId;
      el.classList.add('dragging');
      e.dataTransfer?.setData('text/plain', ui.dragTaskId);
    });
    el.addEventListener('dragend', () => {
      ui.dragTaskId = null;
      document.querySelectorAll('.dragging, .drag-over').forEach((n) => n.classList.remove('dragging', 'drag-over'));
    });

    // Vertical reorder in list view
    if (el.classList.contains('task-row')) {
      el.addEventListener('dragover', (e) => {
        if (!ui.dragTaskId || ui.dragTaskId === el.dataset.taskId) return;
        e.preventDefault();
        el.classList.add('drag-over');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', async (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        if (!ui.dragTaskId || ui.dragTaskId === el.dataset.taskId) return;
        const ids = Array.from(document.querySelectorAll('.task-row[data-task-id]')).map((n) => n.dataset.taskId);
        const from = ids.indexOf(ui.dragTaskId);
        const to = ids.indexOf(el.dataset.taskId);
        if (from === -1 || to === -1) return;
        ids.splice(from, 1);
        ids.splice(to, 0, ui.dragTaskId);
        await invoke('sync_state', { action: 'reorder_tasks', payload: { orderedIds: ids } });
      });
    }
  });

  // Kanban column drop targets
  document.querySelectorAll('[data-kanban-col]').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      if (!ui.dragTaskId) return;
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const taskId = ui.dragTaskId || e.dataTransfer?.getData('text/plain');
      if (!taskId) return;
      const targetStatus = col.dataset.kanbanCol;
      await invoke('update_task', { id: taskId, status: targetStatus });
      showToast(`已移至「${targetStatus === 'todo' ? '待处理' : targetStatus === 'in_progress' ? '进行中' : '已完成'}」`);
    });
  });

  // Eisenhower Matrix quadrant drop targets
  document.querySelectorAll('.quadrant').forEach((quad) => {
    quad.addEventListener('dragover', (e) => {
      if (!ui.dragTaskId) return;
      e.preventDefault();
      quad.classList.add('drag-over');
    });
    quad.addEventListener('dragleave', () => quad.classList.remove('drag-over'));
    quad.addEventListener('drop', async (e) => {
      e.preventDefault();
      quad.classList.remove('drag-over');
      const taskId = ui.dragTaskId || e.dataTransfer?.getData('text/plain');
      if (!taskId) return;
      const important = quad.dataset.quadImportant === 'true';
      const urgent = quad.dataset.quadUrgent === 'true';
      await invoke('update_task', { id: taskId, important, urgent });
      showToast('已更新象限分类');
    });
  });
}

function bindEvents() {
  // Sidebar open/close
  document.getElementById('open-sidebar-btn')?.addEventListener('click', () => { ui.sidebarOpen = true; render(); });
  document.getElementById('close-sidebar-btn')?.addEventListener('click', () => { ui.sidebarOpen = false; render(); });
  document.getElementById('drawer-scrim')?.addEventListener('click', () => { ui.sidebarOpen = false; render(); });

  // Smart views navigation
  document.querySelectorAll('[data-nav-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.view = btn.dataset.navView;
      ui.activeListId = null;
      ui.activeTag = null;
      ui.sidebarOpen = false;
      resetDraftDefaults();
      if (ui.view === 'notes') ui.layout = 'notes';
      else if (ui.layout === 'notes') ui.layout = 'list';
      render();
    });
  });

  // Custom list navigation + edit/delete
  document.querySelectorAll('[data-nav-list]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-list]') || e.target.closest('[data-delete-list]')) return;
      ui.activeListId = el.dataset.navList;
      ui.activeTag = null;
      ui.sidebarOpen = false;
      resetDraftDefaults();
      if (ui.layout === 'notes') ui.layout = 'list';
      render();
    });
  });
  document.getElementById('add-list-btn')?.addEventListener('click', () => {
    ui.editingListId = null;
    ui.modal = 'list';
    render();
    document.getElementById('list-name-input')?.focus();
  });
  document.querySelectorAll('[data-edit-list]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      ui.editingListId = btn.dataset.editList;
      ui.modal = 'list';
      render();
    });
  });
  document.querySelectorAll('[data-delete-list]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.deleteList;
      if (ui.activeListId === id) ui.activeListId = null;
      await invoke('manage_list', { action: 'delete', id });
      showToast('已删除清单，任务已移回收集箱');
    });
  });

  // Tags
  document.querySelectorAll('[data-nav-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tg = btn.dataset.navTag;
      ui.activeTag = ui.activeTag === tg ? null : tg;
      ui.sidebarOpen = false;
      render();
    });
  });
  document.getElementById('clear-tag-filter-btn')?.addEventListener('click', () => { ui.activeTag = null; render(); });

  // Layout switcher
  document.querySelectorAll('[data-layout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.layout = btn.dataset.layout;
      if (ui.layout === 'notes') ui.view = 'notes';
      else if (ui.view === 'notes') ui.view = ui.state?.settings?.defaultView || 'all';
      render();
    });
  });

  // Topbar actions
  document.getElementById('open-cmd-btn')?.addEventListener('click', () => {
    ui.cmdOpen = true;
    ui.cmdQuery = '';
    ui.cmdIndex = 0;
    render();
    document.getElementById('cmd-input')?.focus();
  });
  document.getElementById('toggle-theme-btn')?.addEventListener('click', toggleTheme);
  document.getElementById('open-settings-btn')?.addEventListener('click', () => { ui.modal = 'settings'; render(); });
  document.getElementById('pomo-toggle-btn')?.addEventListener('click', () => { ui.pomoOpen = !ui.pomoOpen; render(); });

  // Subbar filters & sort
  document.querySelectorAll('[data-filter-prio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = Number(btn.dataset.filterPrio);
      ui.filterPriority = ui.filterPriority === p ? null : p;
      render();
    });
  });
  document.getElementById('toggle-hide-done-btn')?.addEventListener('click', () => {
    ui.hideCompleted = !ui.hideCompleted;
    render();
  });
  document.getElementById('sort-select')?.addEventListener('change', (e) => {
    ui.sortBy = e.target.value;
    render();
  });

  // Quick Add (IME-safe: input only updates ui.draft.title without full re-render)
  const qaInput = document.getElementById('quick-add-input');
  qaInput?.addEventListener('input', (e) => {
    ui.draft.title = e.target.value;
  });
  const toggleQaPopover = (name) => {
    ui.draft.openPopover = ui.draft.openPopover === name ? null : name;
    render();
    if (ui.draft.openPopover === 'list') document.getElementById('qa-new-list-name')?.focus();
    if (ui.draft.openPopover === 'tags') document.getElementById('qa-new-tag-input')?.focus();
  };
  document.getElementById('qa-list-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleQaPopover('list'); });
  document.getElementById('qa-tags-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleQaPopover('tags'); });
  document.getElementById('qa-due-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleQaPopover('due'); });
  document.getElementById('qa-prio-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleQaPopover('prio'); });

  document.querySelectorAll('[data-qa-popover]').forEach((pop) => {
    pop.addEventListener('click', (e) => e.stopPropagation());
  });

  // List picker
  document.querySelectorAll('[data-qa-pick-list]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.draft.listId = btn.dataset.qaPickList;
      ui.draft.listTouched = true;
      ui.draft.openPopover = null;
      render();
    });
  });
  document.querySelectorAll('[data-qa-list-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.draft.newListColor = btn.dataset.qaListColor;
      document.querySelectorAll('[data-qa-list-color]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  const qaNewListInput = document.getElementById('qa-new-list-name');
  qaNewListInput?.addEventListener('input', (e) => { ui.draft.newListName = e.target.value; });
  const createDraftList = async () => {
    const name = (ui.draft.newListName || qaNewListInput?.value || '').trim();
    if (!name) return;
    const color = ui.draft.newListColor || LIST_COLORS[0];
    ui.draft.newListName = '';
    const sc = await invoke('manage_list', { action: 'create', name, color }, true);
    const createdId = sc?.result?.id || (ui.state?.lists || []).find((l) => l.name === name)?.id;
    if (createdId) {
      ui.draft.listId = createdId;
      ui.draft.listTouched = true;
    }
    ui.draft.openPopover = null;
    render();
    showToast(`已新建并选中清单：${name}`);
  };
  document.getElementById('qa-create-list-btn')?.addEventListener('click', createDraftList);
  qaNewListInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); createDraftList(); }
  });

  // Tag picker
  document.querySelectorAll('[data-qa-toggle-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tg = btn.dataset.qaToggleTag;
      if (ui.draft.tags.includes(tg)) ui.draft.tags = ui.draft.tags.filter((x) => x !== tg);
      else ui.draft.tags = [...ui.draft.tags, tg];
      render();
    });
  });
  const qaNewTagInput = document.getElementById('qa-new-tag-input');
  qaNewTagInput?.addEventListener('input', (e) => { ui.draft.newTagInput = e.target.value; });
  const createDraftTag = () => {
    const raw = (ui.draft.newTagInput || qaNewTagInput?.value || '').replace(/^#/, '').trim();
    if (!raw) return;
    if (!ui.draft.tags.includes(raw)) ui.draft.tags = [...ui.draft.tags, raw];
    ui.draft.newTagInput = '';
    render();
    document.getElementById('qa-new-tag-input')?.focus();
  };
  document.getElementById('qa-create-tag-btn')?.addEventListener('click', createDraftTag);
  qaNewTagInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); createDraftTag(); }
  });
  document.querySelectorAll('[data-qa-remove-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rm = btn.dataset.qaRemoveTag;
      ui.draft.tags = ui.draft.tags.filter((x) => x !== rm);
      render();
    });
  });

  // Due picker
  document.querySelectorAll('[data-qa-pick-due]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.draft.dueDate = btn.dataset.qaPickDue || null;
      ui.draft.dueTouched = true;
      ui.draft.openPopover = null;
      render();
    });
  });
  document.getElementById('qa-due-date-input')?.addEventListener('change', (e) => {
    ui.draft.dueDate = e.target.value || null;
    ui.draft.dueTouched = true;
    ui.draft.openPopover = null;
    render();
  });

  // Priority picker
  document.querySelectorAll('[data-qa-pick-prio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.draft.priority = Number(btn.dataset.qaPickPrio) || 4;
      ui.draft.openPopover = null;
      render();
    });
  });

  document.getElementById('quick-add-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = (qaInput?.value ?? ui.draft.title ?? '').trim();
    if (!title) return;
    const payload = {
      title,
      listId: getEffectiveDraftListId(),
      tags: [...ui.draft.tags],
      priority: ui.draft.priority || 4,
      dueDate: getEffectiveDraftDueDate(),
      flagged: ui.view === 'flagged',
      quickParse: false,
    };
    ui.draft.title = '';
    ui.draft.tags = [];
    ui.draft.priority = 4;
    ui.draft.openPopover = null;
    if (qaInput) qaInput.value = '';
    await invoke('create_task', payload);
    showToast(`已添加：${title}`);
  });

  // Task row click / select
  document.querySelectorAll('[data-task-id]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('input')) return;
      const nextId = row.dataset.taskId;
      if (ui.selectedTaskId !== nextId) {
        flushPendingTaskEdits();
        ui.taskDescSaveStatus = '';
        ui.inspectorDescPreview = false;
      }
      ui.selectedTaskId = nextId;
      render();
    });
  });

  // Task toggle complete
  document.querySelectorAll('[data-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.toggleTask;
      const sc = await invoke('toggle_task', { id });
      if (sc?.nextTask) {
        showToast(`已完成！已自动安排下次重复（${sc.nextTask.dueDate || '未设日期'}）`);
      }
    });
  });

  // Task flag
  document.querySelectorAll('[data-flag-task]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.flagTask;
      const t = (ui.state?.tasks || []).find((x) => x.id === id);
      if (t) await invoke('update_task', { id, flagged: !t.flagged });
    });
  });

  // Trash actions
  document.getElementById('empty-trash-btn')?.addEventListener('click', async () => {
    await invoke('sync_state', { action: 'empty_trash' });
    ui.selectedTaskId = null;
    showToast('已清空回收站');
  });
  document.querySelectorAll('[data-restore-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await invoke('sync_state', { action: 'restore_task', payload: { id: btn.dataset.restoreTask } });
      showToast('已恢复任务');
    });
  });
  document.querySelectorAll('[data-perm-delete-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await invoke('delete_task', { id: btn.dataset.permDeleteTask, permanent: true });
      showToast('已永久删除任务');
    });
  });
  document.querySelectorAll('[data-restore-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await invoke('sync_state', { action: 'restore_note', payload: { id: btn.dataset.restoreNote } });
      showToast('已恢复笔记');
    });
  });
  document.querySelectorAll('[data-perm-delete-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await invoke('delete_note', { id: btn.dataset.permDeleteNote, permanent: true });
      showToast('已永久删除笔记');
    });
  });

  // Kanban mobile tabs, move buttons & column quick add
  document.querySelectorAll('[data-kanban-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.mobileKanbanStatus = btn.dataset.kanbanTab;
      render();
    });
  });
  document.querySelectorAll('[data-move-task]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await invoke('update_task', { id: btn.dataset.moveTask, status: btn.dataset.moveStatus });
    });
  });
  document.querySelectorAll('[data-col-add-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const val = input?.value.trim();
      if (!val) return;
      input.value = '';
      await invoke('create_task', {
        title: val,
        status: form.dataset.colAddForm,
        ...(ui.activeListId ? { listId: ui.activeListId } : {}),
      });
    });
  });

  // Quadrant quick add
  document.querySelectorAll('[data-quad-add-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = form.querySelector('input');
      const val = input?.value.trim();
      if (!val) return;
      input.value = '';
      await invoke('create_task', {
        title: val,
        important: form.dataset.quadImportant === 'true',
        urgent: form.dataset.quadUrgent === 'true',
        dueDate: getLocalDateStr(),
      });
    });
  });

  // Notes View bindings (debounced partial list re-render for smooth typing)
  const noteSearchEl = document.getElementById('notes-search-input');
  const scheduleNoteSearch = (immediate = false) => {
    if (ui.noteSearchTimer) {
      clearTimeout(ui.noteSearchTimer);
      ui.noteSearchTimer = null;
    }
    const run = async () => {
      ui.noteSemanticScores = null;
      updateNotesListDomOnly();
      if (ui.noteSemanticSearch && hasSemanticSearchAdapter() && ui.noteSearch.trim()) {
        const querySnap = ui.noteSearch;
        const baseNotes = (ui.state?.notes || []).filter((n) => (ui.view === 'trash' ? Boolean(n.deletedAt) : !n.deletedAt));
        const semRes = await searchNotesWithSemanticOption(baseNotes, querySnap, { useSemantic: true });
        if (ui.noteSearch === querySnap && semRes.semanticApplied) {
          ui.noteSemanticScores = semRes.semanticScores;
          updateNotesListDomOnly();
        }
      }
    };
    if (immediate) run();
    else ui.noteSearchTimer = setTimeout(run, 100);
  };
  noteSearchEl?.addEventListener('compositionstart', () => { ui.noteSearchComposing = true; });
  noteSearchEl?.addEventListener('compositionend', () => {
    ui.noteSearchComposing = false;
    ui.noteSearch = noteSearchEl.value;
    scheduleNoteSearch(true);
  });
  noteSearchEl?.addEventListener('input', (e) => {
    ui.noteSearch = e.target.value;
    const clearBtn = document.getElementById('notes-search-clear-btn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !ui.noteSearch);
    if (!ui.noteSearchComposing) scheduleNoteSearch(false);
  });
  document.getElementById('notes-search-clear-btn')?.addEventListener('click', () => {
    ui.noteSearch = '';
    ui.noteSemanticScores = null;
    if (noteSearchEl) {
      noteSearchEl.value = '';
      noteSearchEl.focus();
    }
    scheduleNoteSearch(true);
  });
  document.getElementById('notes-semantic-toggle')?.addEventListener('click', () => {
    if (!hasSemanticSearchAdapter()) {
      showToast('暂未接入 AI 语义接口，当前使用本地加权排序（标题 > 标签 > 摘要/待办 > 正文）');
      return;
    }
    ui.noteSemanticSearch = !ui.noteSemanticSearch;
    render();
    scheduleNoteSearch(true);
  });
  document.querySelector('[data-note-filter-all]')?.addEventListener('click', () => {
    ui.noteFilterTag = null;
    ui.noteOnlyUnfinishedTodos = false;
    render();
  });
  document.querySelector('[data-note-filter-unfinished]')?.addEventListener('click', () => {
    ui.noteOnlyUnfinishedTodos = !ui.noteOnlyUnfinishedTodos;
    render();
  });
  document.querySelectorAll('[data-note-filter-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tg = btn.dataset.noteFilterTag;
      ui.noteFilterTag = ui.noteFilterTag === tg ? null : tg;
      render();
    });
  });
  document.getElementById('new-note-btn')?.addEventListener('click', createNewNote);
  document.getElementById('notes-list-scroll')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-select-note]');
    if (!card) return;
    ui.selectedNoteId = card.dataset.selectNote;
    ui.mobileNoteEditing = true;
    ui.noteSaveStatus = '已同步';
    render();
  });
  document.getElementById('note-back-btn')?.addEventListener('click', () => {
    ui.mobileNoteEditing = false;
    render();
  });
  document.querySelectorAll('[data-note-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const curNote = ui.selectedNoteId ? (ui.state?.notes || []).find((n) => n.id === ui.selectedNoteId) : null;
      const contentEl = document.getElementById('note-content-input');
      const titleEl = document.getElementById('note-title-input');
      if (curNote) {
        const patch = {};
        if (contentEl && contentEl.value !== (curNote.content || '')) {
          curNote.content = contentEl.value;
          patch.content = contentEl.value;
        }
        if (titleEl && titleEl.value !== (curNote.title || '')) {
          curNote.title = titleEl.value;
          patch.title = titleEl.value;
        }
        if (Object.keys(patch).length > 0) {
          flushNoteSave(curNote.id, patch, true);
        }
      }
      ui.noteEditorMode = btn.dataset.noteMode;
      render();
    });
  });

  const activeNote = ui.selectedNoteId ? (ui.state?.notes || []).find((n) => n.id === ui.selectedNoteId) : null;
  if (activeNote && ui.layout === 'notes') {
    const titleEl = document.getElementById('note-title-input');
    const contentEl = document.getElementById('note-content-input');
    const tagsEl = document.getElementById('note-tags-input');
    const previewEl = document.getElementById('note-preview-area');

    titleEl?.addEventListener('input', () => {
      activeNote.title = titleEl.value;
      flushNoteSave(activeNote.id, { title: titleEl.value });
    });
    titleEl?.addEventListener('blur', () => {
      flushNoteSave(activeNote.id, { title: titleEl.value }, true);
    });
    contentEl?.addEventListener('input', () => {
      activeNote.content = contentEl.value;
      if (previewEl) previewEl.innerHTML = renderMarkdown(contentEl.value, { interactiveCheckboxes: true });
      bindNoteCheckboxes(activeNote.id);
      flushNoteSave(activeNote.id, { content: contentEl.value });
    });
    contentEl?.addEventListener('blur', () => {
      flushNoteSave(activeNote.id, { content: contentEl.value }, true);
    });
    const tagAddEl = document.getElementById('note-tag-add-input');
    const commitAddNoteTag = async (rawValue) => {
      const clean = String(rawValue || '').replace(/^#/, '').trim();
      if (!clean) return;
      const curTags = Array.isArray(activeNote.tags) ? activeNote.tags : [];
      if (curTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
        if (tagAddEl) tagAddEl.value = '';
        return;
      }
      if (ui.dismissedAutoTags[activeNote.id]) {
        ui.dismissedAutoTags[activeNote.id].delete(clean.toLowerCase());
      }
      const nextTags = [...curTags, clean];
      if (tagAddEl) tagAddEl.value = '';
      await invoke('update_note', { id: activeNote.id, tags: nextTags });
      document.getElementById('note-tag-add-input')?.focus();
    };
    tagAddEl?.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
        e.preventDefault();
        await commitAddNoteTag(tagAddEl.value);
      }
    });
    tagAddEl?.addEventListener('blur', async () => {
      if (tagAddEl.value.trim()) await commitAddNoteTag(tagAddEl.value);
    });
    document.querySelectorAll('[data-note-tag-remove]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const target = btn.dataset.noteTagRemove;
        if (!ui.dismissedAutoTags[activeNote.id]) ui.dismissedAutoTags[activeNote.id] = new Set();
        ui.dismissedAutoTags[activeNote.id].add(String(target).toLowerCase());
        const nextTags = (activeNote.tags || []).filter((t) => t !== target);
        await invoke('update_note', { id: activeNote.id, tags: nextTags });
      });
    });
    document.getElementById('note-tag-suggestions')?.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-note-tag-accept]');
      if (!btn) return;
      await commitAddNoteTag(btn.dataset.noteTagAccept);
    });
    document.querySelectorAll('[data-note-color]').forEach((sw) => {
      sw.addEventListener('click', async () => {
        await invoke('update_note', { id: activeNote.id, color: sw.dataset.noteColor });
      });
    });
    const triggerOrganize = async () => {
      const currentContent = contentEl ? contentEl.value : (activeNote.content || '');
      const currentTitle = titleEl ? titleEl.value : (activeNote.title || '');
      try {
        const result = await organizeNoteWithAdapter({
          title: currentTitle,
          content: currentContent,
          existingTags: activeNote.tags || [],
          knownTags: getAllNoteKnownTags(),
          existingTodos: activeNote.todos || [],
        });
        ui.organizePreview = {
          noteId: activeNote.id,
          summary: result.summary || '',
          applySummary: Boolean(result.summary),
          todos: (result.todos || []).map((td) => ({
            id: td.id,
            text: td.text,
            done: Boolean(td.done),
            selected: true,
          })),
          dates: result.dates || [],
          amounts: result.amounts || [],
          suggestedTags: (result.suggestedTags || []).map((name) => ({ name, selected: true })),
          sourceLabel: result.sourceLabel || '本地规则引擎',
          mode: 'merge',
        };
        ui.modal = 'note-organize';
        render();
      } catch (err) {
        showToast(`整理失败：${err?.message || '未知错误'}`);
      }
    };
    document.getElementById('note-organize-btn')?.addEventListener('click', triggerOrganize);
    document.getElementById('note-panel-reorg-btn')?.addEventListener('click', triggerOrganize);
    document.getElementById('note-open-todos-btn')?.addEventListener('click', () => {
      ui.noteTodoComposerOpen = true;
      ui.noteStructuredCollapsed = false;
      render();
      document.getElementById('note-todo-new-input')?.focus();
    });
    document.getElementById('note-structured-toggle-btn')?.addEventListener('click', () => {
      ui.noteStructuredCollapsed = !ui.noteStructuredCollapsed;
      render();
    });
    const noteSummaryEl = document.getElementById('note-summary-input');
    if (noteSummaryEl) {
      let savedSummary = activeNote.summary || '';
      const commitSummary = async () => {
        const next = noteSummaryEl.value.trim();
        if (next === savedSummary) return;
        savedSummary = next;
        activeNote.summary = next;
        await invoke('update_note', { id: activeNote.id, summary: next });
      };
      noteSummaryEl.addEventListener('input', () => { activeNote.summary = noteSummaryEl.value; });
      noteSummaryEl.addEventListener('blur', commitSummary);
      noteSummaryEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          noteSummaryEl.blur();
        }
      });
    }
    document.getElementById('note-clear-summary-btn')?.addEventListener('click', async () => {
      await invoke('update_note', { id: activeNote.id, summary: '' });
      showToast('已清除摘要');
    });
    document.querySelectorAll('[data-note-todo-toggle]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        const todoId = cb.dataset.noteTodoToggle;
        const nextTodos = (activeNote.todos || []).map((td) =>
          td.id === todoId ? { ...td, done: cb.checked } : td
        );
        await invoke('update_note', { id: activeNote.id, todos: nextTodos });
      });
    });
    document.querySelectorAll('[data-note-todo-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const todoId = btn.dataset.noteTodoDelete;
        const nextTodos = (activeNote.todos || []).filter((td) => td.id !== todoId);
        await invoke('update_note', { id: activeNote.id, todos: nextTodos });
      });
    });
    document.getElementById('note-todo-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('note-todo-new-input');
      const text = (inp?.value || '').trim();
      if (!text) return;
      const nextTodos = [...(activeNote.todos || []), { id: createNoteTodoId(), text, done: false }];
      ui.noteTodoComposerOpen = true;
      ui.noteStructuredCollapsed = false;
      if (inp) inp.value = '';
      await invoke('update_note', { id: activeNote.id, todos: nextTodos });
      document.getElementById('note-todo-new-input')?.focus();
    });
    document.getElementById('note-pin-btn')?.addEventListener('click', async () => {
      await invoke('update_note', { id: activeNote.id, pinned: !activeNote.pinned });
    });
    document.getElementById('note-to-task-btn')?.addEventListener('click', async () => {
      await invoke('sync_state', { action: 'convert_note_to_task', payload: { noteId: activeNote.id } });
      showToast('已将笔记转为今日待办任务');
    });
    document.getElementById('note-copy-md-btn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(formatNoteToMarkdown(activeNote));
        showToast('已复制结构化 Markdown（含标签/摘要/待办）');
      } catch {
        showToast('当前环境不允许访问剪贴板');
      }
    });
    document.getElementById('note-export-md-btn')?.addEventListener('click', () => {
      const md = formatNoteToMarkdown(activeNote);
      const filename = `${sanitizeExportFilename(activeNote.title)}.md`;
      try {
        downloadFile(filename, md, 'text/markdown;charset=utf-8');
        showToast(`已导出：${filename}`);
      } catch {
        showToast('当前环境限制文件下载，请使用“复制 MD”');
      }
    });
    document.getElementById('note-send-agent-btn')?.addEventListener('click', async () => {
      const text = `请结合这条笔记协助我梳理和执行：\n标题：${activeNote.title}\n\n${activeNote.content}`;
      try {
        await ui.transport.sendToAgent(text);
        showToast('已发送到 Antigravity 对话');
      } catch {
        try {
          await navigator.clipboard.writeText(text);
          showToast('当前视图不支持直发对话，已复制指令到剪贴板');
        } catch {
          showToast('当前环境不支持直发对话或访问剪贴板');
        }
      }
    });
    document.getElementById('note-delete-btn')?.addEventListener('click', async () => {
      const deletedId = activeNote.id;
      ui.selectedNoteId = null;
      ui.mobileNoteEditing = false;
      await invoke('delete_note', { id: deletedId, permanent: false });
      showToast('笔记已移入回收站', '撤销', async () => {
        await invoke('sync_state', { action: 'restore_note', payload: { id: deletedId } });
      });
    });
    document.querySelectorAll('[data-md-insert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!contentEl) return;
        const kind = btn.dataset.mdInsert;
        const s = contentEl.selectionStart ?? contentEl.value.length;
        const e = contentEl.selectionEnd ?? contentEl.value.length;
        const selected = contentEl.value.slice(s, e);
        let snippet = '';
        if (kind === 'h2') snippet = `\n## ${selected || '小标题'}\n`;
        else if (kind === 'bold') snippet = `**${selected || '加粗文本'}**`;
        else if (kind === 'italic') snippet = `*${selected || '斜体文本'}*`;
        else if (kind === 'task') snippet = `\n- [ ] ${selected || '待办事项'}`;
        else if (kind === 'code') snippet = `\n\`\`\`\n${selected || '代码内容'}\n\`\`\`\n`;
        else if (kind === 'quote') snippet = `\n> ${selected || '引用内容'}\n`;
        contentEl.setRangeText(snippet, s, e, 'end');
        contentEl.focus();
        contentEl.dispatchEvent(new Event('input'));
      });
    });
    bindNoteCheckboxes(activeNote.id);
  }

  // Inspector bindings
  const inspTask = ui.selectedTaskId ? (ui.state?.tasks || []).find((t) => t.id === ui.selectedTaskId) : null;
  if (inspTask && ui.layout !== 'notes') {
    let savedTitle = inspTask.title;
    document.getElementById('close-inspector-btn')?.addEventListener('click', () => {
      flushPendingTaskEdits();
      ui.taskDescSaveStatus = '';
      ui.selectedTaskId = null;
      render();
    });
    document.getElementById('insp-title-input')?.addEventListener('input', (e) => {
      const next = e.target.value;
      inspTask.title = next;
      const rowTitle = document.querySelector(`.task-row[data-task-id="${CSS.escape ? CSS.escape(inspTask.id) : inspTask.id}"] .task-row-title`);
      if (rowTitle) rowTitle.textContent = next;
      const cardTitle = document.querySelector(`.kanban-card[data-task-id="${CSS.escape ? CSS.escape(inspTask.id) : inspTask.id}"] .kanban-card-title`);
      if (cardTitle) cardTitle.textContent = next;
    });
    document.getElementById('insp-title-input')?.addEventListener('blur', async (e) => {
      const val = e.target.value.trim();
      if (val && val !== savedTitle) {
        savedTitle = val;
        inspTask.title = val;
        await invoke('update_task', { id: inspTask.id, title: val }, true);
      }
    });
    document.querySelectorAll('[data-insp-status]').forEach((btn) => {
      btn.addEventListener('click', () => invoke('update_task', { id: inspTask.id, status: btn.dataset.inspStatus }));
    });
    document.querySelectorAll('[data-insp-prio]').forEach((btn) => {
      btn.addEventListener('click', () => invoke('update_task', { id: inspTask.id, priority: Number(btn.dataset.inspPrio) }));
    });
    document.getElementById('insp-list-select')?.addEventListener('change', (e) => {
      invoke('update_task', { id: inspTask.id, listId: e.target.value });
    });
    document.getElementById('insp-new-list-btn')?.addEventListener('click', () => {
      ui.editingListId = null;
      ui.modal = 'list';
      render();
      document.getElementById('list-name-input')?.focus();
    });
    document.getElementById('insp-recurrence-select')?.addEventListener('change', (e) => {
      invoke('update_task', { id: inspTask.id, recurrence: e.target.value });
    });
    document.getElementById('insp-date-input')?.addEventListener('change', (e) => {
      invoke('update_task', { id: inspTask.id, dueDate: e.target.value || null });
    });
    document.getElementById('insp-time-input')?.addEventListener('change', (e) => {
      invoke('update_task', { id: inspTask.id, dueTime: e.target.value || null });
    });
    document.querySelectorAll('[data-quick-date]').forEach((btn) => {
      btn.addEventListener('click', () => invoke('update_task', { id: inspTask.id, dueDate: btn.dataset.quickDate || null }));
    });
    document.getElementById('insp-toggle-important')?.addEventListener('click', () => {
      invoke('update_task', { id: inspTask.id, important: !inspTask.important });
    });
    document.getElementById('insp-toggle-urgent')?.addEventListener('click', () => {
      invoke('update_task', { id: inspTask.id, urgent: !inspTask.urgent });
    });
    document.querySelectorAll('[data-insp-pick-tag]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tg = btn.dataset.inspPickTag;
        if (!tg || (inspTask.tags || []).includes(tg)) return;
        await invoke('update_task', { id: inspTask.id, tags: [...(inspTask.tags || []), tg] });
      });
    });
    document.getElementById('insp-add-tag-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('insp-new-tag-input');
      const tg = input?.value.replace(/^#/, '').trim();
      if (!tg) return;
      input.value = '';
      await invoke('update_task', { id: inspTask.id, tags: [...(inspTask.tags || []), tg] });
    });
    document.querySelectorAll('[data-remove-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rm = btn.dataset.removeTag;
        invoke('update_task', { id: inspTask.id, tags: (inspTask.tags || []).filter((t) => t !== rm) });
      });
    });
    document.getElementById('insp-add-sub-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('insp-new-sub-input');
      const title = input?.value.trim();
      if (!title) return;
      input.value = '';
      const nextSubs = [...(inspTask.subtasks || []), { id: `sub_${Date.now()}`, title, done: false }];
      await invoke('update_task', { id: inspTask.id, subtasks: nextSubs });
    });
    document.querySelectorAll('[data-toggle-sub]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const sid = cb.dataset.toggleSub;
        const nextSubs = (inspTask.subtasks || []).map((s) => (s.id === sid ? { ...s, done: cb.checked } : s));
        invoke('update_task', { id: inspTask.id, subtasks: nextSubs });
      });
    });
    document.querySelectorAll('[data-del-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.delSub;
        const nextSubs = (inspTask.subtasks || []).filter((s) => s.id !== sid);
        invoke('update_task', { id: inspTask.id, subtasks: nextSubs });
      });
    });
    document.getElementById('insp-desc-toggle')?.addEventListener('click', () => {
      if (!ui.inspectorDescPreview) {
        const descEl = document.getElementById('insp-desc-input');
        if (descEl && descEl.value !== (inspTask.description || '')) {
          flushTaskDescSave(inspTask.id, descEl.value, true);
        } else if (ui.taskDescSaveTimer && ui.pendingTaskDesc?.taskId === inspTask.id) {
          flushTaskDescSave(inspTask.id, ui.pendingTaskDesc.description, true);
        }
      }
      ui.inspectorDescPreview = !ui.inspectorDescPreview;
      render();
      const fieldEl = document.getElementById('insp-desc-field');
      if (fieldEl && typeof fieldEl.scrollIntoView === 'function') {
        fieldEl.scrollIntoView({ block: 'nearest' });
      }
      if (!ui.inspectorDescPreview) {
        document.getElementById('insp-desc-input')?.focus({ preventScroll: true });
      }
    });
    document.getElementById('insp-desc-input')?.addEventListener('input', (e) => {
      flushTaskDescSave(inspTask.id, e.target.value, false);
    });
    document.getElementById('insp-desc-input')?.addEventListener('blur', (e) => {
      flushTaskDescSave(inspTask.id, e.target.value, true);
    });
    const inspPreviewEl = document.getElementById('insp-desc-preview');
    if (inspPreviewEl) {
      bindInspectorDescCheckboxes(inspTask.id);
      bindMarkdownLinks(inspPreviewEl);
      inspPreviewEl.addEventListener('dblclick', (e) => {
        if (e.target.closest('input, label, a, button')) return;
        ui.inspectorDescPreview = false;
        render();
        document.getElementById('insp-desc-input')?.focus({ preventScroll: true });
        document.getElementById('insp-desc-field')?.scrollIntoView({ block: 'nearest' });
      });
    }
    document.getElementById('insp-start-pomo-btn')?.addEventListener('click', () => {
      ui.pomoTaskId = inspTask.id;
      ui.pomoMode = 'focus';
      ui.pomoSecondsLeft = getPomoDuration('focus');
      ui.pomoOpen = true;
      if (!ui.pomoRunning) startOrPausePomo();
      else render();
    });
    document.getElementById('insp-agent-btn')?.addEventListener('click', async () => {
      flushPendingTaskEdits();
      const liveTitle = document.getElementById('insp-title-input')?.value?.trim() || inspTask.title;
      const liveDesc = document.getElementById('insp-desc-input')?.value ?? inspTask.description ?? '';
      const text = `请帮我拆解并推进这个任务：\n- 标题：${liveTitle}\n- 优先级：P${inspTask.priority}\n- 截止：${inspTask.dueDate || '未设'}\n- 备注：${liveDesc || '无'}`;
      if (ui.transport?.canMessageAgent && ui.transport.sendToAgent) {
        try {
          await ui.transport.sendToAgent(text);
          showToast('已发送到 Antigravity 对话');
          return;
        } catch {
          // Fall back to clipboard below
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast(
          ui.transport?.canMessageAgent
            ? '当前视图不支持直发对话，已复制指令到剪贴板'
            : '已复制任务指令，可粘贴到 Antigravity'
        );
      } catch {
        showToast('当前环境不允许访问剪贴板');
      }
    });
    document.getElementById('insp-delete-btn')?.addEventListener('click', async () => {
      const id = inspTask.id;
      if (ui.pendingTaskDesc?.taskId === id) {
        ui.pendingTaskDesc = null;
        if (ui.taskDescSaveTimer) {
          clearTimeout(ui.taskDescSaveTimer);
          ui.taskDescSaveTimer = null;
        }
      }
      ui.taskDescSaveStatus = '';
      ui.selectedTaskId = null;
      await invoke('delete_task', { id, permanent: false });
      showToast('已移入回收站', '撤销', async () => {
        await invoke('sync_state', { action: 'restore_task', payload: { id } });
      });
    });
  }

  // Pomodoro Popover bindings
  document.querySelectorAll('[data-pomo-mode]').forEach((btn) => {
    btn.addEventListener('click', () => switchPomoMode(btn.dataset.pomoMode));
  });
  document.getElementById('pomo-start-btn')?.addEventListener('click', startOrPausePomo);
  document.getElementById('pomo-reset-btn')?.addEventListener('click', () => {
    stopPomoInterval();
    ui.pomoSecondsLeft = getPomoDuration(ui.pomoMode);
    render();
  });
  document.getElementById('pomo-task-select')?.addEventListener('change', (e) => {
    ui.pomoTaskId = e.target.value || null;
  });

  // Command palette
  document.getElementById('cmd-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'cmd-backdrop') { ui.cmdOpen = false; render(); }
  });
  const cmdInput = document.getElementById('cmd-input');
  cmdInput?.addEventListener('input', (e) => {
    ui.cmdQuery = e.target.value;
    ui.cmdIndex = 0;
    render();
  });
  cmdInput?.addEventListener('keydown', async (e) => {
    const items = getCommandItems();
    if (e.key === 'ArrowDown') { e.preventDefault(); ui.cmdIndex = Math.min(items.length - 1, ui.cmdIndex + 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); ui.cmdIndex = Math.max(0, ui.cmdIndex - 1); render(); }
    else if (e.key === 'Enter' && items[ui.cmdIndex]) {
      e.preventDefault();
      const target = items[ui.cmdIndex];
      ui.cmdOpen = false;
      await target.run();
      render();
    }
  });
  document.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const items = getCommandItems();
      const target = items[Number(btn.dataset.cmdIdx)];
      ui.cmdOpen = false;
      if (target) await target.run();
      render();
    });
  });

  // Modals
  const closeModal = () => {
    ui.modal = null;
    ui.organizePreview = null;
    render();
  };
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });
  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('modal-cancel-btn')?.addEventListener('click', closeModal);

  // Note organize preview modal bindings
  if (ui.modal === 'note-organize' && ui.organizePreview) {
    const p = ui.organizePreview;
    document.getElementById('org-apply-summary')?.addEventListener('change', (e) => {
      p.applySummary = e.target.checked;
    });
    document.getElementById('org-summary-input')?.addEventListener('input', (e) => {
      p.summary = e.target.value;
    });
    document.getElementById('btn-org-append-meta')?.addEventListener('click', () => {
      const parts = [];
      if (p.dates && p.dates.length > 0) parts.push(`日期：${p.dates.join('、')}`);
      if (p.amounts && p.amounts.length > 0) parts.push(`金额：${p.amounts.join('、')}`);
      if (parts.length === 0) return;
      const suffix = `（${parts.join('；')}）`;
      const base = (p.summary || '').trim().replace(/[。；;]+$/, '');
      if (!base.includes(parts[0])) {
        p.summary = `${base}${suffix}。`;
        p.applySummary = true;
        render();
      }
    });
    document.querySelectorAll('[data-org-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        p.mode = btn.dataset.orgMode === 'replace' ? 'replace' : 'merge';
        render();
      });
    });
    document.querySelectorAll('[data-org-todo-select]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.dataset.orgTodoSelect);
        if (p.todos[idx]) {
          p.todos[idx].selected = cb.checked;
          render();
        }
      });
    });
    document.querySelectorAll('[data-org-todo-text]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.dataset.orgTodoText);
        if (p.todos[idx]) p.todos[idx].text = inp.value;
      });
    });
    document.querySelectorAll('[data-org-tag-select]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const idx = Number(cb.dataset.orgTagSelect);
        if (p.suggestedTags && p.suggestedTags[idx]) {
          p.suggestedTags[idx].selected = cb.checked;
          cb.closest('.org-tag-pick')?.classList.toggle('active', cb.checked);
        }
      });
    });
    document.getElementById('btn-confirm-organize')?.addEventListener('click', async () => {
      const targetNote = (ui.state?.notes || []).find((n) => n.id === p.noteId);
      if (!targetNote) {
        closeModal();
        return;
      }
      const chosenTodos = (p.todos || [])
        .filter((td) => td.selected && String(td.text || '').trim())
        .map((td) => ({ id: td.id, text: td.text.trim(), done: Boolean(td.done) }));
      const nextTodos = mergeOrganizedTodos(targetNote.todos || [], chosenTodos, p.mode);
      const patch = { todos: nextTodos };
      if (p.applySummary) {
        patch.summary = String(p.summary || '').trim();
      }
      const chosenTags = (p.suggestedTags || [])
        .filter((tg) => tg.selected && String(tg.name || '').trim())
        .map((tg) => tg.name.trim());
      if (chosenTags.length > 0) {
        const curTags = Array.isArray(targetNote.tags) ? targetNote.tags : [];
        const seenLower = new Set(curTags.map((t) => t.toLowerCase()));
        const nextTags = [...curTags];
        for (const tg of chosenTags) {
          if (!seenLower.has(tg.toLowerCase())) {
            seenLower.add(tg.toLowerCase());
            nextTags.push(tg);
          }
        }
        patch.tags = nextTags;
      }
      ui.modal = null;
      ui.organizePreview = null;
      ui.noteStructuredCollapsed = false;
      ui.noteTodoComposerOpen = nextTodos.length > 0;
      await invoke('update_note', { id: targetNote.id, ...patch });
      showToast('已写入摘要、标签与待办（原文未改动）');
    });
  }
  document.querySelectorAll('[data-pick-list-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById('list-color-input');
      if (inp) inp.value = btn.dataset.pickListColor;
      document.querySelectorAll('[data-pick-list-color]').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });
  document.getElementById('list-modal-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('list-name-input')?.value.trim();
    const color = document.getElementById('list-color-input')?.value || LIST_COLORS[0];
    if (!name) return;
    const editingId = ui.editingListId;
    ui.modal = null;
    ui.editingListId = null;
    if (editingId) await invoke('manage_list', { action: 'update', id: editingId, name, color });
    else await invoke('manage_list', { action: 'create', name, color });
    showToast(editingId ? '清单已更新' : `已创建清单：${name}`);
  });

  // Settings modal
  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await invoke('sync_state', { action: 'update_settings', payload: { theme: btn.dataset.setTheme } });
    });
  });
  document.getElementById('save-settings-btn')?.addEventListener('click', async () => {
    const pomodoroMinutes = Number(document.getElementById('set-pomo-min')?.value) || 25;
    const shortBreakMinutes = Number(document.getElementById('set-short-min')?.value) || 5;
    ui.modal = null;
    await invoke('sync_state', {
      action: 'update_settings',
      payload: { pomodoroMinutes, shortBreakMinutes },
    });
    if (!ui.pomoRunning) ui.pomoSecondsLeft = getPomoDuration(ui.pomoMode);
    render();
    showToast('设置已保存');
  });
  const queuePendingImport = (filename, parsed) => {
    const validated = validateImportBackupPayload(parsed, ui.state);
    ui.importError = '';
    ui.pendingImport = {
      filename,
      payload: parsed,
      summary: validated.summary,
      dedup: validated.dedup,
      exportedAt: validated.exportedAt,
      hasChecksum: validated.hasChecksum,
    };
    render();
  };

  document.getElementById('backup-reminder-open-btn')?.addEventListener('click', () => {
    ui.importError = '';
    ui.modal = 'settings';
    render();
  });
  document.getElementById('backup-reminder-dismiss-btn')?.addEventListener('click', () => {
    ui.backupReminderDismissed = true;
    render();
  });

  document.getElementById('btn-export-bundle')?.addEventListener('click', async () => {
    try {
      const sc = await invoke('export_backup', {}, true);
      if (sc?.exportPayload) {
        if (sc.state?.lists) applyStateSnapshot(sc.state);
        ui.backupReminderDismissed = false;
        const jsonText = JSON.stringify(sc.exportPayload, null, 2);
        const filename = sc.filename || `clearnote-backup-${getLocalDateStr()}.clearnote.json`;
        ui.lastExportResult = {
          savedPath: sc.savedPath || null,
          filename,
          summary: sc.summary || sc.exportPayload.summary,
          jsonText,
        };
        try {
          downloadFile(filename, jsonText, 'application/json');
        } catch {
          // Sandboxed iframes may block programmatic downloads; savedPath & copy buttons remain available
        }
        render();
        showToast(sc.savedPath ? '已导出 JSON 备份并更新备份时间' : '已生成 JSON 备份并更新备份时间');
      }
    } catch (err) {
      showToast(`导出失败：${err?.message || '未知错误'}`);
    }
  });
  document.getElementById('btn-export-notes-md')?.addEventListener('click', exportAllNotesMd);
  document.getElementById('btn-copy-export-md')?.addEventListener('click', async () => {
    const md = ui.lastMdExportResult?.markdown;
    if (!md) return;
    try {
      await navigator.clipboard.writeText(md);
      showToast('已复制全部笔记 Markdown');
    } catch {
      showToast('当前环境不允许访问剪贴板');
    }
  });
  document.getElementById('btn-copy-export-path')?.addEventListener('click', async () => {
    const p = ui.lastExportResult?.savedPath;
    if (!p) return;
    try {
      await navigator.clipboard.writeText(p);
      showToast('已复制迁移包路径');
    } catch {
      showToast('当前环境不允许访问剪贴板');
    }
  });
  document.getElementById('btn-copy-export-json')?.addEventListener('click', async () => {
    const txt = ui.lastExportResult?.jsonText;
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      showToast('已复制完整备份 JSON');
    } catch {
      showToast('当前环境不允许访问剪贴板');
    }
  });
  document.getElementById('btn-export-md')?.addEventListener('click', exportTodayMd);
  document.querySelectorAll('[data-import-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.migrationImportMode = btn.dataset.importMode === 'replace' ? 'replace' : 'merge';
      render();
    });
  });
  document.getElementById('btn-import-json')?.addEventListener('click', () => {
    document.getElementById('import-json-file')?.click();
  });
  document.getElementById('import-json-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('文件内容不是合法的 JSON 格式，请检查文件是否完整或已损坏');
      }
      queuePendingImport(file.name, parsed);
    } catch (err) {
      ui.pendingImport = null;
      ui.importError = err?.message || '解析备份文件失败';
      render();
      showToast(`导入校验失败：${ui.importError}`);
    }
  });
  document.getElementById('btn-toggle-paste-import')?.addEventListener('click', () => {
    ui.showPasteImport = !ui.showPasteImport;
    ui.importError = '';
    render();
    if (ui.showPasteImport) document.getElementById('paste-import-textarea')?.focus();
  });
  document.getElementById('paste-import-textarea')?.addEventListener('input', (e) => {
    ui.pasteImportText = e.target.value;
  });
  document.getElementById('btn-parse-paste-import')?.addEventListener('click', () => {
    const raw = (document.getElementById('paste-import-textarea')?.value ?? ui.pasteImportText ?? '').trim();
    if (!raw) {
      ui.importError = '请先粘贴 JSON 备份内容';
      render();
      return;
    }
    try {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error('粘贴内容不是合法的 JSON 格式，请确认内容完整无截断');
      }
      queuePendingImport('粘贴的 JSON 备份', parsed);
    } catch (err) {
      ui.pendingImport = null;
      ui.importError = err?.message || 'JSON 格式无效';
      render();
      showToast(`导入校验失败：${ui.importError}`);
    }
  });
  document.getElementById('import-path-input')?.addEventListener('input', (e) => {
    ui.importPathValue = e.target.value;
  });
  document.getElementById('btn-import-path')?.addEventListener('click', async () => {
    const filePath = (document.getElementById('import-path-input')?.value ?? ui.importPathValue ?? '').trim();
    if (!filePath) {
      ui.importError = '请输入备份文件的本机绝对路径';
      render();
      return;
    }
    try {
      const sc = await invoke('import_backup', { filePath, mode: ui.migrationImportMode });
      if (sc?.result) {
        ui.importPathValue = '';
        ui.importError = '';
        ui.modal = null;
        render();
        showToast(`已${sc.result.mode === 'replace' ? '覆盖' : '合并'}导入（新增 ${sc.result.addedTasks} 任务 / ${sc.result.addedNotes} 笔记）`);
      }
    } catch (err) {
      ui.importError = err?.message || '路径导入失败，请检查文件是否有效';
      render();
      showToast(`导入失败：${ui.importError}`);
    }
  });
  document.getElementById('btn-cancel-import')?.addEventListener('click', () => {
    ui.pendingImport = null;
    ui.importError = '';
    render();
  });
  document.getElementById('btn-confirm-import')?.addEventListener('click', async () => {
    if (!ui.pendingImport) return;
    const payload = ui.pendingImport.payload;
    const mode = ui.migrationImportMode;
    try {
      const sc = await invoke('sync_state', { action: 'import_data', payload: { data: payload, mode } });
      if (sc?.result) {
        ui.pendingImport = null;
        ui.importError = '';
        ui.pasteImportText = '';
        ui.showPasteImport = false;
        ui.modal = null;
        render();
        showToast(`已${sc.result.mode === 'replace' ? '覆盖' : '合并'}导入（新增 ${sc.result.addedTasks} 任务 / ${sc.result.addedNotes} 笔记）`);
      } else {
        ui.pendingImport = null;
        ui.importError = '';
        ui.modal = null;
        render();
        showToast('备份已导入');
      }
    } catch (err) {
      ui.importError = err?.message || '导入失败，现有数据未被修改';
      render();
      showToast(`导入失败：${ui.importError}`);
    }
  });

  bindDragDrop();
}

function bindNoteCheckboxes(noteId) {
  const previewEl = document.getElementById('note-preview-area');
  bindMarkdownLinks(previewEl);
  document.querySelectorAll('#note-preview-area .md-checkbox').forEach((cb) => {
    cb.addEventListener('change', async () => {
      const activeNote = (ui.state?.notes || []).find((n) => n.id === noteId);
      const contentEl = document.getElementById('note-content-input');
      const liveSource = contentEl ? contentEl.value : (activeNote?.content || '');
      const lineIndex = Number(cb.dataset.lineIndex);
      const nextContent = toggleMarkdownChecklistLine(liveSource, lineIndex);
      if (nextContent === liveSource) return;
      if (ui.noteSaveTimer) {
        clearTimeout(ui.noteSaveTimer);
        ui.noteSaveTimer = null;
      }
      if (activeNote) activeNote.content = nextContent;
      if (contentEl) contentEl.value = nextContent;
      ui.noteSaveStatus = '已保存';
      await invoke('update_note', { id: noteId, content: nextContent });
    });
  });
}

function setupGlobalShortcuts() {
  document.addEventListener('click', (e) => {
    if (ui.draft.openPopover && !e.target.closest('.qa-picker-wrap')) {
      ui.draft.openPopover = null;
      render();
    }
  });
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      ui.draft.openPopover = null;
      ui.cmdOpen = !ui.cmdOpen;
      ui.cmdQuery = '';
      ui.cmdIndex = 0;
      render();
      if (ui.cmdOpen) document.getElementById('cmd-input')?.focus();
    } else if (e.key === 'Escape') {
      if (ui.draft.openPopover) { ui.draft.openPopover = null; render(); }
      else if (ui.cmdOpen) { ui.cmdOpen = false; render(); }
      else if (ui.modal) { ui.modal = null; ui.organizePreview = null; render(); }
      else if (ui.pomoOpen) { ui.pomoOpen = false; render(); }
      else if (ui.selectedTaskId && window.innerWidth < 1024) { ui.selectedTaskId = null; render(); }
    }
  });
}

async function bootstrap() {
  setupGlobalShortcuts();
  let hasExplicitInitialView = false;

  ui.transport = await createTransport({
    onStatePush: (sc) => {
      if (sc?.lists && sc?.tasks) {
        if (ui.state && typeof sc.revision === 'number' && sc.revision <= ui.state.revision) {
          return;
        }
        if (ui.state && (ui.draft.openPopover || isEditingTextInput() || ui.pendingTaskDesc || ui.noteSaveTimer)) {
          return;
        }
        if (sc.initialView && !ui.state) {
          ui.view = sc.initialView;
          hasExplicitInitialView = true;
        }
        if (sc.initialLayout && !ui.state) ui.layout = sc.initialLayout;
        applyStateSnapshot(sc);
        render();
      }
    },
    onHostThemeChange: (theme) => {
      if (theme === 'dark' || theme === 'light') {
        ui.hostTheme = theme;
        applyTheme();
        if (ui.state) render();
      }
    },
    onToolInput: (args) => {
      if (args?.view) {
        ui.view = args.view;
        hasExplicitInitialView = true;
      }
      if (args?.layout) ui.layout = args.layout;
      if (args?.listId) ui.activeListId = args.listId;
    },
  });

  // Load initial state immediately
  const sc = await invoke('get_workspace_state', {}, true);
  if (!ui.state && sc?.lists) applyStateSnapshot(sc);
  ui.pomoSecondsLeft = getPomoDuration(ui.pomoMode);
  if (!hasExplicitInitialView && !ui.activeListId) {
    ui.view = ui.state?.settings?.defaultView || 'all';
  }
  render();

  // In MCP App mode, silently poll revision every 4s when visible to pick up standalone edits
  if (ui.transport.mode === 'mcp-app') {
    const syncSilent = async () => {
      if (document.visibilityState !== 'visible') return;
      // Do not clobber active text inputs, pending saves, or open quick-add popovers while interacting
      if (ui.draft.openPopover || isEditingTextInput() || ui.pendingTaskDesc || ui.noteSaveTimer) return;
      try {
        const rev = ui.state?.revision ?? 0;
        const res = await ui.transport.callTool('get_workspace_state', { ifRevisionChangedFrom: rev });
        const next = res?.structuredContent;
        if (next && !next.unchanged && next.lists) {
          if (isEditingTextInput() || ui.pendingTaskDesc || ui.noteSaveTimer) return;
          applyStateSnapshot(next);
          render();
        }
      } catch {
        // Ignore transient poll errors
      }
    };
    ui.pollTimer = setInterval(syncSilent, 4000);
    window.addEventListener('focus', syncSilent);
    document.addEventListener('visibilitychange', syncSilent);
  }

  // Follow OS theme changes when preference is system
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', applyTheme);
  }
}

bootstrap();
