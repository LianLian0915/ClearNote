import { formatBoardSummaryText } from '../shared/store.mjs';
import { getLocalDateStr } from '../shared/quick-parse.mjs';

export const BOARD_UI_URI = 'ui://clearnote-todo/board.html';
export const QUICK_CARD_UI_URI = 'ui://clearnote-todo/quick-card.html';
export const UI_MIME_TYPE = 'text/html;profile=mcp-app';

function textResult(text, structuredContent, isError = false) {
  return {
    content: [{ type: 'text', text }],
    ...(structuredContent !== undefined ? { structuredContent } : {}),
    ...(isError ? { isError: true } : {}),
  };
}

export const TOOL_DEFINITIONS = [
  {
    name: 'open_todo_board',
    description: '打开 ClearNote 待办与记事本完整交互看板（支持清单 / 看板 / 四象限 / Markdown 记事本 / 番茄钟）。在 Antigravity App 中会打开右侧辅助面板或全屏页面。',
    inputSchema: {
      type: 'object',
      properties: {
        view: {
          type: 'string',
          enum: ['inbox', 'today', 'upcoming', 'flagged', 'all', 'notes', 'completed', 'trash'],
          description: '可选初始智能视图，默认 all',
        },
        layout: {
          type: 'string',
          enum: ['list', 'kanban', 'matrix', 'notes'],
          description: '可选初始布局模式',
        },
        listId: { type: 'string', description: '可选自定义清单 ID' },
        query: { type: 'string', description: '可选搜索关键词' },
      },
      additionalProperties: false,
    },
    _meta: {
      ui: {
        resourceUri: BOARD_UI_URI,
        visibility: ['model', 'app'],
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'ClearNote' },
          { type: 'global', title: 'ClearNote' },
        ],
      },
    },
  },
  {
    name: 'today_brief',
    description: '在对话内以精简交互卡片显示今日待办进度、重点任务（可直接勾选）及置顶笔记预览。',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    _meta: {
      ui: {
        resourceUri: QUICK_CARD_UI_URI,
        visibility: ['model', 'app'],
      },
    },
  },
  {
    name: 'get_workspace_state',
    description: '读取 ClearNote 完整工作区状态（清单、任务、笔记、番茄钟记录、统计及 revision）。',
    inputSchema: {
      type: 'object',
      properties: {
        ifRevisionChangedFrom: {
          type: 'number',
          description: '可选：传入当前 revision；未变化时返回 unchanged: true 以减少开销',
        },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'list_tasks',
    description: '按视图、清单、状态、优先级、标签或关键词筛选任务列表。',
    inputSchema: {
      type: 'object',
      properties: {
        view: {
          type: 'string',
          enum: ['inbox', 'today', 'upcoming', 'flagged', 'all', 'completed', 'trash'],
        },
        listId: { type: 'string' },
        status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
        priority: { type: 'integer', minimum: 1, maximum: 4 },
        tag: { type: 'string' },
        query: { type: 'string' },
        includeCompleted: { type: 'boolean' },
        sort: { type: 'string', enum: ['order', 'priority', 'dueDate', 'createdAt'] },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'create_task',
    description: '创建一条待办任务。标题支持自然语言快捷语法：#标签、!p1~!p4、@今天/@明天/@YYYY-MM-DD、+清单名、~每天/~工作日/~每周/~每月。',
    inputSchema: {
      type: 'object',
      required: ['title'],
      properties: {
        title: { type: 'string', description: '任务标题（支持快捷语法）' },
        description: { type: 'string', description: 'Markdown 备注描述' },
        listId: { type: 'string', description: '清单 ID（inbox 或自定义清单 ID）' },
        status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
        priority: { type: 'integer', minimum: 1, maximum: 4 },
        urgent: { type: 'boolean' },
        important: { type: 'boolean' },
        dueDate: { type: ['string', 'null'], description: 'YYYY-MM-DD 或 null' },
        dueTime: { type: ['string', 'null'], description: 'HH:mm 或 null' },
        recurrence: { type: 'string', enum: ['none', 'daily', 'weekdays', 'weekly', 'monthly'] },
        tags: { type: 'array', items: { type: 'string' } },
        subtasks: {
          type: 'array',
          items: {
            type: 'object',
            required: ['title'],
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              done: { type: 'boolean' },
            },
          },
        },
        flagged: { type: 'boolean' },
        quickParse: { type: 'boolean', description: '是否启用快捷语法解析，默认 true' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'update_task',
    description: '更新指定任务的字段（标题、描述、状态、优先级、四象限、截止时间、子任务、标签、星标等）。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        listId: { type: 'string' },
        status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
        priority: { type: 'integer', minimum: 1, maximum: 4 },
        urgent: { type: 'boolean' },
        important: { type: 'boolean' },
        dueDate: { type: ['string', 'null'] },
        dueTime: { type: ['string', 'null'] },
        recurrence: { type: 'string', enum: ['none', 'daily', 'weekdays', 'weekly', 'monthly'] },
        tags: { type: 'array', items: { type: 'string' } },
        subtasks: {
          type: 'array',
          items: {
            type: 'object',
            required: ['title'],
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              done: { type: 'boolean' },
            },
          },
        },
        flagged: { type: 'boolean' },
        order: { type: 'number' },
        linkedNoteIds: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'toggle_task',
    description: '切换任务的完成/未完成状态。若是重复任务，完成时会自动生成下一周期任务。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'delete_task',
    description: '删除任务（默认移入回收站；permanent=true 为彻底删除）。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        permanent: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'list_notes',
    description: '查询 Markdown 记事本列表（支持文件夹、标签、关键词筛选）。',
    inputSchema: {
      type: 'object',
      properties: {
        folder: { type: 'string' },
        tag: { type: 'string' },
        query: { type: 'string' },
        onlyDeleted: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'create_note',
    description: '新建一条 Markdown 笔记。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        folder: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' },
        todos: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              text: { type: 'string' },
              done: { type: 'boolean' },
            },
            required: ['text'],
            additionalProperties: false,
          },
        },
        color: { type: 'string', enum: ['default', 'sand', 'sage', 'sky', 'rose'] },
        pinned: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'update_note',
    description: '更新指定 Markdown 笔记的内容、标题、摘要、笔记待办、置顶状态、颜色或标签。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        title: { type: 'string' },
        content: { type: 'string' },
        folder: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' },
        todos: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              text: { type: 'string' },
              done: { type: 'boolean' },
            },
            required: ['text'],
            additionalProperties: false,
          },
        },
        color: { type: 'string', enum: ['default', 'sand', 'sage', 'sky', 'rose'] },
        pinned: { type: 'boolean' },
        linkedTaskIds: { type: 'array', items: { type: 'string' } },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'delete_note',
    description: '删除笔记（默认移入回收站；permanent=true 为彻底删除）。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        permanent: { type: 'boolean' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'manage_list',
    description: '创建、重命名/改色或删除自定义任务清单（删除清单时任务自动迁回收集箱）。',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['create', 'update', 'delete'] },
        id: { type: 'string' },
        name: { type: 'string' },
        color: { type: 'string' },
        icon: { type: 'string' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'record_pomodoro',
    description: '记录一次番茄钟专注或休息完成记录，并自动为关联任务累加专注次数。',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: ['string', 'null'] },
        durationMinutes: { type: 'integer', minimum: 1, maximum: 180 },
        mode: { type: 'string', enum: ['focus', 'shortBreak', 'longBreak'] },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'sync_state',
    description: 'UI 专用辅助工具：执行排序、恢复、清空回收站、切换笔记复选框、笔记转任务、设置更新、导入/导出。',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: {
          type: 'string',
          enum: [
            'reorder_tasks',
            'restore_task',
            'restore_note',
            'empty_trash',
            'toggle_note_checklist',
            'convert_note_to_task',
            'update_settings',
            'export_data',
            'export_backup_file',
            'export_notes_markdown',
            'export_today_markdown',
            'import_data',
            'import_backup_file',
          ],
        },
        payload: { type: 'object' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'export_backup',
    description: '将 ClearNote 全部数据（清单、任务、子任务、笔记、番茄钟记录、设置）导出为带 SHA-256 校验的跨电脑迁移包（.clearnote.json），直接写入本机 Downloads 或备份目录。',
    inputSchema: {
      type: 'object',
      properties: {
        outputDir: { type: 'string', description: '可选：指定导出目标目录' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
  {
    name: 'import_backup',
    description: '从本机迁移包文件（.clearnote.json）导入数据，支持 merge（合并保留本机已有数据）和 replace（覆盖全部，自动先留安全备份）。',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: '迁移包 JSON 文件的本地绝对路径' },
        mode: { type: 'string', enum: ['merge', 'replace'], description: '导入模式，默认 merge' },
      },
      additionalProperties: false,
    },
    _meta: { ui: { visibility: ['model', 'app'] } },
  },
];

