#!/usr/bin/env node
/**
 * ClearNote cross-computer migration bundle CLI.
 * Usage:
 *   node scripts/backup.mjs export [--out <dir>] [--data-dir <dir>] [--isolated]
 *   node scripts/backup.mjs import <filePath> [--mode merge|replace] [--data-dir <dir>] [--isolated]
 */
import path from 'node:path';
import { ClearNoteStore } from '../src/shared/store.mjs';

function parseCli(argv) {
  const cmd = argv[0];
  let filePath = null;
  let outputDir = null;
  let mode = 'merge';
  let dataDir = null;
  let isolated = false;
  for (let i = 1; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out' && argv[i + 1]) { outputDir = argv[i + 1]; i += 1; }
    else if (a === '--mode' && argv[i + 1]) { mode = argv[i + 1]; i += 1; }
    else if (a === '--data-dir' && argv[i + 1]) { dataDir = argv[i + 1]; i += 1; }
    else if (a === '--isolated') { isolated = true; }
    else if (!filePath && !a.startsWith('-')) { filePath = a; }
  }
  return { cmd, filePath, outputDir, mode, dataDir, isolated };
}

const args = parseCli(process.argv.slice(2));
if (args.cmd !== 'export' && args.cmd !== 'import') {
  console.error('用法:');
  console.error('  node scripts/backup.mjs export [--out <目录>]');
  console.error('  node scripts/backup.mjs import <迁移包路径> [--mode merge|replace]');
  process.exit(1);
}

const store = new ClearNoteStore({
  dataDir: args.dataDir,
  isolated: args.isolated,
});

try {
  if (args.cmd === 'export') {
    const res = store.exportBackupToFile(args.outputDir);
    console.log(`已导出 ClearNote 完整迁移包：${res.savedPath}`);
    console.log(
      `内容统计：${res.summary.lists} 个清单 / ${res.summary.tasks} 条任务 / ${res.summary.notes} 篇笔记 / ${res.summary.pomodoroLog} 条番茄记录（${(res.bytes / 1024).toFixed(1)} KB）`
    );
  } else {
    if (!args.filePath) {
      console.error('请提供待导入的迁移包文件路径，例如: npm run import-backup -- /path/to/backup.clearnote.json');
      process.exit(1);
    }
    const mode = args.mode === 'replace' ? 'replace' : 'merge';
    const res = store.importBackupFromFile(path.resolve(args.filePath), mode);
    console.log(`导入完成（模式：${mode === 'replace' ? '覆盖' : '合并'}）`);
    console.log(
      `当前总量：${res.lists} 个清单 / ${res.tasks} 条任务 / ${res.notes} 篇笔记 / ${res.pomodoroLog} 条番茄记录`
    );
    console.log(
      `本次新增：${res.addedLists} 清单 / ${res.addedTasks} 任务 / ${res.addedNotes} 笔记 / ${res.addedPomodoros} 番茄记录`
    );
    if (res.safetyBackupPath) {
      console.log(`导入前自动安全备份已保存至：${res.safetyBackupPath}`);
    }
  }
} catch (err) {
  console.error(`执行失败：${err.message}`);
  process.exit(1);
}
