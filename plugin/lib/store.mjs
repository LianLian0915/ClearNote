import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {
  getLocalDateStr,
  addDaysToDateStr,
  computeNextDueDate,
  parseQuickTask,
} from './quick-parse.mjs';
import { formatAllNotesToMarkdown } from './note-export.mjs';

const DATA_VERSION = 1;
const VALID_STATUSES = new Set(['todo', 'in_progress', 'done']);
const VALID_RECURRENCES = new Set(['none', 'daily', 'weekdays', 'weekly', 'monthly']);
const VALID_NOTE_COLORS = new Set(['default', 'sand', 'sage', 'sky', 'rose']);
const VALID_THEMES = new Set(['system', 'light', 'dark']);
const VALID_VIEWS = new Set(['inbox', 'today', 'upcoming', 'flagged', 'all', 'notes', 'completed', 'trash']);

function makeId(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function nowIso() {
  return new Date().toISOString();
}

function ensureWritableDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  fs.accessSync(dir, fs.constants.W_OK);
  return dir;
}

/**
 * Resolve shared data.json path across AGY plugin & standalone desktop app.
 * Priority:
 *   1. CLEARNOTE_DATA_DIR env var (always wins)
 *   2. options.dataDir when options.isolated is true (used by tests/validation)
 *   3. ~/.clearnote-todo (shared live store across both modes)
 *   4. options.dataDir fallback (e.g. ${PLUGIN_DATA}) if home is not writable
 *   5. os.tmpdir()/clearnote-todo final fallback
 */
export function resolveDataFilePath(options = {}) {
  const candidates = [];
  if (process.env.CLEARNOTE_DATA_DIR) {
    candidates.push(path.resolve(process.env.CLEARNOTE_DATA_DIR));
  }
  if (options.isolated && options.dataDir) {
    candidates.push(path.resolve(options.dataDir));
  }
  if (!options.isolated) {
    const home = os.homedir();
    if (home) {
      candidates.push(path.join(home, '.clearnote-todo'));
    }
    if (options.dataDir) {
      candidates.push(path.resolve(options.dataDir));
    }
  }
  candidates.push(path.join(os.tmpdir(), 'clearnote-todo'));

  for (const dir of candidates) {
    try {
      ensureWritableDir(dir);
      return path.join(dir, 'data.json');
    } catch {
      // Try next candidate
    }
  }
  throw new Error('无法找到可写的 ClearNote 数据目录');
}

function buildDefaultSeed(nowDate = new Date()) {
  const today = getLocalDateStr(nowDate);
  const tomorrow = addDaysToDateStr(today, 1);
  const inThreeDays = addDaysToDateStr(today, 3);
  const ts = nowDate.toISOString();

  return {
    version: DATA_VERSION,
    revision: 1,
    lists: [
      { id: 'work', name: '工作', color: '#2F6FED', icon: 'briefcase', order: 0 },
      { id: 'personal', name: '个人', color: '#16A34A', icon: 'home', order: 1 },
      { id: 'learning', name: '学习', color: '#D97706', icon: 'book', order: 2 },
    ],
    tasks: [
      {
        id: 'task_seed_1',
        title: '整理 Q1 产品路线图并确认里程碑',
        description: '参考本周评审结论，重点对齐：\n- [x] 汇总各模块需求优先级\n- [ ] 核对研发排期与依赖风险\n- [ ] 发出评审会议纪要',
        listId: 'work',
        status: 'in_progress',
        priority: 1,
        urgent: true,
        important: true,
        dueDate: today,
        dueTime: '17:00',
        recurrence: 'none',
        tags: ['产品', '评审'],
        subtasks: [
          { id: 'sub_1', title: '汇总核心用户反馈', done: true },
          { id: 'sub_2', title: '拉齐前后端排期表', done: false },
          { id: 'sub_3', title: '确认发布验收标准', done: false },
        ],
        flagged: true,
        order: 0,
        pomodoroCount: 2,
        linkedNoteIds: ['note_seed_2'],
        createdAt: ts,
        updatedAt: ts,
        completedAt: null,
        deletedAt: null,
      },
      {
        id: 'task_seed_2',
        title: '每日晨间复盘与今日 3 件重点任务',
        description: '花 5 分钟检查昨日遗留，确认今天最重要的 3 件事（MIT）。',
        listId: 'personal',
        status: 'todo',
        priority: 2,
        urgent: false,
        important: true,
        dueDate: today,
        dueTime: '09:30',
        recurrence: 'weekdays',
        tags: ['习惯', '复盘'],
        subtasks: [],
        flagged: false,
        order: 1,
        pomodoroCount: 0,
        linkedNoteIds: [],
        createdAt: ts,
        updatedAt: ts,
        completedAt: null,
        deletedAt: null,
      },
      {
        id: 'task_seed_3',
        title: '购买无线机械键盘手托与替换键帽',
        description: '对比胡桃木与硅胶材质，优先选择 75% 配列尺寸。',
        listId: 'inbox',
        status: 'todo',
        priority: 3,
        urgent: true,
        important: false,
        dueDate: tomorrow,
        dueTime: null,
        recurrence: 'none',
        tags: ['购物'],
        subtasks: [],
        flagged: false,
        order: 2,
        pomodoroCount: 0,
        linkedNoteIds: [],
        createdAt: ts,
        updatedAt: ts,
        completedAt: null,
        deletedAt: null,
      },
      {
        id: 'task_seed_4',
        title: '阅读《设计心理学》第 4 章并整理读书笔记',
        description: '重点记录“概念模型”与“自然映射”在界面交互中的应用案例。',
        listId: 'learning',
        status: 'todo',
        priority: 2,
        urgent: false,
        important: true,
        dueDate: inThreeDays,
        dueTime: null,
        recurrence: 'none',
        tags: ['阅读', 'UX'],
        subtasks: [
          { id: 'sub_4', title: '精读第 4 章并划线', done: false },
          { id: 'sub_5', title: '输出 3 条实践要点到记事本', done: false },
        ],
        flagged: false,
        order: 3,
        pomodoroCount: 1,
        linkedNoteIds: [],
        createdAt: ts,
        updatedAt: ts,
        completedAt: null,
        deletedAt: null,
      },
      {
        id: 'task_seed_5',
        title: '体验 ClearNote 快速录入语法',
        description: '试试在顶部输入框键入：`准备周报 !p1 @明天 #工作 +工作 ~每周`',
        listId: 'personal',
        status: 'done',
        priority: 4,
        urgent: false,
        important: false,
        dueDate: today,
        dueTime: null,
        recurrence: 'none',
        tags: ['上手'],
        subtasks: [],
        flagged: false,
        order: 4,
        pomodoroCount: 0,
        linkedNoteIds: ['note_seed_1'],
        createdAt: ts,
        updatedAt: ts,
        completedAt: ts,
        deletedAt: null,
      },
    ],
    notes: [
      {
        id: 'note_seed_1',
        title: '欢迎使用 ClearNote 记事本',
        content: `# 欢迎使用 ClearNote

一个同时支持 **Google Antigravity 看板插件** 与 **独立桌面应用** 的极简效率工具。两端的每一条改动都会实时写入同一份本地数据文件并自动同步。

## 快速录入语法
在顶部新建任务时，可直接输入自然标签：
- \`#标签\` — 自动添加标签（如 \`#工作\` \`#评审\`）
- \`!p1\` / \`!p2\` / \`!p3\` / \`!p4\` — 设置优先级（也支持 \`!紧急\` \`!重要\`）
- \`@今天\` / \`@明天\` / \`@下周一\` / \`@2026-12-31\` — 设置截止日期
- \`+清单名\` — 归类到指定清单（如 \`+工作\`）
- \`~每天\` / \`~工作日\` / \`~每周\` / \`~每月\` — 设置重复任务

## 上手清单（点击可直接勾选）
- [x] 打开 ClearNote 熟悉「清单 / 看板 / 四象限 / 记事本」四视图
- [ ] 在顶部试着录入一条带 \`!p1 @今天 #测试\` 的任务
- [ ] 点击右上角 **番茄钟** 开启 25 分钟专注
- [ ] 按 \`Ctrl+K\` 唤起全局命令面板与快速搜索

> 提示：在预览模式下直接勾选复选框，Markdown 源文件会自动保存更新。`,
        folder: '指南',
        tags: ['上手', '快捷键'],
        todos: [],
        summary: '',
        color: 'sand',
        pinned: true,
        linkedTaskIds: ['task_seed_5'],
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      },
      {
        id: 'note_seed_2',
        title: '产品评审会议纪要 · 模板',
        content: `## 会议信息
- 时间：${today} 14:00
- 主题：Q1 路线图与核心体验优化

## 讨论结论
1. **双模式协同**：保持本地 JSON 存储零云端依赖，支持导入/导出 Markdown 与备份。
2. **窄栏适配**：确保在 Antigravity 右侧辅助面板（360px+）下无横向溢出。
3. **专注工作流**：番茄钟与具体任务绑定，结束后自动累计专注次数。

## 行动项
- [ ] 输出设计稿与核心交互验收清单
- [ ] 补齐核心逻辑自动化单测
- [ ] 周五前完成内部试用反馈收集`,
        folder: '工作',
        tags: ['会议', '产品'],
        todos: [],
        summary: '',
        color: 'sky',
        pinned: false,
        linkedTaskIds: ['task_seed_1'],
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      },
    ],
    pomodoroLog: [
      {
        id: 'pomo_seed_1',
        taskId: 'task_seed_1',
        durationMinutes: 25,
        mode: 'focus',
        completedAt: ts,
      },
    ],
    settings: {
      theme: 'system',
      defaultView: 'all',
      pomodoroMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      lastBackupAt: null,
    },
  };
}

