/**
 * Note Export, Import Validation & Backup Reminder Helpers.
 * Pure zero-dependency ESM (no Node built-ins; safe for single-file browser bundling).
 */

export function formatBackupDateTime(iso) {
  if (!iso || typeof iso !== 'string') return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${mo}-${day} ${h}:${mi}`;
}

export function sanitizeExportFilename(title, fallback = 'clearnote-note') {
  const cleaned = String(title || '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .replace(/[. ]+$/g, '');
  return cleaned || fallback;
}

export function formatNoteToMarkdown(note = {}) {
  const title = String(note.title || '').trim() || '无标题笔记';
  const lines = [`# ${title}`];

  const meta = [];
  const tags = Array.isArray(note.tags) ? note.tags.map((t) => String(t || '').replace(/^#/, '').trim()).filter(Boolean) : [];
  if (tags.length > 0) {
    meta.push(`- **标签**：${tags.map((t) => `#${t}`).join(' ')}`);
  }
  const createdLabel = formatBackupDateTime(note.createdAt);
  const updatedLabel = formatBackupDateTime(note.updatedAt);
  if (createdLabel || updatedLabel) {
    const parts = [];
    if (createdLabel) parts.push(`创建：${createdLabel}`);
    if (updatedLabel) parts.push(`更新：${updatedLabel}`);
    meta.push(`- **时间**：${parts.join(' | ')}`);
  }
  if (meta.length > 0) {
    lines.push('', ...meta);
  }

  const summary = String(note.summary || '').trim();
  if (summary) {
    lines.push('', `> **摘要**：${summary}`);
  }

  const todos = Array.isArray(note.todos) ? note.todos.filter((td) => td && String(td.text ?? td.title ?? '').trim()) : [];
  if (todos.length > 0) {
    lines.push('', '## 待办事项');
    for (const td of todos) {
      const text = String(td.text ?? td.title ?? '').trim();
      lines.push(`- [${td.done ? 'x' : ' '}] ${text}`);
    }
  }

  const body = String(note.content || '').trim();
  if (body) {
    lines.push('', body);
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function formatAllNotesToMarkdown(notes = [], nowDate = new Date()) {
  const active = (Array.isArray(notes) ? notes : [])
    .filter((n) => n && typeof n === 'object' && !n.deletedAt)
    .slice()
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });

  const exportedStamp = formatBackupDateTime(nowDate.toISOString());
  const header = [
    '# ClearNote 笔记导出',
    '',
    `> 导出时间：${exportedStamp} | 共 ${active.length} 篇笔记`,
  ];

  if (active.length === 0) {
    header.push('', '（暂无可导出的笔记）');
    return header.join('\n') + '\n';
  }

  header.push('', '## 目录');
  active.forEach((n, idx) => {
    const title = String(n.title || '').trim() || '无标题笔记';
    const todosCount = Array.isArray(n.todos) ? n.todos.length : 0;
    const tagHint = Array.isArray(n.tags) && n.tags.length > 0 ? ` — ${n.tags.map((t) => `#${t}`).join(' ')}` : '';
    const todoHint = todosCount > 0 ? `（${n.todos.filter((td) => td.done).length}/${todosCount} 待办）` : '';
    header.push(`${idx + 1}. ${title}${todoHint}${tagHint}`);
  });

  const sections = active.map((n) => formatNoteToMarkdown(n).trimEnd());
  return `${header.join('\n')}\n\n---\n\n${sections.join('\n\n---\n\n')}\n`;
}

export function validateImportBackupPayload(parsed, currentState = null) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('备份文件格式无效：根节点必须是 JSON 对象');
  }

  const isBundle = parsed.format === 'clearnote-migration-bundle' || (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data));
  const dataObj = isBundle ? parsed.data : parsed;

  if (!dataObj || typeof dataObj !== 'object' || Array.isArray(dataObj)) {
    throw new Error('备份文件缺少有效的数据对象（data）');
  }

  const hasTasks = dataObj.tasks !== undefined;
  const hasNotes = dataObj.notes !== undefined;
  if (!hasTasks && !hasNotes) {
    throw new Error('备份文件格式不匹配：未检测到 notes 或 tasks 数组');
  }
  if (hasTasks && !Array.isArray(dataObj.tasks)) {
    throw new Error('备份文件损坏：tasks 字段必须是数组');
  }
  if (hasNotes && !Array.isArray(dataObj.notes)) {
    throw new Error('备份文件损坏：notes 字段必须是数组');
  }
  if (dataObj.lists !== undefined && !Array.isArray(dataObj.lists)) {
    throw new Error('备份文件损坏：lists 字段必须是数组');
  }
  if (dataObj.pomodoroLog !== undefined && !Array.isArray(dataObj.pomodoroLog)) {
    throw new Error('备份文件损坏：pomodoroLog 字段必须是数组');
  }

  const incomingLists = Array.isArray(dataObj.lists) ? dataObj.lists : [];
  const incomingTasks = Array.isArray(dataObj.tasks) ? dataObj.tasks : [];
  const incomingNotes = Array.isArray(dataObj.notes) ? dataObj.notes : [];
  const incomingPomos = Array.isArray(dataObj.pomodoroLog) ? dataObj.pomodoroLog : [];

  let noteTodos = 0;
  for (const n of incomingNotes) {
    if (n && typeof n === 'object' && Array.isArray(n.todos)) {
      noteTodos += n.todos.length;
    }
  }

  const existingNoteIds = new Set(
    (Array.isArray(currentState?.notes) ? currentState.notes : [])
      .map((n) => n && n.id)
      .filter(Boolean)
  );
  const existingTaskIds = new Set(
    (Array.isArray(currentState?.tasks) ? currentState.tasks : [])
      .map((t) => t && t.id)
      .filter(Boolean)
  );

  let newNotes = 0;
  let duplicateNotes = 0;
  const seenIncomingNotes = new Set();
  for (const n of incomingNotes) {
    const id = n && typeof n === 'object' && typeof n.id === 'string' && n.id.trim() ? n.id : null;
    if (id && (existingNoteIds.has(id) || seenIncomingNotes.has(id))) {
      duplicateNotes += 1;
    } else {
      newNotes += 1;
      if (id) seenIncomingNotes.add(id);
    }
  }

  let newTasks = 0;
  let duplicateTasks = 0;
  const seenIncomingTasks = new Set();
  for (const t of incomingTasks) {
    const id = t && typeof t === 'object' && typeof t.id === 'string' && t.id.trim() ? t.id : null;
    if (id && (existingTaskIds.has(id) || seenIncomingTasks.has(id))) {
      duplicateTasks += 1;
    } else {
      newTasks += 1;
      if (id) seenIncomingTasks.add(id);
    }
  }

  return {
    isBundle,
    dataObj,
    summary: {
      lists: incomingLists.length,
      tasks: incomingTasks.length,
      notes: incomingNotes.length,
      noteTodos,
      pomodoroLog: incomingPomos.length,
    },
    dedup: {
      newNotes,
      duplicateNotes,
      newTasks,
      duplicateTasks,
    },
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null,
    hasChecksum: Boolean(typeof parsed.checksum === 'string' && parsed.checksum.length > 0 && parsed.data),
  };
}

