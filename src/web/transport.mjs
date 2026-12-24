/**
 * Dual-mode transport adapter for ClearNote UI:
 *   1. 'mcp-app':     Google Antigravity / SEP-1865 sandboxed iframe JSON-RPC over postMessage
 *   2. 'standalone':  Local Node HTTP + SSE server (127.0.0.1)
 *   3. 'offline':     Pure client-side store (try/catch localStorage + memory fallback)
 */
import { getLocalDateStr, addDaysToDateStr, computeNextDueDate, parseQuickTask } from '../shared/quick-parse.mjs';
import { formatAllNotesToMarkdown, validateImportBackupPayload } from '../shared/note-export.mjs';

const OFFLINE_STORAGE_KEY = 'clearnote_todo_offline_v1';

function safeStorageGet(key) {
  try {
    return window.localStorage ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeStorageSet(key, val) {
  try {
    if (window.localStorage) window.localStorage.setItem(key, val);
  } catch {
    // Sandboxed iframe or quota exceeded — ignore safely
  }
}

function clientId(prefix) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildOfflineSeed() {
  const today = getLocalDateStr();
  const tomorrow = addDaysToDateStr(today, 1);
  const inThree = addDaysToDateStr(today, 3);
  const ts = new Date().toISOString();
  return {
    version: 1,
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
        description: '花 5 分钟检查昨日遗留，确认今天最重要的 3 件事。',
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
        dueDate: inThree,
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
        content: '# 欢迎使用 ClearNote\n\n一个同时支持 **Google Antigravity 看板插件** 与 **独立桌面应用** 的极简效率工具。\n\n## 快速录入语法\n- `#标签` — 自动添加标签（如 `#工作`）\n- `!p1` / `!p2` / `!p3` / `!p4` — 设置优先级\n- `@今天` / `@明天` / `@下周一` / `@2026-12-31` — 设置截止日期\n- `+清单名` — 归类到清单\n- `~每天` / `~工作日` / `~每周` / `~每月` — 重复任务\n\n## 上手清单（点击可直接勾选）\n- [x] 打开 ClearNote 熟悉四视图\n- [ ] 在顶部试着录入一条带 `!p1 @今天 #测试` 的任务\n- [ ] 点击右上角 **番茄钟** 开启 25 分钟专注\n- [ ] 按 `Ctrl+K` 唤起全局命令面板',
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
        content: `## 会议信息\n- 时间：${today} 14:00\n- 主题：Q1 路线图与核心体验优化\n\n## 行动项\n- [ ] 输出设计稿与核心交互验收清单\n- [ ] 补齐核心逻辑自动化单测\n- [ ] 周五前完成内部试用反馈收集`,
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
      { id: 'pomo_seed_1', taskId: 'task_seed_1', durationMinutes: 25, mode: 'focus', completedAt: ts },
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

function computeClientStats(state) {
  const todayStr = getLocalDateStr();
  const weekEndStr = addDaysToDateStr(todayStr, 7);
  const byList = { inbox: 0 };
  for (const l of state.lists) byList[l.id] = 0;
  const byTag = {};
  let today = 0;
  let overdue = 0;
  let todayDone = 0;
  let upcoming = 0;
  let flagged = 0;
  let all = 0;
  let completed = 0;
  let trash = 0;

  for (const t of state.tasks) {
    if (t.deletedAt) { trash += 1; continue; }
    if (t.status === 'done') {
      completed += 1;
      if ((t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr) || t.dueDate === todayStr) {
        todayDone += 1;
      }
      continue;
    }
    all += 1;
    if (Object.prototype.hasOwnProperty.call(byList, t.listId)) byList[t.listId] += 1;
    else byList.inbox += 1;
    for (const tg of t.tags || []) byTag[tg] = (byTag[tg] || 0) + 1;
    if (t.flagged) flagged += 1;
    if (t.dueDate) {
      if (t.dueDate < todayStr) { overdue += 1; today += 1; }
      else if (t.dueDate === todayStr) today += 1;
      else if (t.dueDate <= weekEndStr) upcoming += 1;
    }
  }
  let notes = 0;
  for (const n of state.notes) {
    if (n.deletedAt) trash += 1;
    else {
      notes += 1;
      for (const tg of n.tags || []) byTag[tg] = (byTag[tg] || 0) + 1;
    }
  }
  const todayPomodoros = (state.pomodoroLog || []).filter(
    (p) => p && p.mode === 'focus' && p.completedAt && getLocalDateStr(new Date(p.completedAt)) === todayStr
  ).length;
  return { inbox: byList.inbox, today, overdue, todayDone, upcoming, flagged, all, completed, notes, trash, todayPomodoros, byList, byTag };
}

function createOfflineEngine() {
  const normalizeClientNoteTodos = (rawTodos) => {
    if (!Array.isArray(rawTodos)) return [];
    const out = [];
    for (const item of rawTodos) {
      if (typeof item === 'string') {
        const text = item.trim();
        if (text) out.push({ id: clientId('ntodo'), text, done: false });
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const text = String(item.text ?? item.title ?? '').trim();
      if (!text) continue;
      out.push({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : clientId('ntodo'),
        text,
        done: Boolean(item.done),
      });
    }
    return out;
  };
  let state;
  try {
    const saved = safeStorageGet(OFFLINE_STORAGE_KEY);
    state = saved ? JSON.parse(saved) : buildOfflineSeed();
  } catch {
    state = buildOfflineSeed();
  }
  const save = () => {
    state.revision = (state.revision || 0) + 1;
    safeStorageSet(OFFLINE_STORAGE_KEY, JSON.stringify(state));
  };
  if (!state.settings || typeof state.settings !== 'object') {
    state.settings = { theme: 'system', defaultView: 'all', pomodoroMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, lastBackupAt: null };
  } else if (state.settings.lastBackupAt === undefined) {
    state.settings.lastBackupAt = null;
  }
  if (Array.isArray(state?.notes)) {
    let migrated = false;
    const nowTs = new Date().toISOString();
    state.notes = state.notes.map((n) => {
      if (typeof n === 'string') {
        migrated = true;
        const firstLine = n.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean);
        return {
          id: clientId('note'),
          title: firstLine ? firstLine.slice(0, 60) : '无标题笔记',
          content: n,
          folder: '',
          tags: [],
          todos: [],
          summary: '',
          color: 'default',
          pinned: false,
          linkedTaskIds: [],
          createdAt: nowTs,
          updatedAt: nowTs,
          deletedAt: null,
        };
      }
      if (!n || typeof n !== 'object') {
        migrated = true;
        return null;
      }
      if (!Array.isArray(n.todos) || typeof n.summary !== 'string' || !Array.isArray(n.tags)) {
        migrated = true;
      }
      return {
        ...n,
        tags: Array.isArray(n.tags) ? n.tags : [],
        todos: normalizeClientNoteTodos(n.todos),
        summary: typeof n.summary === 'string' ? n.summary.trim() : '',
      };
    }).filter(Boolean);
    if (migrated) save();
  }
  const snap = () => ({
    ...JSON.parse(JSON.stringify(state)),
    dataFile: '浏览器本地预览（独立内存/localStorage）',
    stats: computeClientStats(state),
  });
  const callTool = async (name, args = {}) => {
    const ts = new Date().toISOString();
    switch (name) {
      case 'get_workspace_state':
      case 'open_todo_board': {
        if (args.ifRevisionChangedFrom === state.revision) {
          return { structuredContent: { unchanged: true, revision: state.revision } };
        }
        return { structuredContent: { ...snap(), initialView: args.view || state.settings.defaultView, initialLayout: args.layout || null } };
      }
      case 'create_task': {
        const parsed = args.quickParse !== false ? parseQuickTask(args.title, state.lists) : { title: args.title, tags: [] };
        const priority = Number(args.priority ?? parsed.priority) || 4;
        const minOrder = state.tasks.reduce((acc, t) => Math.min(acc, t.order), 0);
        const task = {
          id: clientId('task'),
          title: parsed.title || args.title,
          description: args.description || '',
          listId: args.listId || parsed.listId || 'inbox',
          status: args.status || 'todo',
          priority,
          urgent: typeof args.urgent === 'boolean' ? args.urgent : (priority === 1 || priority === 3),
          important: typeof args.important === 'boolean' ? args.important : priority <= 2,
          dueDate: args.dueDate !== undefined ? args.dueDate : (parsed.dueDate || null),
          dueTime: args.dueTime || null,
          recurrence: args.recurrence || parsed.recurrence || 'none',
          tags: Array.from(new Set([...(parsed.tags || []), ...(args.tags || [])])),
          subtasks: Array.isArray(args.subtasks) ? args.subtasks : [],
          flagged: Boolean(args.flagged),
          order: minOrder - 1,
          pomodoroCount: 0,
          linkedNoteIds: [],
          createdAt: ts,
          updatedAt: ts,
          completedAt: args.status === 'done' ? ts : null,
          deletedAt: null,
        };
        state.tasks.push(task);
        save();
        return { structuredContent: { task, state: snap() } };
      }
      case 'update_task': {
        const task = state.tasks.find((t) => t.id === args.id);
        if (!task) throw new Error('任务不存在');
        const { id: _id, ...patch } = args;
        Object.assign(task, patch, { updatedAt: ts });
        if (patch.status === 'done') task.completedAt = task.completedAt || ts;
        if (patch.status && patch.status !== 'done') task.completedAt = null;
        save();
        return { structuredContent: { task, state: snap() } };
      }
      case 'toggle_task': {
        const task = state.tasks.find((t) => t.id === args.id);
        if (!task) throw new Error('任务不存在');
        let nextTask = null;
        if (task.status === 'done') {
          task.status = 'todo';
          task.completedAt = null;
        } else {
          task.status = 'done';
          task.completedAt = ts;
          if (task.recurrence && task.recurrence !== 'none') {
            nextTask = {
              ...JSON.parse(JSON.stringify(task)),
              id: clientId('task'),
              status: 'todo',
              dueDate: computeNextDueDate(task.dueDate, task.recurrence),
              completedAt: null,
              createdAt: ts,
              updatedAt: ts,
              pomodoroCount: 0,
              subtasks: (task.subtasks || []).map((s) => ({ ...s, id: clientId('sub'), done: false })),
            };
            task.recurrence = 'none';
            state.tasks.push(nextTask);
          }
        }
        task.updatedAt = ts;
        save();
        return { structuredContent: { task, nextTask, state: snap() } };
      }
      case 'delete_task': {
        const idx = state.tasks.findIndex((t) => t.id === args.id);
        if (idx === -1) throw new Error('任务不存在');
        if (args.permanent) state.tasks.splice(idx, 1);
        else { state.tasks[idx].deletedAt = ts; state.tasks[idx].updatedAt = ts; }
        save();
        return { structuredContent: { state: snap() } };
      }
      case 'create_note': {
        const note = {
          id: clientId('note'),
          title: args.title || '新笔记',
          content: args.content || '',
          folder: args.folder || '',
          tags: Array.isArray(args.tags) ? args.tags : [],
          todos: normalizeClientNoteTodos(args.todos),
          summary: typeof args.summary === 'string' ? args.summary.trim() : '',
          color: args.color || 'default',
          pinned: Boolean(args.pinned),
          linkedTaskIds: [],
          createdAt: ts,
          updatedAt: ts,
          deletedAt: null,
        };
        state.notes.unshift(note);
        save();
        return { structuredContent: { note, state: snap() } };
      }
      case 'update_note': {
        const note = state.notes.find((n) => n.id === args.id);
        if (!note) throw new Error('笔记不存在');
        const { id: _nid, ...patch } = args;
        if (patch.todos !== undefined) patch.todos = normalizeClientNoteTodos(patch.todos);
        if (patch.summary !== undefined) patch.summary = String(patch.summary ?? '').trim();
        Object.assign(note, patch, { updatedAt: ts });
        save();
        return { structuredContent: { note, state: snap() } };
      }
      case 'delete_note': {
        const idx = state.notes.findIndex((n) => n.id === args.id);
        if (idx === -1) throw new Error('笔记不存在');
        if (args.permanent) state.notes.splice(idx, 1);
        else { state.notes[idx].deletedAt = ts; state.notes[idx].updatedAt = ts; }
        save();
        return { structuredContent: { state: snap() } };
      }
      case 'manage_list': {
        let result = null;
        if (args.action === 'create') {
          result = { id: clientId('list'), name: args.name, color: args.color || '#2F6FED', icon: 'list', order: state.lists.length };
          state.lists.push(result);
        } else if (args.action === 'update') {
          const l = state.lists.find((x) => x.id === args.id);
          if (l) { if (args.name) l.name = args.name; if (args.color) l.color = args.color; result = l; }
        } else if (args.action === 'delete') {
          const removed = state.lists.find((x) => x.id === args.id) || null;
          state.lists = state.lists.filter((x) => x.id !== args.id);
          state.tasks.forEach((t) => { if (t.listId === args.id) t.listId = 'inbox'; });
          result = { deleted: removed };
        }
        save();
        return { structuredContent: { result, state: snap() } };
      }
      case 'record_pomodoro': {
        const entry = { id: clientId('pomo'), taskId: args.taskId || null, durationMinutes: args.durationMinutes || 25, mode: args.mode || 'focus', completedAt: ts };
        state.pomodoroLog.push(entry);
        if (entry.mode === 'focus' && entry.taskId) {
          const t = state.tasks.find((x) => x.id === entry.taskId);
          if (t) t.pomodoroCount = (t.pomodoroCount || 0) + 1;
        }
        save();
        return { structuredContent: { entry, state: snap() } };
      }
      case 'sync_state': {
        const p = args.payload || {};
        if (args.action === 'reorder_tasks') {
          (p.orderedIds || []).forEach((id, i) => {
            const t = state.tasks.find((x) => x.id === id);
            if (t) {
              t.order = i;
              if (p.statusOverride) {
                t.status = p.statusOverride;
                t.completedAt = p.statusOverride === 'done' ? ts : null;
              }
            }
          });
          save();
        } else if (args.action === 'restore_task') {
          const t = state.tasks.find((x) => x.id === p.id);
          if (t) { t.deletedAt = null; save(); }
        } else if (args.action === 'restore_note') {
          const n = state.notes.find((x) => x.id === p.id);
          if (n) { n.deletedAt = null; save(); }
        } else if (args.action === 'empty_trash') {
          state.tasks = state.tasks.filter((t) => !t.deletedAt);
          state.notes = state.notes.filter((n) => !n.deletedAt);
          save();
        } else if (args.action === 'toggle_note_checklist') {
          const n = state.notes.find((x) => x.id === p.noteId);
          if (n) {
            const lines = n.content.split(/\r?\n/);
            const m = lines[p.lineIndex]?.match(/^(\s*[-*+]\s+)\[([ xX])\](.*)$/);
            if (m) {
              lines[p.lineIndex] = `${m[1]}[${m[2] === ' ' ? 'x' : ' '}]${m[3]}`;
              n.content = lines.join('\n');
              n.updatedAt = ts;
              save();
            }
          }
        } else if (args.action === 'convert_note_to_task') {
          const n = state.notes.find((x) => x.id === p.noteId);
          if (n) {
            const task = {
              id: clientId('task'),
              title: n.title,
              description: n.content,
              listId: 'inbox',
              status: 'todo',
              priority: 2,
              urgent: false,
              important: true,
              dueDate: getLocalDateStr(),
              dueTime: null,
              recurrence: 'none',
              tags: [...(n.tags || [])],
              subtasks: [],
              flagged: false,
              order: -100,
              pomodoroCount: 0,
              linkedNoteIds: [n.id],
              createdAt: ts,
              updatedAt: ts,
              completedAt: null,
              deletedAt: null,
            };
            state.tasks.push(task);
            save();
            return { structuredContent: { result: { task, note: n }, state: snap() } };
          }
        } else if (args.action === 'update_settings') {
          Object.assign(state.settings, p);
          save();
        } else if (args.action === 'export_data') {
          state.settings.lastBackupAt = ts;
          save();
          const summary = {
            lists: state.lists.length,
            tasks: state.tasks.length,
            notes: state.notes.length,
            pomodoroLog: (state.pomodoroLog || []).length,
          };
          return {
            structuredContent: {
              exportPayload: {
                format: 'clearnote-migration-bundle',
                app: 'clearnote-todo',
                version: 1,
                exportedAt: ts,
                platform: 'browser',
                summary,
                data: JSON.parse(JSON.stringify(state)),
              },
              state: snap(),
            },
          };
        } else if (args.action === 'export_notes_markdown') {
          const markdown = formatAllNotesToMarkdown(state.notes);
          const noteCount = state.notes.filter((n) => !n.deletedAt).length;
          return {
            structuredContent: {
              markdown,
              filename: `clearnote-notes-${getLocalDateStr()}.md`,
              noteCount,
            },
          };
        } else if (args.action === 'export_today_markdown') {
          const todayStr = getLocalDateStr();
          const due = state.tasks.filter((t) => !t.deletedAt && t.dueDate === todayStr);
          const md = [`# ClearNote 今日待办（${todayStr}）`, '', ...due.map((t) => `- [${t.status === 'done' ? 'x' : ' '}] ${t.title}`)].join('\n');
          return { structuredContent: { markdown: md } };
        } else if (args.action === 'import_data') {
          const rawPayload = p.data || p;
          const validated = validateImportBackupPayload(rawPayload, state);
          const incoming = validated.dataObj;
          const mode = p.mode === 'replace' ? 'replace' : 'merge';
          const normalizeIncomingNote = (n) => {
            if (typeof n === 'string') {
              const firstLine = n.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, '').trim()).find(Boolean);
              return {
                id: clientId('note'),
                title: firstLine ? firstLine.slice(0, 60) : '无标题笔记',
                content: n,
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
            if (!n || typeof n !== 'object') return null;
            return {
              id: typeof n.id === 'string' && n.id.trim() ? n.id : clientId('note'),
              title: typeof n.title === 'string' && n.title.trim() ? n.title.trim() : '无标题笔记',
              content: typeof n.content === 'string' ? n.content : '',
              folder: typeof n.folder === 'string' ? n.folder.trim() : '',
              tags: Array.isArray(n.tags) ? n.tags : [],
              todos: normalizeClientNoteTodos(n.todos),
              summary: typeof n.summary === 'string' ? n.summary.trim() : '',
              color: typeof n.color === 'string' ? n.color : 'default',
              pinned: Boolean(n.pinned),
              linkedTaskIds: Array.isArray(n.linkedTaskIds) ? n.linkedTaskIds : [],
              createdAt: typeof n.createdAt === 'string' ? n.createdAt : ts,
              updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt : ts,
              deletedAt: typeof n.deletedAt === 'string' ? n.deletedAt : null,
            };
          };
          let addedLists = 0;
          let addedTasks = 0;
          let addedNotes = 0;
          let addedPomodoros = 0;
          const incLists = Array.isArray(incoming.lists) ? incoming.lists : [];
          const incTasks = Array.isArray(incoming.tasks) ? incoming.tasks : [];
          const incNotes = (Array.isArray(incoming.notes) ? incoming.notes : []).map(normalizeIncomingNote).filter(Boolean);
          const incPomos = Array.isArray(incoming.pomodoroLog) ? incoming.pomodoroLog : [];

          if (mode === 'merge') {
            const listIdMap = new Map();
            for (const l of incLists) {
              const byId = state.lists.find((x) => x.id === l.id);
              const byName = state.lists.find((x) => String(x.name).trim().toLowerCase() === String(l.name).trim().toLowerCase());
              const existing = byId || byName;
              if (existing) listIdMap.set(l.id, existing.id);
              else { state.lists.push(l); listIdMap.set(l.id, l.id); addedLists += 1; }
            }
            const taskIds = new Set(state.tasks.map((t) => t.id));
            for (const t of incTasks) {
              if (!taskIds.has(t.id)) {
                state.tasks.push({ ...t, listId: listIdMap.get(t.listId) || t.listId || 'inbox' });
                taskIds.add(t.id);
                addedTasks += 1;
              }
            }
            const noteIds = new Set(state.notes.map((n) => n.id));
            for (const n of incNotes) {
              if (!noteIds.has(n.id)) { state.notes.push(n); noteIds.add(n.id); addedNotes += 1; }
            }
            const pomoIds = new Set((state.pomodoroLog || []).map((x) => x.id));
            for (const pm of incPomos) {
              if (pm && pm.id && !pomoIds.has(pm.id)) { state.pomodoroLog.push(pm); pomoIds.add(pm.id); addedPomodoros += 1; }
            }
          } else {
            state.lists = incLists.length > 0 ? JSON.parse(JSON.stringify(incLists)) : state.lists;
            state.tasks = JSON.parse(JSON.stringify(incTasks));
            state.notes = JSON.parse(JSON.stringify(incNotes));
            state.pomodoroLog = JSON.parse(JSON.stringify(incPomos));
            if (incoming.settings && typeof incoming.settings === 'object') {
              state.settings = { ...state.settings, ...incoming.settings };
            }
            addedLists = state.lists.length;
            addedTasks = state.tasks.length;
            addedNotes = state.notes.length;
            addedPomodoros = state.pomodoroLog.length;
          }
          save();
          return {
            structuredContent: {
              result: {
                mode,
                lists: (state.lists || []).length,
                tasks: (state.tasks || []).length,
                notes: (state.notes || []).length,
                pomodoroLog: (state.pomodoroLog || []).length,
                addedLists,
                addedTasks,
                addedNotes,
                addedPomodoros,
                safetyBackupPath: null,
              },
              state: snap(),
            },
          };
        }
        return { structuredContent: { state: snap() } };
      }
      case 'export_backup': {
        state.settings.lastBackupAt = ts;
        save();
        const summary = {
          lists: state.lists.length,
          tasks: state.tasks.length,
          notes: state.notes.length,
          pomodoroLog: (state.pomodoroLog || []).length,
        };
        const exportPayload = {
          format: 'clearnote-migration-bundle',
          app: 'clearnote-todo',
          version: 1,
          exportedAt: ts,
          platform: 'browser',
          summary,
          data: JSON.parse(JSON.stringify(state)),
        };
        const filename = `clearnote-backup-${getLocalDateStr()}.clearnote.json`;
        const bytes = new Blob([JSON.stringify(exportPayload, null, 2)]).size;
        return { structuredContent: { savedPath: null, filename, bytes, summary, exportPayload, state: snap() } };
      }
      case 'import_backup': {
        throw new Error('离线预览模式不支持从本机路径直接读取，请使用“选择迁移包文件”或“粘贴 JSON 导入”。');
      }
      default:
        return { structuredContent: { state: snap() } };
    }
  };
  return { callTool };
}

/**
 * Concurrency-limited promise queue (caps tools/call at 2 to stay safely under AGY's 4-call limit).
 */
function createLimiter(maxConcurrent = 2) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= maxConcurrent || queue.length === 0) return;
    active += 1;
    const { fn, resolve, reject } = queue.shift();
    Promise.resolve()
      .then(fn)
      .then(resolve, reject)
      .finally(() => {
        active -= 1;
        next();
      });
  };
  return (fn) =>
    new Promise((resolve, reject) => {
      queue.push({ fn, resolve, reject });
      next();
    });
}

const HOST_COLOR_VAR_MAP = {
  '--color-background-primary': '--agy-bg-primary',
  '--color-background-secondary': '--agy-bg-secondary',
  '--color-text-primary': '--agy-text-primary',
  '--color-text-secondary': '--agy-text-secondary',
  '--color-border-primary': '--agy-border-primary',
};

function applyHostContextStyles(hostContext) {
  if (!hostContext) return;
  const root = document.documentElement;
  if (hostContext.theme === 'dark' || hostContext.theme === 'light') {
    root.dataset.hostTheme = hostContext.theme;
  }
  const vars = hostContext.styles && hostContext.styles.variables;
  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      if (typeof v !== 'string') continue;
      if (HOST_COLOR_VAR_MAP[k]) {
        root.style.setProperty(HOST_COLOR_VAR_MAP[k], v);
      } else if (k === '--font-sans' || k === '--font-mono') {
        root.style.setProperty(k, v);
      }
    }
  }
}