function normalizePriority(value, fallback = 4) {
  const num = Number(value);
  if (num >= 1 && num <= 4) return Math.round(num);
  return fallback;
}

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  const seen = new Set();
  const out = [];
  for (const t of tags) {
    const clean = String(t ?? '').replace(/^#/, '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function normalizeSubtasks(subtasks) {
  if (!Array.isArray(subtasks)) return [];
  return subtasks
    .filter((s) => s && typeof s.title === 'string' && s.title.trim())
    .map((s) => ({
      id: typeof s.id === 'string' && s.id ? s.id : makeId('sub'),
      title: s.title.trim(),
      done: Boolean(s.done),
    }));
}

function normalizeNoteTodos(todos) {
  if (!Array.isArray(todos)) return [];
  const out = [];
  for (const item of todos) {
    if (typeof item === 'string') {
      const text = item.trim();
      if (text) out.push({ id: makeId('ntodo'), text, done: false });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const text = String(item.text ?? item.title ?? '').trim();
    if (!text) continue;
    out.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : makeId('ntodo'),
      text,
      done: Boolean(item.done),
    });
  }
  return out;
}

function normalizeNote(rawNote) {
  const ts = nowIso();
  if (typeof rawNote === 'string') {
    const firstLine = rawNote
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s*/, '').trim())
      .find(Boolean);
    return {
      id: makeId('note'),
      title: firstLine ? firstLine.slice(0, 60) : '无标题笔记',
      content: rawNote,
      folder: '',
      tags: [],
      todos: [],
      summary: '',
      color: 'default',
      pinned: false,
      linkedTaskIds: [],
      createdAt: ts,
      updatedAt: ts,
      deletedAt: null,
    };
  }
  if (!rawNote || typeof rawNote !== 'object') return null;
  const hasId = typeof rawNote.id === 'string' && rawNote.id.trim();
  return {
    id: hasId ? rawNote.id : makeId('note'),
    title: typeof rawNote.title === 'string' && rawNote.title.trim() ? rawNote.title.trim() : '无标题笔记',
    content: typeof rawNote.content === 'string' ? rawNote.content : '',
    folder: typeof rawNote.folder === 'string' ? rawNote.folder.trim() : '',
    tags: normalizeTags(rawNote.tags),
    todos: normalizeNoteTodos(rawNote.todos),
    summary: typeof rawNote.summary === 'string' ? rawNote.summary.trim() : '',
    color: VALID_NOTE_COLORS.has(rawNote.color) ? rawNote.color : 'default',
    pinned: Boolean(rawNote.pinned),
    linkedTaskIds: Array.isArray(rawNote.linkedTaskIds) ? rawNote.linkedTaskIds.filter((x) => typeof x === 'string') : [],
    createdAt: typeof rawNote.createdAt === 'string' ? rawNote.createdAt : ts,
    updatedAt: typeof rawNote.updatedAt === 'string' ? rawNote.updatedAt : ts,
    deletedAt: typeof rawNote.deletedAt === 'string' ? rawNote.deletedAt : null,
  };
}

function needsNotesMigration(rawNotes) {
  if (!Array.isArray(rawNotes)) return false;
  return rawNotes.some((n) => {
    if (typeof n === 'string') return true;
    if (!n || typeof n !== 'object') return true;
    if (typeof n.id !== 'string' || !n.id.trim()) return true;
    if (!Array.isArray(n.todos)) return true;
    if (typeof n.summary !== 'string') return true;
    return n.todos.some((td) => !td || typeof td !== 'object' || typeof td.id !== 'string' || typeof td.text !== 'string' || typeof td.done !== 'boolean');
  });
}

