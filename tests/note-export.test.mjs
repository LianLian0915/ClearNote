import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatNoteToMarkdown,
  formatAllNotesToMarkdown,
  sanitizeExportFilename,
  validateImportBackupPayload,
  evaluateBackupReminder,
} from '../src/shared/note-export.mjs';

test('formatNoteToMarkdown and formatAllNotesToMarkdown render tags, summary, todos, timestamps, and body', () => {
  const note = {
    id: 'n1',
    title: '项目周会纪要',
    tags: ['会议', '产品'],
    summary: '确定 Q1 发布节奏与采购预算。',
    todos: [
      { id: 'td1', text: '联系供应商', done: true },
      { id: 'td2', text: '提交验收报告', done: false },
    ],
    content: '正文：重点关注联调进度。',
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-24T09:30:00.000Z',
    pinned: true,
    deletedAt: null,
  };

  const single = formatNoteToMarkdown(note);
  assert.ok(single.includes('# 项目周会纪要'));
  assert.ok(single.includes('#会议 #产品'));
  assert.ok(single.includes('> **摘要**：确定 Q1 发布节奏与采购预算。'));
  assert.ok(single.includes('- [x] 联系供应商'));
  assert.ok(single.includes('- [ ] 提交验收报告'));
  assert.ok(single.includes('正文：重点关注联调进度。'));

  const deleted = { id: 'n_del', title: '已删除笔记', deletedAt: '2026-12-22T00:00:00.000Z' };
  const allMd = formatAllNotesToMarkdown([note, deleted], new Date('2026-12-24T12:00:00.000Z'));
  assert.ok(allMd.includes('# ClearNote 笔记导出'));
  assert.ok(allMd.includes('共 1 篇笔记'));
  assert.ok(allMd.includes('项目周会纪要'));
  assert.ok(!allMd.includes('已删除笔记'));

  assert.equal(sanitizeExportFilename('Q1/路线图:评审*?'), 'Q1-路线图-评审--');
});

test('validateImportBackupPayload computes dedup counts and rejects malformed JSON structures cleanly', () => {
  const currentState = {
    notes: [{ id: 'n1' }],
    tasks: [{ id: 't1' }],
  };
  const validBundle = {
    format: 'clearnote-migration-bundle',
    exportedAt: '2026-12-24T10:00:00.000Z',
    checksum: 'abc123',
    data: {
      lists: [{ id: 'work', name: '工作' }],
      tasks: [{ id: 't1' }, { id: 't2' }],
      notes: [
        { id: 'n1', todos: [{ id: 'a', text: 'x', done: true }] },
        { id: 'n2', todos: [{ id: 'b', text: 'y', done: false }, { id: 'c', text: 'z', done: false }] },
      ],
      pomodoroLog: [],
    },
  };

  const res = validateImportBackupPayload(validBundle, currentState);
  assert.equal(res.summary.notes, 2);
  assert.equal(res.summary.noteTodos, 3);
  assert.equal(res.summary.tasks, 2);
  assert.equal(res.dedup.newNotes, 1);
  assert.equal(res.dedup.duplicateNotes, 1);
  assert.equal(res.dedup.newTasks, 1);
  assert.equal(res.dedup.duplicateTasks, 1);
  assert.equal(res.hasChecksum, true);

  // Notes-only JSON backup is accepted
  const notesOnly = validateImportBackupPayload({ notes: [{ id: 'n9', title: '单独笔记' }] }, currentState);
  assert.equal(notesOnly.summary.notes, 1);
  assert.equal(notesOnly.dedup.newNotes, 1);

  // Corrupted / invalid payloads throw friendly Chinese errors
  assert.throws(() => validateImportBackupPayload(null), /JSON 对象/);
  assert.throws(() => validateImportBackupPayload([]), /JSON 对象/);
  assert.throws(() => validateImportBackupPayload({ foo: 'bar' }), /notes 或 tasks/);
  assert.throws(() => validateImportBackupPayload({ notes: 'broken' }), /必须是数组/);
  assert.throws(() => validateImportBackupPayload({ tasks: 123 }), /必须是数组/);
});

test('evaluateBackupReminder enforces 7-day threshold and modified-note check', () => {
  const now = new Date('2026-12-24T12:00:00.000Z');
  const recentBackup = '2026-12-20T12:00:00.000Z'; // 4 days ago
  const oldBackup = '2026-12-10T12:00:00.000Z'; // 14 days ago
  const freshNote = { id: 'n1', createdAt: '2026-12-23T00:00:00.000Z', updatedAt: '2026-12-23T00:00:00.000Z', deletedAt: null };
  const unchangedNote = { id: 'n2', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-05T00:00:00.000Z', deletedAt: null };

  // < 7 days since backup -> no reminder
  assert.equal(
    evaluateBackupReminder({ notes: [freshNote], settings: { lastBackupAt: recentBackup } }, { now }).shouldRemind,
    false
  );

  // > 7 days since backup, NO modified notes -> no reminder
  assert.equal(
    evaluateBackupReminder({ notes: [unchangedNote], settings: { lastBackupAt: oldBackup } }, { now }).shouldRemind,
    false
  );

  // > 7 days since backup AND modified note exists -> remind
  const r = evaluateBackupReminder({ notes: [unchangedNote, freshNote], settings: { lastBackupAt: oldBackup } }, { now });
  assert.equal(r.shouldRemind, true);
  assert.equal(r.daysSinceBackup, 14);
  assert.equal(r.modifiedNotesCount, 1);

  // Never backed up: new note (< 7 days) -> no reminder; old note (>= 7 days) -> remind
  assert.equal(evaluateBackupReminder({ notes: [freshNote], settings: { lastBackupAt: null } }, { now }).shouldRemind, false);
  assert.equal(evaluateBackupReminder({ notes: [unchangedNote], settings: { lastBackupAt: null } }, { now }).shouldRemind, true);
  assert.equal(evaluateBackupReminder({ notes: [], settings: { lastBackupAt: null } }, { now }).shouldRemind, false);
});