export async function createTransport(callbacks = {}) {
  const { onStatePush, onHostThemeChange, onToolInput } = callbacks;
  const inIframe = window.parent && window.parent !== window;

  // 1. Try standalone HTTP server first when not inside an iframe and on http(s)
  if (!inIframe && (location.protocol === 'http:' || location.protocol === 'https:')) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 900);
      const res = await fetch('/api/health', { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const health = await res.json();
        if (health && health.ok) {
          let es = null;
          try {
            es = new EventSource('/api/events');
            es.addEventListener('state_updated', async () => {
              try {
                const stRes = await fetch('/api/state', { cache: 'no-store' });
                if (stRes.ok && onStatePush) onStatePush(await stRes.json());
              } catch {
                // Ignore transient error
              }
            });
          } catch {
            // EventSource optional
          }
          const callTool = async (tool, args = {}) => {
            const rpcRes = await fetch('/api/rpc', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ tool, arguments: args }),
            });
            if (!rpcRes.ok) throw new Error(`HTTP ${rpcRes.status}`);
            const data = await rpcRes.json();
            if (data.isError) throw new Error(data.content?.[0]?.text || '调用失败');
            return data;
          };
          return {
            mode: 'standalone',
            modeLabel: '独立应用',
            dataFile: health.dataFile || '',
            canMessageAgent: false,
            callTool,
            sendToAgent: null,
            openLink: null,
            destroy: () => { if (es) es.close(); },
          };
        }
      }
    } catch {
      // Fall through to offline preview
    }
  }

  // 2. Try MCP Apps postMessage handshake when embedded in an iframe
  if (inIframe) {
    let nextId = 1;
    const pending = new Map();
    const limit = createLimiter(2);
    let hostCaps = {};

    const onMessage = (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object' || data.jsonrpc !== '2.0') return;
      if (data.id !== undefined && pending.has(data.id)) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message || JSON.stringify(data.error)));
        else resolve(data.result);
        return;
      }
      if (data.method === 'ui/notifications/host-context-changed') {
        applyHostContextStyles(data.params);
        if (onHostThemeChange) onHostThemeChange(data.params?.theme);
      } else if (data.method === 'ui/notifications/tool-input') {
        if (onToolInput) onToolInput(data.params?.arguments || {});
      } else if (data.method === 'ui/notifications/tool-result') {
        const sc = data.params?.structuredContent;
        if (sc && onStatePush) onStatePush(sc);
      }
    };
    window.addEventListener('message', onMessage);

    const sendRequest = (method, params, timeoutMs = 1500) => {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`Timeout waiting for ${method}`));
        }, timeoutMs);
        pending.set(id, {
          resolve: (res) => { clearTimeout(timer); resolve(res); },
          reject: (err) => { clearTimeout(timer); reject(err); },
        });
        window.parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
      });
    };

    try {
      const initResult = await sendRequest('ui/initialize', {
        protocolVersion: '2026-01-26',
        appInfo: { name: 'ClearNote', version: '1.0.0' },
        appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
      }, 900);

      hostCaps = initResult?.hostCapabilities || {};
      applyHostContextStyles(initResult?.hostContext);
      if (onHostThemeChange) onHostThemeChange(initResult?.hostContext?.theme);

      window.parent.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/initialized', params: {} }, '*');

      // Set up ResizeObserver for inline cards
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => {
          const rect = document.documentElement.getBoundingClientRect();
          window.parent.postMessage({
            jsonrpc: '2.0',
            method: 'ui/notifications/size-changed',
            params: { width: Math.ceil(rect.width), height: Math.ceil(document.body.scrollHeight || rect.height) },
          }, '*');
        });
        ro.observe(document.body);
      }

      const callTool = (name, args = {}) =>
        limit(async () => {
          const res = await sendRequest('tools/call', { name, arguments: args }, 8000);
          if (res?.isError) throw new Error(res.content?.[0]?.text || 'MCP 工具调用失败');
          return res;
        });

      const sendToAgent = async (text) => {
        await sendRequest('ui/message', {
          role: 'user',
          content: { type: 'text', text },
        }, 4000);
      };

      const canMessageAgent = Boolean(hostCaps && hostCaps.message);
      const openLink = hostCaps && hostCaps.openLinks
        ? async (url) => {
            await sendRequest('ui/open-link', { url }, 4000);
          }
        : null;

      return {
        mode: 'mcp-app',
        modeLabel: 'AGY 看板',
        dataFile: '',
        canMessageAgent,
        callTool,
        sendToAgent,
        openLink,
        destroy: () => window.removeEventListener('message', onMessage),
      };
    } catch {
      // Not an MCP Apps host (e.g., standalone artifact iframe) — clean up and fall back to offline
      window.removeEventListener('message', onMessage);
    }
  }

  // 3. Offline preview mode (direct file:// or non-MCP artifact embed)
  const offline = createOfflineEngine();
  return {
    mode: 'offline',
    modeLabel: '本地预览',
    dataFile: '浏览器本地存储',
    canMessageAgent: false,
    callTool: offline.callTool,
    sendToAgent: null,
    openLink: null,
    destroy: () => {},
  };
}