function normalizeState(raw) {
  const seed = buildDefaultSeed();
  const data = raw && typeof raw === 'object' ? raw : {};
  const lists = Array.isArray(data.lists)
    ? data.lists
        .filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string')
        .map((l, idx) => ({
          id: l.id,
          name: l.name.trim() || '未命名清单',
          color: typeof l.color === 'string' && l.color ? l.color : '#2F6FED',
          icon: typeof l.icon === 'string' && l.icon ? l.icon : 'list',
          order: Number.isFinite(l.order) ? l.order : idx,
        }))
    : seed.lists;

  const tasks = Array.isArray(data.tasks)
    ? data.tasks
        .filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string')
        .map((t, idx) => {
          const priority = normalizePriority(t.priority, 4);
          const status = VALID_STATUSES.has(t.status) ? t.status : 'todo';
          const recurrence = VALID_RECURRENCES.has(t.recurrence) ? t.recurrence : 'none';
          const important = typeof t.important === 'boolean' ? t.important : priority <= 2;
          const urgent = typeof t.urgent === 'boolean' ? t.urgent : priority === 1 || priority === 3;
          return {
            id: t.id,
            title: t.title.trim() || '未命名任务',
            description: typeof t.description === 'string' ? t.description : '',
            listId: typeof t.listId === 'string' && t.listId ? t.listId : 'inbox',
            status,
            priority,
            urgent,
            important,
            dueDate: typeof t.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.dueDate) ? t.dueDate : null,
            dueTime: typeof t.dueTime === 'string' && /^\d{2}:\d{2}$/.test(t.dueTime) ? t.dueTime : null,
            recurrence,
            tags: normalizeTags(t.tags),
            subtasks: normalizeSubtasks(t.subtasks),
            flagged: Boolean(t.flagged),
            order: Number.isFinite(t.order) ? t.order : idx,
            pomodoroCount: Number.isFinite(t.pomodoroCount) && t.pomodoroCount >= 0 ? Math.floor(t.pomodoroCount) : 0,
            linkedNoteIds: Array.isArray(t.linkedNoteIds) ? t.linkedNoteIds.filter((x) => typeof x === 'string') : [],
            createdAt: typeof t.createdAt === 'string' ? t.createdAt : nowIso(),
            updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : nowIso(),
            completedAt: status === 'done' ? (typeof t.completedAt === 'string' ? t.completedAt : nowIso()) : null,
            deletedAt: typeof t.deletedAt === 'string' ? t.deletedAt : null,
          };
        })
    : [];

  const notes = Array.isArray(data.notes)
    ? data.notes.map((n) => normalizeNote(n)).filter(Boolean)
    : [];

  const pomodoroLog = Array.isArray(data.pomodoroLog) ? data.pomodoroLog.slice(-500) : [];
  const rawSettings = data.settings && typeof data.settings === 'object' ? data.settings : {};
  const rawLastBackup = rawSettings.lastBackupAt;
  const lastBackupAt =
    typeof rawLastBackup === 'string' && Number.isFinite(Date.parse(rawLastBackup))
      ? new Date(Date.parse(rawLastBackup)).toISOString()
      : null;
  const settings = {
    theme: VALID_THEMES.has(rawSettings.theme) ? rawSettings.theme : 'system',
    defaultView: VALID_VIEWS.has(rawSettings.defaultView) ? rawSettings.defaultView : 'all',
    pomodoroMinutes: Math.min(120, Math.max(1, Number(rawSettings.pomodoroMinutes) || 25)),
    shortBreakMinutes: Math.min(60, Math.max(1, Number(rawSettings.shortBreakMinutes) || 5)),
    longBreakMinutes: Math.min(60, Math.max(1, Number(rawSettings.longBreakMinutes) || 15)),
    lastBackupAt,
  };

  return {
    version: DATA_VERSION,
    revision: Number.isInteger(data.revision) && data.revision >= 0 ? data.revision : 1,
    lists,
    tasks,
    notes,
    pomodoroLog,
    settings,
  };
}

export class ClearNoteStore {
  constructor(options = {}) {
    this.dataFile = options.dataFile ? path.resolve(options.dataFile) : resolveDataFilePath(options);
    this.isolated = Boolean(options.isolated);
    this._lastStatKey = null;
    this._state = null;
    this._init();
  }