const RESOURCE_DEFINITIONS = [
  {
    uri: BOARD_UI_URI,
    name: 'ClearNote Board UI',
    description: 'Full interactive TODOList, Kanban, Eisenhower Matrix, Markdown Notepad & Pomodoro UI',
    mimeType: UI_MIME_TYPE,
  },
  {
    uri: QUICK_CARD_UI_URI,
    name: 'ClearNote Today Brief Card',
    description: 'Compact inline daily progress & checklist card for chat conversations',
    mimeType: UI_MIME_TYPE,
  },
];

function buildBriefPayload(store) {
  const state = store.getState();
  const todayStr = getLocalDateStr();
  const activeTasks = state.tasks.filter((t) => !t.deletedAt);
  const dueOrToday = activeTasks.filter(
    (t) =>
      (t.dueDate && t.dueDate <= todayStr) ||
      (t.status === 'done' && t.completedAt && getLocalDateStr(new Date(t.completedAt)) === todayStr)
  );
  dueOrToday.sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1;
    return a.priority - b.priority || a.order - b.order;
  });
  const pinnedNote = state.notes.find((n) => !n.deletedAt && n.pinned) || state.notes.find((n) => !n.deletedAt) || null;
  return {
    todayStr,
    stats: state.stats,
    revision: state.revision,
    tasks: dueOrToday.slice(0, 6),
    pinnedNote: pinnedNote
      ? {
          id: pinnedNote.id,
          title: pinnedNote.title,
          excerpt: pinnedNote.content.replace(/[#*`>-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120),
          color: pinnedNote.color,
        }
      : null,
  };
}

export function createToolExecutor(store) {
  return async function executeTool(name, args = {}) {
    try {
      switch (name) {
        case 'open_todo_board': {
          const state = store.getState();
          const view = args?.view || state.settings?.defaultView || 'all';
          const summary = formatBoardSummaryText(state, view);
          return textResult(summary, {
            ...state,
            initialView: view,
            initialLayout: args?.layout || null,
            initialListId: args?.listId || null,
            initialQuery: args?.query || '',
          });
        }
        case 'today_brief': {
          const brief = buildBriefPayload(store);
          const total = brief.stats.today + brief.stats.todayDone;
          const lines = [
            `今日待办简报（${brief.todayStr}）：待完成 ${brief.stats.today} 项（逾期 ${brief.stats.overdue}），已完成 ${brief.stats.todayDone} 项 / 共 ${total} 项`,
          ];
          for (const t of brief.tasks) {
            lines.push(`- [${t.status === 'done' ? 'x' : ' '}] [P${t.priority}] ${t.title}`);
          }
          if (brief.pinnedNote) {
            lines.push(`置顶笔记：${brief.pinnedNote.title}`);
          }
          return textResult(lines.join('\n'), brief);
        }
        case 'get_workspace_state': {
          const currentRev = store.getRevision();
          if (
            args &&
            typeof args.ifRevisionChangedFrom === 'number' &&
            args.ifRevisionChangedFrom === currentRev
          ) {
            return textResult(`工作区无变更 (revision=${currentRev})`, {
              unchanged: true,
              revision: currentRev,
            });
          }
          const state = store.getState();
          return textResult(formatBoardSummaryText(state, state.settings?.defaultView || 'all'), state);
        }
        case 'list_tasks': {
          const tasks = store.listTasks(args || {});
          const lines = [`共找到 ${tasks.length} 条任务：`];
          for (const t of tasks.slice(0, 30)) {
            const mark = t.status === 'done' ? 'x' : (t.status === 'in_progress' ? '~' : ' ');
            lines.push(`- [${mark}] (${t.id}) [P${t.priority}] ${t.title}${t.dueDate ? ` @${t.dueDate}` : ''}`);
          }
          return textResult(lines.join('\n'), { tasks, total: tasks.length, revision: store.getRevision() });
        }
        case 'create_task': {
          const task = store.createTask(args || {});
          const state = store.getState();
          return textResult(`已创建任务：${task.title} (${task.id}, P${task.priority}${task.dueDate ? `, 截止 ${task.dueDate}` : ''})`, {
            task,
            state,
          });
        }
        case 'update_task': {
          const { id, ...patch } = args || {};
          const task = store.updateTask(id, patch);
          const state = store.getState();
          return textResult(`已更新任务：${task.title} (${task.id})`, { task, state });
        }
        case 'toggle_task': {
          const res = store.toggleTask(args?.id);
          const state = store.getState();
          let msg = `${res.task.status === 'done' ? '已完成任务' : '已重新打开任务'}：${res.task.title}`;
          if (res.nextTask) {
            msg += `（已自动生成下次重复任务，截止 ${res.nextTask.dueDate || '未设'}）`;
          }
          return textResult(msg, { ...res, state });
        }
        case 'delete_task': {
          const res = store.deleteTask(args?.id, Boolean(args?.permanent));
          const state = store.getState();
          return textResult(
            res.permanent ? `已永久删除任务：${res.deleted.title}` : `已将任务移入回收站：${res.deleted.title}`,
            { ...res, state }
          );
        }
        case 'list_notes': {
          const notes = store.listNotes(args || {});
          const lines = [`共找到 ${notes.length} 条笔记：`];
          for (const n of notes.slice(0, 30)) {
            lines.push(`- (${n.id}) ${n.pinned ? '[置顶] ' : ''}${n.title}`);
          }
          return textResult(lines.join('\n'), { notes, total: notes.length, revision: store.getRevision() });
        }
        case 'create_note': {
          const note = store.createNote(args || {});
          const state = store.getState();
          return textResult(`已创建笔记：${note.title} (${note.id})`, { note, state });
        }
        case 'update_note': {
          const { id, ...patch } = args || {};
          const note = store.updateNote(id, patch);
          const state = store.getState();
          return textResult(`已保存笔记：${note.title} (${note.id})`, { note, state });
        }
        case 'delete_note': {
          const res = store.deleteNote(args?.id, Boolean(args?.permanent));
          const state = store.getState();
          return textResult(
            res.permanent ? `已永久删除笔记：${res.deleted.title}` : `已将笔记移入回收站：${res.deleted.title}`,
            { ...res, state }
          );
        }
        case 'manage_list': {
          const action = args?.action;
          let result;
          let msg = '';
          if (action === 'create') {
            result = store.createList(args);
            msg = `已创建清单：${result.name}`;
          } else if (action === 'update') {
            result = store.updateList(args?.id, args);
            msg = `已更新清单：${result.name}`;
          } else if (action === 'delete') {
            result = store.deleteList(args?.id);
            msg = `已删除清单：${result.deleted.name}（${result.movedTasksToInbox} 项任务已移回收集箱）`;
          } else {
            throw new Error(`未知 manage_list 操作: ${action}`);
          }
          const state = store.getState();
          return textResult(msg, { result, state });
        }
        case 'record_pomodoro': {
          const res = store.recordPomodoro(args || {});
          const state = store.getState();
          return textResult(
            `已记录 ${res.entry.durationMinutes} 分钟${res.entry.mode === 'focus' ? '专注番茄' : '休息'}`,
            { ...res, state }
          );
        }
        case 'sync_state': {
          const action = args?.action;
          const payload = args?.payload || {};
          let result;
          let msg = '操作已完成';
          switch (action) {
            case 'reorder_tasks':
              result = store.reorderTasks(payload.orderedIds, payload.statusOverride || null);
              msg = `已更新 ${result.count} 条任务排序`;
              break;
            case 'restore_task':
              result = store.restoreTask(payload.id);
              msg = `已恢复任务：${result.title}`;
              break;
            case 'restore_note':
              result = store.restoreNote(payload.id);
              msg = `已恢复笔记：${result.title}`;
              break;
            case 'empty_trash':
              result = store.emptyTrash();
              msg = `已清空回收站（移除 ${result.removedTasks} 条任务、${result.removedNotes} 条笔记）`;
              break;
            case 'toggle_note_checklist':
              result = store.toggleNoteChecklistItem(payload.noteId, payload.lineIndex);
              msg = `已更新笔记复选框：${result.title}`;
              break;
            case 'convert_note_to_task':
              result = store.convertNoteToTask(payload.noteId);
              msg = `已将笔记转为待办任务：${result.task.title}`;
              break;
            case 'update_settings':
              result = store.updateSettings(payload);
              msg = '已保存设置';
              break;
            case 'export_data':
              result = store.exportData({ recordBackup: true });
              msg = '已导出完整迁移包';
              return textResult(msg, { exportPayload: result, state: store.getState() });
            case 'export_backup_file':
              result = store.exportBackupToFile(payload.outputDir || null);
              msg = `已导出完整迁移包到：${result.savedPath}`;
              return textResult(msg, { ...result, state: store.getState() });
            case 'export_notes_markdown': {
              const markdown = store.exportAllNotesMarkdown();
              const noteCount = store.getState().notes.filter((n) => !n.deletedAt).length;
              const filename = `clearnote-notes-${getLocalDateStr()}.md`;
              return textResult(`已生成 ${noteCount} 篇笔记的 Markdown 导出文件`, {
                markdown,
                filename,
                noteCount,
              });
            }
            case 'export_today_markdown':
              result = store.exportTodayMarkdown();
              msg = '已生成今日待办 Markdown';
              return textResult(result, { markdown: result });
            case 'import_data':
              result = store.importData(payload.data || payload, payload.mode || 'merge');
              msg = `已导入备份（新增 ${result.addedLists} 清单 / ${result.addedTasks} 任务 / ${result.addedNotes} 笔记）`;
              break;
            case 'import_backup_file':
              result = store.importBackupFromFile(payload.filePath, payload.mode || 'merge');
              msg = `已从文件导入备份（新增 ${result.addedLists} 清单 / ${result.addedTasks} 任务 / ${result.addedNotes} 笔记）`;
              break;
            default:
              throw new Error(`未知 sync_state 操作: ${action}`);
          }
          return textResult(msg, { result, state: store.getState() });
        }
        case 'export_backup': {
          const res = store.exportBackupToFile(args?.outputDir || null);
          return textResult(
            `已导出 ClearNote 完整迁移包：${res.savedPath}（${res.summary.lists} 清单 / ${res.summary.tasks} 任务 / ${res.summary.notes} 笔记 / ${res.summary.pomodoroLog} 番茄记录）`,
            { ...res, state: store.getState() }
          );
        }
        case 'import_backup': {
          const res = store.importBackupFromFile(args?.filePath, args?.mode || 'merge');
          const state = store.getState();
          return textResult(
            `已${res.mode === 'replace' ? '覆盖' : '合并'}导入迁移包（当前 ${res.lists} 清单 / ${res.tasks} 任务 / ${res.notes} 笔记；新增 ${res.addedTasks} 任务 / ${res.addedNotes} 笔记）`,
            { result: res, state }
          );
        }
        default:
          return textResult(`未知工具: ${name}`, undefined, true);
      }
    } catch (err) {
      return textResult(`执行失败 (${name}): ${err?.message || String(err)}`, { error: err?.message || String(err) }, true);
    }
  };
}

export function createMcpHandler({ store, loadUiHtml }) {
  const executeTool = createToolExecutor(store);

  const serverCapabilities = {
    tools: { listChanged: false },
    resources: { listChanged: false },
    extensions: {
      'io.modelcontextprotocol/ui': {
        mimeTypes: [UI_MIME_TYPE],
      },
    },
  };
  const serverInfo = {
    name: 'clearnote-todo',
    version: '1.0.0',
  };

  async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return null;
    const { id, method, params } = msg;
    const isNotification = id === undefined || id === null;

    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return null;
    }

    try {
      let result;
      switch (method) {
        case 'initialize':
          result = {
            protocolVersion: params?.protocolVersion || '2025-11-25',
            capabilities: serverCapabilities,
            serverInfo,
          };
          break;
        case 'server/discover':
          result = {
            protocolVersions: ['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26'],
            capabilities: serverCapabilities,
            serverInfo,
          };
          break;
        case 'ping':
          result = {};
          break;
        case 'tools/list':
          result = { tools: TOOL_DEFINITIONS };
          break;
        case 'tools/call': {
          const toolName = params?.name;
          const toolArgs = params?.arguments || {};
          result = await executeTool(toolName, toolArgs);
          break;
        }
        case 'resources/list':
          result = { resources: RESOURCE_DEFINITIONS };
          break;
        case 'resources/read': {
          const uri = params?.uri;
          if (uri !== BOARD_UI_URI && uri !== QUICK_CARD_UI_URI) {
            return isNotification
              ? null
              : {
                  jsonrpc: '2.0',
                  id,
                  error: { code: -32002, message: `未找到 UI 资源: ${uri}` },
                };
          }
          const html = loadUiHtml(uri);
          result = {
            contents: [
              {
                uri,
                mimeType: UI_MIME_TYPE,
                text: html,
                _meta: {
                  ui: {
                    prefersBorder: false,
                    csp: {},
                  },
                },
              },
            ],
          };
          break;
        }
        case 'prompts/list':
          result = { prompts: [] };
          break;
        default:
          return isNotification
            ? null
            : {
                jsonrpc: '2.0',
                id,
                error: { code: -32601, message: `不支持的方法: ${method}` },
              };
      }

      if (isNotification) return null;
      return { jsonrpc: '2.0', id, result };
    } catch (err) {
      if (isNotification) return null;
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err?.message || String(err) },
      };
    }
  }

  return { handleMessage, executeTool };
}
