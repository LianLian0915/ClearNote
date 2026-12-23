import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ClearNoteStore } from '../src/shared/store.mjs';
import { parseQuickTask, getLocalDateStr, addDaysToDateStr } from '../src/shared/quick-parse.mjs';

function makeTempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearnote-store-test-'));
  const store = new ClearNoteStore({ dataDir: dir, isolated: true });
  return { dir, store, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('parseQuickTask parses tags, priority, due dates, lists, and recurrence', () => {
  const now = new Date(2026, 11, 22); // 2026-12-22 (Tue)
  const lists = [
    { id: 'work', name: '工作' },
    { id: 'personal', name: '个人' },
  ];
  const parsed = parseQuickTask('准备周报 !p1 @明天 #汇报 #重点 +工作 ~每周', lists, now);
  assert.equal(parsed.title, '准备周报');
  assert.equal(parsed.priority, 1);
  assert.equal(parsed.dueDate, '2026-12-23');
  assert.equal(parsed.listId, 'work');
  assert.equal(parsed.recurrence, 'weekly');
  assert.deepEqual(parsed.tags, ['汇报', '重点']);

  const parsed2 = parseQuickTask('晨跑 @今天 !重要 ~daily', lists, now);
  assert.equal(parsed2.title, '晨跑');
  assert.equal(parsed2.priority, 2);
  assert.equal(parsed2.dueDate, '2026-12-22');
  assert.equal(parsed2.recurrence, 'daily');
});

test('ClearNoteStore CRUD tasks, subtasks, recurring auto-generation, trash/restore', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const initial = store.getState();
    assert.ok(initial.tasks.length >= 4);
    assert.ok(initial.notes.length >= 2);

    const today = getLocalDateStr();
    const created = store.createTask({
      title: '编写测试用例 !p1 @今天 #QA +工作 ~每天',
      subtasks: [{ title: '覆盖 store 模块', done: false }],
    });
    assert.equal(created.title, '编写测试用例');
    assert.equal(created.priority, 1);
    assert.equal(created.dueDate, today);
    assert.equal(created.listId, 'work');
    assert.equal(created.recurrence, 'daily');
    assert.equal(created.subtasks.length, 1);

    // Toggle recurring task -> marks current done & schedules next occurrence for tomorrow
    const toggled = store.toggleTask(created.id);
    assert.equal(toggled.task.status, 'done');
    assert.equal(toggled.task.recurrence, 'none');
    assert.ok(toggled.nextTask);
    assert.equal(toggled.nextTask.status, 'todo');
    assert.equal(toggled.nextTask.dueDate, addDaysToDateStr(today, 1));
    assert.equal(toggled.nextTask.recurrence, 'daily');
    assert.equal(toggled.nextTask.subtasks[0].done, false);

    // Soft delete & restore
    const del = store.deleteTask(created.id, false);
    assert.equal(del.permanent, false);
    assert.ok(del.deleted.deletedAt);
    const trash = store.listTasks({ view: 'trash' });
    assert.ok(trash.some((t) => t.id === created.id));

    const restored = store.restoreTask(created.id);
    assert.equal(restored.deletedAt, null);

    // Permanent delete
    store.deleteTask(created.id, true);
    assert.ok(!store.getState().tasks.some((t) => t.id === created.id));
  } finally {
    cleanup();
  }
});

test('ClearNoteStore notes checklist toggle, note-to-task conversion, list deletion moves tasks to inbox', () => {
  const { store, cleanup } = makeTempStore();
  try {
    const note = store.createNote({
      title: '发布检查清单',
      content: '## 发布前\n- [ ] 跑完单测\n- [x] 更新版本号',
      tags: ['发布'],
    });
    const toggledNote = store.toggleNoteChecklistItem(note.id, 1);
    assert.ok(toggledNote.content.includes('- [x] 跑完单测'));

    const converted = store.convertNoteToTask(note.id);
    assert.equal(converted.task.title, '发布检查清单');
    assert.ok(converted.task.linkedNoteIds.includes(note.id));
    assert.ok(converted.note.linkedTaskIds.includes(converted.task.id));

    const customList = store.createList({ name: '临时项目', color: '#0D9488' });
    const listTask = store.createTask({ title: '临时任务', listId: customList.id });
    const delList = store.deleteList(customList.id);
    assert.equal(delList.movedTasksToInbox, 1);
    const moved = store.getState().tasks.find((t) => t.id === listTask.id);
    assert.equal(moved.listId, 'inbox');
  } finally {
    cleanup();
  }
});