export function evaluateBackupReminder(state, { now = new Date(), thresholdDays = 7 } = {}) {
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(String(now));
  const thresholdMs = Math.max(1, Number(thresholdDays) || 7) * 86400000;
  const activeNotes = (Array.isArray(state?.notes) ? state.notes : []).filter((n) => n && !n.deletedAt);
  const rawLast = state?.settings?.lastBackupAt;
  const lastBackupMs = typeof rawLast === 'string' && Number.isFinite(Date.parse(rawLast)) ? Date.parse(rawLast) : null;
  const lastBackupAt = lastBackupMs !== null ? new Date(lastBackupMs).toISOString() : null;

  if (lastBackupMs !== null) {
    const elapsedMs = Math.max(0, nowMs - lastBackupMs);
    const modifiedNotesCount = activeNotes.filter((n) => {
      const upd = Date.parse(n.updatedAt || '');
      const cre = Date.parse(n.createdAt || '');
      const latest = Math.max(Number.isFinite(upd) ? upd : 0, Number.isFinite(cre) ? cre : 0);
      return latest > lastBackupMs;
    }).length;
    const daysSinceBackup = Math.floor(elapsedMs / 86400000);
    return {
      shouldRemind: elapsedMs >= thresholdMs && modifiedNotesCount > 0,
      daysSinceBackup,
      lastBackupAt,
      modifiedNotesCount,
      totalActiveNotes: activeNotes.length,
    };
  }

  // Never backed up: remind only if user has active notes older than thresholdDays
  if (activeNotes.length === 0) {
    return {
      shouldRemind: false,
      daysSinceBackup: null,
      lastBackupAt: null,
      modifiedNotesCount: 0,
      totalActiveNotes: 0,
    };
  }

  let earliestMs = Infinity;
  for (const n of activeNotes) {
    const cre = Date.parse(n.createdAt || '');
    const upd = Date.parse(n.updatedAt || '');
    const ts = Number.isFinite(cre) ? cre : (Number.isFinite(upd) ? upd : nowMs);
    if (ts < earliestMs) earliestMs = ts;
  }
  const elapsedMs = Math.max(0, nowMs - earliestMs);
  const daysSinceBackup = Math.floor(elapsedMs / 86400000);
  return {
    shouldRemind: elapsedMs >= thresholdMs,
    daysSinceBackup,
    lastBackupAt: null,
    modifiedNotesCount: activeNotes.length,
    totalActiveNotes: activeNotes.length,
  };
}