  _init() {
    const dir = path.dirname(this.dataFile);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(this.dataFile)) {
      this._state = buildDefaultSeed();
      this._writeAtomic();
    } else {
      this._reloadIfChanged(true);
    }
  }

  _statKey() {
    try {
      const st = fs.statSync(this.dataFile);
      return `${st.mtimeMs}:${st.size}`;
    } catch {
      return null;
    }
  }

  _reloadIfChanged(force = false) {
    const key = this._statKey();
    if (!force && key && key === this._lastStatKey && this._state) {
      return false;
    }
    try {
      const text = fs.readFileSync(this.dataFile, 'utf8');
      const parsed = JSON.parse(text);
      const shouldMigrateNotes = needsNotesMigration(parsed?.notes);
      this._state = normalizeState(parsed);
      this._lastStatKey = key;
      if (shouldMigrateNotes) {
        this._writeAtomic();
      }
      return true;
    } catch (err) {
      if (!this._state) {
        // Corrupted file on cold boot: preserve backup and seed cleanly
        try {
          if (fs.existsSync(this.dataFile)) {
            fs.copyFileSync(this.dataFile, `${this.dataFile}.bak.${Date.now()}`);
          }
        } catch {
          // Ignore backup error
        }
        this._state = buildDefaultSeed();
        this._writeAtomic();
      } else {
        // Transient read during concurrent write; keep last valid snapshot
        console.error('[ClearNoteStore] 读取 data.json 失败，保留内存快照:', err.message);
      }
      return false;
    }
  }

  _writeAtomic() {
    const dir = path.dirname(this.dataFile);
    fs.mkdirSync(dir, { recursive: true });
    const tmpFile = path.join(dir, `.data.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`);
    const payload = JSON.stringify(this._state, null, 2);
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, this.dataFile);
    this._lastStatKey = this._statKey();
  }

  _mutate(fn) {
    this._reloadIfChanged();
    const res = fn(this._state);
    this._state.revision = (this._state.revision || 0) + 1;
    this._writeAtomic();
    return res;
  }

  getDataFile() {
    return this.dataFile;
  }

  getRevision() {
    this._reloadIfChanged();
    return this._state.revision;
  }

  getState() {
    this._reloadIfChanged();
    return {
      ...structuredClone(this._state),
      dataFile: this.dataFile,
      stats: this.getStats(),
    };
  }

  getStats(nowDate = new Date()) {
    this._reloadIfChanged();
    const todayStr = getLocalDateStr(nowDate);
    const weekEndStr = addDaysToDateStr(todayStr, 7);

    const activeTasks = this._state.tasks.filter((t) => !t.deletedAt);
    const openTasks = activeTasks.filter((t) => t.status !== 'done');
    const deletedTasks = this._state.tasks.filter((t) => Boolean(t.deletedAt));
    const activeNotes = this._state.notes.filter((n) => !n.deletedAt);
    const deletedNotes = this._state.notes.filter((n) => Boolean(n.deletedAt));

    const byList = { inbox: 0 };
    for (const l of this._state.lists) {
      byList[l.id] = 0;
    }
    const byTag = {};

    let todayCount = 0;
    let overdueCount = 0;
    let upcomingCount = 0;
    let flaggedCount = 0;
    let doneCount = 0;
    let todayDoneCount = 0;

    for (const t of activeTasks) {
      if (t.status === 'done') {
        doneCount += 1;
        if (t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr) {
          todayDoneCount += 1;
        } else if (t.dueDate === todayStr) {
          todayDoneCount += 1;
        }
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(byList, t.listId)) {
        byList[t.listId] += 1;
      } else {
        byList.inbox += 1;
      }
      for (const tag of t.tags) {
        byTag[tag] = (byTag[tag] || 0) + 1;
      }
      if (t.flagged) flaggedCount += 1;
      if (t.dueDate) {
        if (t.dueDate < todayStr) {
          overdueCount += 1;
          todayCount += 1;
        } else if (t.dueDate === todayStr) {
          todayCount += 1;
        } else if (t.dueDate <= weekEndStr) {
          upcomingCount += 1;
        }
      }
    }

    for (const n of activeNotes) {
      for (const tag of n.tags) {
        byTag[tag] = (byTag[tag] || 0) + 1;
      }
    }

    const todayPomodoros = this._state.pomodoroLog.filter(
      (p) => p && p.mode === 'focus' && p.completedAt && getLocalDateStr(new Date(p.completedAt)) === todayStr
    ).length;

    return {
      inbox: byList.inbox || 0,
      today: todayCount,
      overdue: overdueCount,
      todayDone: todayDoneCount,
      upcoming: upcomingCount,
      flagged: flaggedCount,
      all: openTasks.length,
      completed: doneCount,
      notes: activeNotes.length,
      trash: deletedTasks.length + deletedNotes.length,
      todayPomodoros,
      byList,
      byTag,
    };
  }

  listTasks(filters = {}) {
    this._reloadIfChanged();
    const todayStr = getLocalDateStr();
    const weekEndStr = addDaysToDateStr(todayStr, 7);
    const {
      view,
      listId,
      status,
      priority,
      tag,
      query,
      includeCompleted = true,
      includeDeleted = false,
      sort = 'order',
    } = filters || {};

    let items = this._state.tasks.filter((t) => {
      if (view === 'trash') return Boolean(t.deletedAt);
      if (!includeDeleted && t.deletedAt) return false;
      if (view === 'completed') return t.status === 'done';
      if (view === 'inbox') return t.listId === 'inbox' && (includeCompleted || t.status !== 'done');
      if (view === 'today') {
        const isDueTodayOrOverdue = Boolean(t.dueDate && t.dueDate <= todayStr);
        const isCompletedToday = t.status === 'done' && t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr;
        return (isDueTodayOrOverdue || isCompletedToday) && (includeCompleted || t.status !== 'done');
      }
      if (view === 'upcoming') {
        return Boolean(t.dueDate && t.dueDate > todayStr && t.dueDate <= weekEndStr) && (includeCompleted || t.status !== 'done');
      }
      if (view === 'flagged') return t.flagged && (includeCompleted || t.status !== 'done');
      if (!includeCompleted && t.status === 'done') return false;
      return true;
    });

    if (listId && view !== 'trash') {
      items = items.filter((t) => t.listId === listId);
    }
    if (status && VALID_STATUSES.has(status)) {
      items = items.filter((t) => t.status === status);
    }
    if (priority != null && Number(priority) >= 1 && Number(priority) <= 4) {
      items = items.filter((t) => t.priority === Number(priority));
    }
    if (tag) {
      items = items.filter((t) => t.tags.includes(String(tag).replace(/^#/, '')));
    }
    if (query && String(query).trim()) {
      const q = String(query).trim().toLowerCase();
      items = items.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.tags.some((tg) => tg.toLowerCase().includes(q)) ||
          t.subtasks.some((s) => s.title.toLowerCase().includes(q))
      );
    }

    items = structuredClone(items);
    items.sort((a, b) => {
      if (sort === 'priority') {
        return a.priority - b.priority || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.order - b.order;
      }
      if (sort === 'dueDate') {
        return (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.priority - b.priority || a.order - b.order;
      }
      if (sort === 'createdAt') {
        return b.createdAt.localeCompare(a.createdAt);
      }
      return a.order - b.order || a.priority - b.priority;
    });

    return items;
  }

  createTask(input = {}) {
    return this._mutate((state) => {
      const rawTitle = String(input.title ?? '').trim();
      if (!rawTitle) throw new Error('任务标题不能为空');

      const useQuickParse = input.quickParse !== false;
      const parsed = useQuickParse ? parseQuickTask(rawTitle, state.lists) : { title: rawTitle, tags: [] };

      const priority = normalizePriority(input.priority ?? parsed.priority, 4);
      const listId = input.listId || parsed.listId || 'inbox';
      const validListId = listId === 'inbox' || state.lists.some((l) => l.id === listId) ? listId : 'inbox';
      const status = VALID_STATUSES.has(input.status) ? input.status : 'todo';
      const recurrence = VALID_RECURRENCES.has(input.recurrence ?? parsed.recurrence)
        ? (input.recurrence ?? parsed.recurrence)
        : 'none';
      const dueDate = input.dueDate !== undefined
        ? (input.dueDate || null)
        : (parsed.dueDate || null);

      const mergedTags = normalizeTags([...(parsed.tags || []), ...(input.tags || [])]);
      const minOrder = state.tasks.reduce((acc, t) => Math.min(acc, t.order), 0);
      const ts = nowIso();

      const task = {
        id: makeId('task'),
        title: parsed.title || rawTitle,
        description: typeof input.description === 'string' ? input.description : '',
        listId: validListId,
        status,
        priority,
        urgent: typeof input.urgent === 'boolean' ? input.urgent : priority === 1 || priority === 3,
        important: typeof input.important === 'boolean' ? input.important : priority <= 2,
        dueDate: typeof dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null,
        dueTime: typeof input.dueTime === 'string' && /^\d{2}:\d{2}$/.test(input.dueTime) ? input.dueTime : null,
        recurrence,
        tags: mergedTags,
        subtasks: normalizeSubtasks(input.subtasks),
        flagged: Boolean(input.flagged),
        order: Number.isFinite(input.order) ? input.order : minOrder - 1,
        pomodoroCount: 0,
        linkedNoteIds: Array.isArray(input.linkedNoteIds) ? input.linkedNoteIds.filter((x) => typeof x === 'string') : [],
        createdAt: ts,
        updatedAt: ts,
        completedAt: status === 'done' ? ts : null,
        deletedAt: null,
      };
      state.tasks.push(task);
      return structuredClone(task);
    });
  }

  updateTask(id, patch = {}) {
    return this._mutate((state) => {
      const task = state.tasks.find((t) => t.id === id);
      if (!task) throw new Error(`未找到任务: ${id}`);

      if (patch.title !== undefined) {
        const clean = String(patch.title).trim();
        if (!clean) throw new Error('任务标题不能为空');
        task.title = clean;
      }
      if (patch.description !== undefined) task.description = String(patch.description);
      if (patch.listId !== undefined) {
        task.listId = patch.listId === 'inbox' || state.lists.some((l) => l.id === patch.listId)
          ? patch.listId
          : 'inbox';
      }
      if (patch.status !== undefined && VALID_STATUSES.has(patch.status)) {
        task.status = patch.status;
        task.completedAt = patch.status === 'done' ? (task.completedAt || nowIso()) : null;
      }
      if (patch.priority !== undefined) {
        task.priority = normalizePriority(patch.priority, task.priority);
      }
      if (patch.urgent !== undefined) task.urgent = Boolean(patch.urgent);
      if (patch.important !== undefined) task.important = Boolean(patch.important);
      if (patch.dueDate !== undefined) {
        task.dueDate = patch.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate) ? patch.dueDate : null;
      }
      if (patch.dueTime !== undefined) {
        task.dueTime = patch.dueTime && /^\d{2}:\d{2}$/.test(patch.dueTime) ? patch.dueTime : null;
      }
      if (patch.recurrence !== undefined && VALID_RECURRENCES.has(patch.recurrence)) {
        task.recurrence = patch.recurrence;
      }
      if (patch.tags !== undefined) task.tags = normalizeTags(patch.tags);
      if (patch.subtasks !== undefined) task.subtasks = normalizeSubtasks(patch.subtasks);
      if (patch.flagged !== undefined) task.flagged = Boolean(patch.flagged);
      if (patch.order !== undefined && Number.isFinite(patch.order)) task.order = patch.order;
      if (patch.linkedNoteIds !== undefined && Array.isArray(patch.linkedNoteIds)) {
        task.linkedNoteIds = patch.linkedNoteIds.filter((x) => typeof x === 'string');
      }
      task.updatedAt = nowIso();
      return structuredClone(task);
    });
  }

  toggleTask(id) {
    return this._mutate((state) => {
      const task = state.tasks.find((t) => t.id === id);
      if (!task) throw new Error(`未找到任务: ${id}`);

      const ts = nowIso();
      let spawnedNext = null;
      if (task.status === 'done') {
        task.status = 'todo';
        task.completedAt = null;
      } else {
        task.status = 'done';
        task.completedAt = ts;
        // Automatically schedule next occurrence for recurring tasks
        if (task.recurrence && task.recurrence !== 'none') {
          const nextDue = computeNextDueDate(task.dueDate, task.recurrence);
          const minOrder = state.tasks.reduce((acc, t) => Math.min(acc, t.order), 0);
          spawnedNext = {
            id: makeId('task'),
            title: task.title,
            description: task.description,
            listId: task.listId,
            status: 'todo',
            priority: task.priority,
            urgent: task.urgent,
            important: task.important,
            dueDate: nextDue,
            dueTime: task.dueTime,
            recurrence: task.recurrence,
            tags: [...task.tags],
            subtasks: task.subtasks.map((s) => ({ id: makeId('sub'), title: s.title, done: false })),
            flagged: task.flagged,
            order: minOrder - 1,
            pomodoroCount: 0,
            linkedNoteIds: [...task.linkedNoteIds],
            createdAt: ts,
            updatedAt: ts,
            completedAt: null,
            deletedAt: null,
          };
          state.tasks.push(spawnedNext);
          // Mark completed copy as non-recurring to prevent duplicates if toggled repeatedly
          task.recurrence = 'none';
        }
      }
      task.updatedAt = ts;
      return {
        task: structuredClone(task),
        nextTask: spawnedNext ? structuredClone(spawnedNext) : null,
      };
    });
  }

  deleteTask(id, permanent = false) {
    return this._mutate((state) => {
      const idx = state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) throw new Error(`未找到任务: ${id}`);
      if (permanent) {
        const [removed] = state.tasks.splice(idx, 1);
        return { deleted: structuredClone(removed), permanent: true };
      }
      const ts = nowIso();
      state.tasks[idx].deletedAt = ts;
      state.tasks[idx].updatedAt = ts;
      return { deleted: structuredClone(state.tasks[idx]), permanent: false };
    });
  }

  restoreTask(id) {
    return this._mutate((state) => {
      const task = state.tasks.find((t) => t.id === id);
      if (!task) throw new Error(`未找到任务: ${id}`);
      task.deletedAt = null;
      task.updatedAt = nowIso();
      return structuredClone(task);
    });
  }

  reorderTasks(orderedIds = [], statusOverride = null) {
    return this._mutate((state) => {
      const ts = nowIso();
      const ids = Array.isArray(orderedIds) ? orderedIds : [];
      ids.forEach((id, idx) => {
        const task = state.tasks.find((t) => t.id === id);
        if (!task) return;
        task.order = idx;
        if (statusOverride && VALID_STATUSES.has(statusOverride) && task.status !== statusOverride) {
          task.status = statusOverride;
          task.completedAt = statusOverride === 'done' ? ts : null;
        }
        task.updatedAt = ts;
      });
      return { count: ids.length };
    });
  }

  listNotes(filters = {}) {
    this._reloadIfChanged();
    const { folder, tag, query, includeDeleted = false, onlyDeleted = false } = filters || {};
    let items = this._state.notes.filter((n) => {
      if (onlyDeleted) return Boolean(n.deletedAt);
      if (!includeDeleted && n.deletedAt) return false;
      return true;
    });
    if (folder) {
      items = items.filter((n) => n.folder === folder);
    }
    if (tag) {
      items = items.filter((n) => n.tags.includes(String(tag).replace(/^#/, '')));
    }
    if (query && String(query).trim()) {
      const q = String(query).trim().toLowerCase();
      items = items.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          (n.summary || '').toLowerCase().includes(q) ||
          (n.todos || []).some((td) => (td.text || '').toLowerCase().includes(q)) ||
          n.tags.some((tg) => tg.toLowerCase().includes(q)) ||
          n.folder.toLowerCase().includes(q)
      );
    }
    items = structuredClone(items);
    items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    return items;
  }

  createNote(input = {}) {
    return this._mutate((state) => {
      const ts = nowIso();
      const note = {
        id: makeId('note'),
        title: typeof input.title === 'string' && input.title.trim() ? input.title.trim() : '新笔记',
        content: typeof input.content === 'string' ? input.content : '',
        folder: typeof input.folder === 'string' ? input.folder.trim() : '',
        tags: normalizeTags(input.tags),
        todos: normalizeNoteTodos(input.todos),
        summary: typeof input.summary === 'string' ? input.summary.trim() : '',
        color: VALID_NOTE_COLORS.has(input.color) ? input.color : 'default',
        pinned: Boolean(input.pinned),
        linkedTaskIds: Array.isArray(input.linkedTaskIds) ? input.linkedTaskIds.filter((x) => typeof x === 'string') : [],
        createdAt: ts,
        updatedAt: ts,
        deletedAt: null,
      };
      state.notes.unshift(note);
      return structuredClone(note);
    });
  }

  updateNote(id, patch = {}) {
    return this._mutate((state) => {
      const note = state.notes.find((n) => n.id === id);
      if (!note) throw new Error(`未找到笔记: ${id}`);
      if (patch.title !== undefined) note.title = String(patch.title).trim() || '无标题笔记';
      if (patch.content !== undefined) note.content = String(patch.content);
      if (patch.folder !== undefined) note.folder = String(patch.folder).trim();
      if (patch.tags !== undefined) note.tags = normalizeTags(patch.tags);
      if (patch.todos !== undefined) note.todos = normalizeNoteTodos(patch.todos);
      if (patch.summary !== undefined) note.summary = String(patch.summary ?? '').trim();
      if (patch.color !== undefined && VALID_NOTE_COLORS.has(patch.color)) note.color = patch.color;
      if (patch.pinned !== undefined) note.pinned = Boolean(patch.pinned);
      if (patch.linkedTaskIds !== undefined && Array.isArray(patch.linkedTaskIds)) {
        note.linkedTaskIds = patch.linkedTaskIds.filter((x) => typeof x === 'string');
      }
      note.updatedAt = nowIso();
      return structuredClone(note);
    });
  }

  toggleNoteChecklistItem(noteId, lineIndex) {
    return this._mutate((state) => {
      const note = state.notes.find((n) => n.id === noteId);
      if (!note) throw new Error(`未找到笔记: ${noteId}`);
      const lines = note.content.split(/\r?\n/);
      const idx = Number(lineIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= lines.length) {
        throw new Error(`无效的行号: ${lineIndex}`);
      }
      const line = lines[idx];
      const match = line.match(/^(\s*[-*+]\s+)\[([ xX])\](.*)$/);
      if (!match) {
        throw new Error(`第 ${idx + 1} 行不是复选框项`);
      }
      const nextMark = match[2] === ' ' ? 'x' : ' ';
      lines[idx] = `${match[1]}[${nextMark}]${match[3]}`;
      note.content = lines.join('\n');
      note.updatedAt = nowIso();
      return structuredClone(note);
    });
  }

  deleteNote(id, permanent = false) {
    return this._mutate((state) => {
      const idx = state.notes.findIndex((n) => n.id === id);
      if (idx === -1) throw new Error(`未找到笔记: ${id}`);
      if (permanent) {
        const [removed] = state.notes.splice(idx, 1);
        return { deleted: structuredClone(removed), permanent: true };
      }
      const ts = nowIso();
      state.notes[idx].deletedAt = ts;
      state.notes[idx].updatedAt = ts;
      return { deleted: structuredClone(state.notes[idx]), permanent: false };
    });
  }

  restoreNote(id) {
    return this._mutate((state) => {
      const note = state.notes.find((n) => n.id === id);
      if (!note) throw new Error(`未找到笔记: ${id}`);
      note.deletedAt = null;
      note.updatedAt = nowIso();
      return structuredClone(note);
    });
  }

  convertNoteToTask(noteId) {
    return this._mutate((state) => {
      const note = state.notes.find((n) => n.id === noteId);
      if (!note) throw new Error(`未找到笔记: ${noteId}`);
      const ts = nowIso();
      const minOrder = state.tasks.reduce((acc, t) => Math.min(acc, t.order), 0);
      const task = {
        id: makeId('task'),
        title: note.title || '来自笔记的待办',
        description: note.content,
        listId: 'inbox',
        status: 'todo',
        priority: 2,
        urgent: false,
        important: true,
        dueDate: getLocalDateStr(),
        dueTime: null,
        recurrence: 'none',
        tags: [...note.tags],
        subtasks: [],
        flagged: false,
        order: minOrder - 1,
        pomodoroCount: 0,
        linkedNoteIds: [note.id],
        createdAt: ts,
        updatedAt: ts,
        completedAt: null,
        deletedAt: null,
      };
      state.tasks.push(task);
      if (!note.linkedTaskIds.includes(task.id)) {
        note.linkedTaskIds.push(task.id);
      }
      note.updatedAt = ts;
      return { task: structuredClone(task), note: structuredClone(note) };
    });
  }

  createList(input = {}) {
    return this._mutate((state) => {
      const name = String(input.name ?? '').trim();
      if (!name) throw new Error('清单名称不能为空');
      const maxOrder = state.lists.reduce((acc, l) => Math.max(acc, l.order), -1);
      const list = {
        id: makeId('list'),
        name,
        color: typeof input.color === 'string' && input.color ? input.color : '#2F6FED',
        icon: typeof input.icon === 'string' && input.icon ? input.icon : 'list',
        order: maxOrder + 1,
      };
      state.lists.push(list);
      return structuredClone(list);
    });
  }

  updateList(id, patch = {}) {
    return this._mutate((state) => {
      const list = state.lists.find((l) => l.id === id);
      if (!list) throw new Error(`未找到清单: ${id}`);
      if (patch.name !== undefined) {
        const clean = String(patch.name).trim();
        if (!clean) throw new Error('清单名称不能为空');
        list.name = clean;
      }
      if (patch.color !== undefined && patch.color) list.color = String(patch.color);
      if (patch.icon !== undefined && patch.icon) list.icon = String(patch.icon);
      return structuredClone(list);
    });
  }

  deleteList(id) {
    return this._mutate((state) => {
      const idx = state.lists.findIndex((l) => l.id === id);
      if (idx === -1) throw new Error(`未找到清单: ${id}`);
      const [removed] = state.lists.splice(idx, 1);
      let moved = 0;
      const ts = nowIso();
      for (const task of state.tasks) {
        if (task.listId === id) {
          task.listId = 'inbox';
          task.updatedAt = ts;
          moved += 1;
        }
      }
      return { deleted: structuredClone(removed), movedTasksToInbox: moved };
    });
  }

  recordPomodoro({ taskId = null, durationMinutes = 25, mode = 'focus' } = {}) {
    return this._mutate((state) => {
      const ts = nowIso();
      const entry = {
        id: makeId('pomo'),
        taskId: typeof taskId === 'string' && taskId ? taskId : null,
        durationMinutes: Math.max(1, Math.round(Number(durationMinutes) || 25)),
        mode: mode === 'shortBreak' || mode === 'longBreak' ? mode : 'focus',
        completedAt: ts,
      };
      state.pomodoroLog.push(entry);
      if (state.pomodoroLog.length > 500) {
        state.pomodoroLog = state.pomodoroLog.slice(-500);
      }
      let updatedTask = null;
      if (entry.mode === 'focus' && entry.taskId) {
        const task = state.tasks.find((t) => t.id === entry.taskId);
        if (task) {
          task.pomodoroCount = (task.pomodoroCount || 0) + 1;
          task.updatedAt = ts;
          updatedTask = structuredClone(task);
        }
      }
      return { entry, task: updatedTask };
    });
  }

  emptyTrash() {
    return this._mutate((state) => {
      const removedTasks = state.tasks.filter((t) => t.deletedAt).length;
      const removedNotes = state.notes.filter((n) => n.deletedAt).length;
      state.tasks = state.tasks.filter((t) => !t.deletedAt);
      state.notes = state.notes.filter((n) => !n.deletedAt);
      return { removedTasks, removedNotes };
    });
  }

  updateSettings(patch = {}) {
    return this._mutate((state) => {
      const s = state.settings;
      if (patch.theme && VALID_THEMES.has(patch.theme)) s.theme = patch.theme;
      if (patch.defaultView && VALID_VIEWS.has(patch.defaultView)) s.defaultView = patch.defaultView;
      if (patch.pomodoroMinutes !== undefined) {
        s.pomodoroMinutes = Math.min(120, Math.max(1, Number(patch.pomodoroMinutes) || 25));
      }
      if (patch.shortBreakMinutes !== undefined) {
        s.shortBreakMinutes = Math.min(60, Math.max(1, Number(patch.shortBreakMinutes) || 5));
      }
      if (patch.longBreakMinutes !== undefined) {
        s.longBreakMinutes = Math.min(60, Math.max(1, Number(patch.longBreakMinutes) || 15));
      }
      if (patch.lastBackupAt !== undefined) {
        s.lastBackupAt =
          typeof patch.lastBackupAt === 'string' && Number.isFinite(Date.parse(patch.lastBackupAt))
            ? new Date(Date.parse(patch.lastBackupAt)).toISOString()
            : null;
      }
      return structuredClone(s);
    });
  }

  _createSafetyBackup() {
    try {
      const backupsDir = path.join(path.dirname(this.dataFile), 'backups');
      fs.mkdirSync(backupsDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const target = path.join(backupsDir, `pre-import-${stamp}.json`);
      fs.writeFileSync(target, JSON.stringify(this._state, null, 2), 'utf8');
      // Prune older safety backups, keep latest 10
      const files = fs
        .readdirSync(backupsDir)
        .filter((f) => f.startsWith('pre-import-') && f.endsWith('.json'))
        .sort();
      if (files.length > 10) {
        for (const old of files.slice(0, files.length - 10)) {
          try {
            fs.unlinkSync(path.join(backupsDir, old));
          } catch {
            // Ignore cleanup failure
          }
        }
      }
      return target;
    } catch {
      return null;
    }
  }

  exportData({ recordBackup = true } = {}) {
    this._reloadIfChanged();
    const ts = nowIso();
    if (recordBackup) {
      if (!this._state.settings || typeof this._state.settings !== 'object') {
        this._state.settings = {};
      }
      this._state.settings.lastBackupAt = ts;
      this._state.revision = (this._state.revision || 0) + 1;
      this._writeAtomic();
    }
    const data = structuredClone(this._state);
    const checksum = crypto
      .createHash('sha256')
      .update(JSON.stringify(data))
      .digest('hex');
    return {
      format: 'clearnote-migration-bundle',
      app: 'clearnote-todo',
      version: DATA_VERSION,
      exportedAt: ts,
      platform: process.platform,
      checksum,
      summary: {
        lists: data.lists.length,
        tasks: data.tasks.length,
        notes: data.notes.length,
        pomodoroLog: data.pomodoroLog.length,
      },
      data,
    };
  }

  exportAllNotesMarkdown(nowDate = new Date()) {
    this._reloadIfChanged();
    return formatAllNotesToMarkdown(this._state.notes, nowDate);
  }

  exportBackupToFile(customDir = null) {
    const exportPayload = this.exportData();
    const candidates = [];
    if (customDir) {
      candidates.push(path.resolve(customDir));
    } else if (process.env.CLEARNOTE_BACKUP_DIR) {
      candidates.push(path.resolve(process.env.CLEARNOTE_BACKUP_DIR));
    } else if (this.isolated) {
      candidates.push(path.join(path.dirname(this.dataFile), 'backups'));
    } else {
      const downloads = path.join(os.homedir(), 'Downloads');
      if (fs.existsSync(downloads)) candidates.push(downloads);
      candidates.push(path.join(path.dirname(this.dataFile), 'backups'));
    }

    const now = new Date();
    const datePart = getLocalDateStr(now);
    const timePart = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const filename = `clearnote-backup-${datePart}-${timePart}.clearnote.json`;
    const serialized = JSON.stringify(exportPayload, null, 2);

    let lastErr = null;
    for (const dir of candidates) {
      try {
        ensureWritableDir(dir);
        const savedPath = path.join(dir, filename);
        const tmpPath = path.join(dir, `.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`);
        fs.writeFileSync(tmpPath, serialized, 'utf8');
        fs.renameSync(tmpPath, savedPath);
        return {
          savedPath,
          filename,
          bytes: Buffer.byteLength(serialized, 'utf8'),
          summary: exportPayload.summary,
          exportPayload,
        };
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error(`无法写入备份文件: ${lastErr?.message || '无可用目录'}`);
  }

  verifyImportPayload(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('备份文件格式无效：根节点必须是 JSON 对象');
    }
    const isBundle = payload.format === 'clearnote-migration-bundle' || (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data));
    const incomingRaw = isBundle ? payload.data : payload;
    if (!incomingRaw || typeof incomingRaw !== 'object' || Array.isArray(incomingRaw)) {
      throw new Error('备份文件缺少有效的数据对象（data）');
    }
    if (incomingRaw.tasks === undefined && incomingRaw.notes === undefined) {
      throw new Error('备份文件格式不匹配：缺少 notes 或 tasks 数据');
    }
    if (incomingRaw.tasks !== undefined && !Array.isArray(incomingRaw.tasks)) {
      throw new Error('备份文件损坏：tasks 字段必须是数组');
    }
    if (incomingRaw.notes !== undefined && !Array.isArray(incomingRaw.notes)) {
      throw new Error('备份文件损坏：notes 字段必须是数组');
    }
    if (typeof payload.checksum === 'string' && payload.checksum.length > 0 && payload.data) {
      const actual = crypto
        .createHash('sha256')
        .update(JSON.stringify(payload.data))
        .digest('hex');
      if (actual !== payload.checksum) {
        throw new Error('备份文件校验失败，可能已损坏或被篡改');
      }
    }
    return incomingRaw;
  }

  importData(payload, mode = 'merge') {
    const incomingRaw = this.verifyImportPayload(payload);
    const normalizedMode = mode === 'replace' ? 'replace' : 'merge';
    return this._mutate((state) => {
      const safetyBackupPath = this._createSafetyBackup();
      const incoming = normalizeState(incomingRaw);
      let addedLists = 0;
      let addedTasks = 0;
      let addedNotes = 0;
      let addedPomodoros = 0;

      if (normalizedMode === 'merge') {
        const listIdMap = new Map();
        for (const l of incoming.lists) {
          const byId = state.lists.find((x) => x.id === l.id);
          const byName = state.lists.find(
            (x) => String(x.name).trim().toLowerCase() === String(l.name).trim().toLowerCase()
          );
          const existing = byId || byName;
          if (existing) {
            listIdMap.set(l.id, existing.id);
          } else {
            state.lists.push(l);
            listIdMap.set(l.id, l.id);
            addedLists += 1;
          }
        }
        const taskIds = new Set(state.tasks.map((t) => t.id));
        for (const t of incoming.tasks) {
          if (!taskIds.has(t.id)) {
            const remappedList = listIdMap.get(t.listId) || (t.listId === 'inbox' ? 'inbox' : (state.lists.some((x) => x.id === t.listId) ? t.listId : 'inbox'));
            state.tasks.push({ ...t, listId: remappedList });
            taskIds.add(t.id);
            addedTasks += 1;
          }
        }
        const noteIds = new Set(state.notes.map((n) => n.id));
        for (const n of incoming.notes) {
          if (!noteIds.has(n.id)) {
            state.notes.push(n);
            noteIds.add(n.id);
            addedNotes += 1;
          }
        }
        const pomoIds = new Set(state.pomodoroLog.map((p) => p && p.id).filter(Boolean));
        for (const pm of incoming.pomodoroLog) {
          if (pm && pm.id && !pomoIds.has(pm.id)) {
            state.pomodoroLog.push(pm);
            pomoIds.add(pm.id);
            addedPomodoros += 1;
          }
        }
        if (state.pomodoroLog.length > 500) {
          state.pomodoroLog = state.pomodoroLog.slice(-500);
        }
      } else {
        state.lists = incoming.lists;
        state.tasks = incoming.tasks;
        state.notes = incoming.notes;
        state.pomodoroLog = incoming.pomodoroLog;
        state.settings = incoming.settings;
        addedLists = state.lists.length;
        addedTasks = state.tasks.length;
        addedNotes = state.notes.length;
        addedPomodoros = state.pomodoroLog.length;
      }

      return {
        mode: normalizedMode,
        lists: state.lists.length,
        tasks: state.tasks.length,
        notes: state.notes.length,
        pomodoroLog: state.pomodoroLog.length,
        addedLists,
        addedTasks,
        addedNotes,
        addedPomodoros,
        safetyBackupPath,
      };
    });
  }

  importBackupFromFile(filePath, mode = 'merge') {
    const resolved = path.resolve(String(filePath || '').trim());
    if (!resolved || !fs.existsSync(resolved)) {
      throw new Error(`找不到迁移包文件: ${resolved}`);
    }
    const st = fs.statSync(resolved);
    if (!st.isFile()) {
      throw new Error(`路径不是有效文件: ${resolved}`);
    }
    if (st.size > 20 * 1024 * 1024) {
      throw new Error('迁移包文件超过 20 MiB 上限');
    }
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    } catch (err) {
      throw new Error(`迁移包 JSON 解析失败: ${err.message}`);
    }
    return this.importData(parsed, mode);
  }

  exportTodayMarkdown(nowDate = new Date()) {
    this._reloadIfChanged();
    const todayStr = getLocalDateStr(nowDate);
    const active = this._state.tasks.filter((t) => !t.deletedAt);
    const dueToday = active.filter(
      (t) => (t.dueDate && t.dueDate <= todayStr) || (t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr)
    );
    const lines = [`# ClearNote 今日待办（${todayStr}）`, ''];
    const pending = dueToday.filter((t) => t.status !== 'done');
    const done = dueToday.filter((t) => t.status === 'done');

    lines.push(`## 待完成 (${pending.length})`);
    if (pending.length === 0) lines.push('- （暂无待办）');
    for (const t of pending) {
      const prio = t.priority <= 3 ? ` [P${t.priority}]` : '';
      const due = t.dueDate && t.dueDate < todayStr ? ` (逾期 ${t.dueDate})` : '';
      const tags = t.tags.length ? ` ${t.tags.map((g) => `#${g}`).join(' ')}` : '';
      lines.push(`- [ ]${prio} ${t.title}${due}${tags}`);
      for (const s of t.subtasks) {
        lines.push(`  - [${s.done ? 'x' : ' '}] ${s.title}`);
      }
    }
    lines.push('', `## 已完成 (${done.length})`);
    for (const t of done) {
      lines.push(`- [x] ${t.title}`);
    }
    return lines.join('\n');
  }
}

export function formatBoardSummaryText(state, view = 'all') {
  const todayStr = getLocalDateStr();
  const activeTasks = (state.tasks || []).filter((t) => !t.deletedAt);
  const activeNotes = (state.notes || []).filter((n) => !n.deletedAt);
  const openTasks = activeTasks.filter((t) => t.status !== 'done');
  const todayTasks = activeTasks.filter(
    (t) => (t.dueDate && t.dueDate <= todayStr) || (t.status === 'done' && t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr)
  );
  const stats = state.stats || {};
  const lines = [
    `ClearNote 待办看板（视图: ${view} | 今日: ${stats.today ?? todayTasks.filter((t) => t.status !== 'done').length} 待办 / ${stats.todayDone ?? 0} 完成 | 全部未完成: ${openTasks.length} | 笔记: ${activeNotes.length}）`,
  ];
  const sample = (view === 'today' ? todayTasks : openTasks).slice(0, 8);
  if (sample.length > 0) {
    lines.push('');
    for (const t of sample) {
      const mark = t.status === 'done' ? 'x' : (t.status === 'in_progress' ? '~' : ' ');
      const prio = `P${t.priority}`;
      const due = t.dueDate ? ` @${t.dueDate}` : '';
      lines.push(`- [${mark}] [${prio}] ${t.title}${due}`);
    }
  }
  return lines.join('\n');
}