test('ClearNoteStore atomic reload picks up external edits and supports import/export', () => {
  const { dir, store, cleanup } = makeTempStore();
  try {
    const external = new ClearNoteStore({ dataDir: dir, isolated: true });
    const extTask = external.createTask({ title: '来自另一进程的同步任务' });

    const seen = store.listTasks({ view: 'all' });
    assert.ok(seen.some((t) => t.id === extTask.id));

    const backup = store.exportData();
    assert.equal(backup.app, 'clearnote-todo');
    const md = store.exportTodayMarkdown();
    assert.ok(md.includes('ClearNote 今日待办'));

    store.deleteTask(extTask.id, true);
    assert.ok(!store.getState().tasks.some((t) => t.id === extTask.id));

    store.importData(backup, 'replace');
    assert.ok(store.getState().tasks.some((t) => t.id === extTask.id));
  } finally {
    cleanup();
  }
});

test('ClearNoteStore migration bundle enforces SHA-256 checksum, supports merge list remapping, replace safety backup, and file I/O', () => {
  const srcEnv = makeTempStore();
  const dstEnv = makeTempStore();
  try {
    const srcList = srcEnv.store.createList({ name: '工作', color: '#2F6FED' });
    const srcTask = srcEnv.store.createTask({ title: '跨机迁移任务', listId: srcList.id, tags: ['迁移'] });
    const srcOnlyList = srcEnv.store.createList({ name: '出差', color: '#0D9488' });
    const srcTripTask = srcEnv.store.createTask({ title: '订机票', listId: srcOnlyList.id });
    const srcNote = srcEnv.store.createNote({ title: '跨机笔记', content: '内容测试' });

    // Export to disk inside isolated backups dir
    const exported = srcEnv.store.exportBackupToFile();
    assert.ok(fs.existsSync(exported.savedPath));
    assert.ok(exported.filename.endsWith('.clearnote.json'));
    assert.equal(exported.exportPayload.format, 'clearnote-migration-bundle');
    assert.equal(typeof exported.exportPayload.checksum, 'string');
    assert.equal(exported.exportPayload.checksum.length, 64);

    // Tampered checksum MUST be rejected
    const tampered = structuredClone(exported.exportPayload);
    tampered.data.tasks[0].title = '被篡改';
    assert.throws(() => dstEnv.store.importData(tampered, 'merge'), /校验失败/);

    // Merge into destination that already has a '工作' list
    const dstLocalTask = dstEnv.store.createTask({ title: '目标机本地任务' });
    const mergeRes = dstEnv.store.importBackupFromFile(exported.savedPath, 'merge');
    assert.equal(mergeRes.mode, 'merge');
    assert.ok(mergeRes.addedTasks >= 2);
    assert.ok(mergeRes.addedNotes >= 1);
    assert.ok(mergeRes.safetyBackupPath && fs.existsSync(mergeRes.safetyBackupPath));

    const afterMerge = dstEnv.store.getState();
    assert.ok(afterMerge.tasks.some((t) => t.id === dstLocalTask.id), 'merge keeps local task');
    const importedWorkTask = afterMerge.tasks.find((t) => t.id === srcTask.id);
    assert.ok(importedWorkTask);
    assert.equal(importedWorkTask.listId, 'work', 'merge remaps task listId to existing list with matching name');
    assert.ok(afterMerge.lists.some((l) => l.name === '出差'), 'merge adds new list');
    assert.ok(afterMerge.tasks.some((t) => t.id === srcTripTask.id));
    assert.ok(afterMerge.notes.some((n) => n.id === srcNote.id));

    // Replace mode creates another safety backup and replaces local-only task
    const replaceRes = dstEnv.store.importBackupFromFile(exported.savedPath, 'replace');
    assert.equal(replaceRes.mode, 'replace');
    assert.ok(replaceRes.safetyBackupPath && fs.existsSync(replaceRes.safetyBackupPath));
    assert.ok(!dstEnv.store.getState().tasks.some((t) => t.id === dstLocalTask.id), 'replace drops non-bundle task');
  } finally {
    srcEnv.cleanup();
    dstEnv.cleanup();
  }
});
