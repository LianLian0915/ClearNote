import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.resolve(__dirname, '../plugin/server/mcp-server.mjs');

function spawnMcpServer(dataDir) {
  const child = spawn('node', [SERVER_PATH, '--data-dir', dataDir, '--isolated'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const pending = new Map();
  let nextId = 1;
  const rl = readline.createInterface({ input: child.stdout });
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    if (pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg);
    }
  });
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout waiting for ${method}`));
      }, 5000);
      pending.set(id, {
        resolve: (msg) => { clearTimeout(timer); resolve(msg); },
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });

  return { child, call, close: () => child.kill('SIGTERM') };
}

test('MCP stdio server speaks SEP-1865 MCP Apps protocol and persists CRUD calls', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearnote-mcp-test-'));
  const srv = spawnMcpServer(tmpDir);
  try {
    const init = await srv.call('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {
        extensions: {
          'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] },
        },
      },
    });
    assert.ok(init.result.capabilities.extensions['io.modelcontextprotocol/ui']);

    const toolsRes = await srv.call('tools/list');
    const tools = toolsRes.result.tools;
    const openBoard = tools.find((t) => t.name === 'open_todo_board');
    assert.ok(openBoard);
    assert.equal(openBoard._meta.ui.resourceUri, 'ui://clearnote-todo/board.html');
    const entryTypes = openBoard._meta['com.google.antigravity/ui'].entrypoints.map((e) => e.type);
    assert.deepEqual(entryTypes, ['aux_pane', 'global']);

    const brief = tools.find((t) => t.name === 'today_brief');
    assert.equal(brief._meta.ui.resourceUri, 'ui://clearnote-todo/quick-card.html');
    assert.equal(brief._meta['com.google.antigravity/ui'], undefined);

    const syncTool = tools.find((t) => t.name === 'sync_state');
    assert.deepEqual(syncTool._meta.ui.visibility, ['app']);

    // resources/read returns valid self-contained HTML
    const boardRes = await srv.call('resources/read', { uri: 'ui://clearnote-todo/board.html' });
    const htmlItem = boardRes.result.contents[0];
    assert.equal(htmlItem.mimeType, 'text/html;profile=mcp-app');
    assert.ok(htmlItem.text.startsWith('<!DOCTYPE html>'));
    assert.ok(!/(?:src|href)\s*=\s*["']https?:\/\//i.test(htmlItem.text));
    assert.ok(htmlItem.text.includes('data-theme-source'), 'board.html should isolate host vs manual theme source');
    assert.ok(htmlItem.text.includes('--agy-bg-primary'), 'board.html should map AGY host colors to --agy-*');
    assert.ok(!htmlItem.text.includes('--bg-canvas: var(--color-background-primary'), 'board.html must not unconditionally bind canvas to host color var');
    assert.ok(htmlItem.text.includes('qa-list-btn'), 'board.html should include button-based list picker');
    assert.ok(htmlItem.text.includes('qa-tags-btn'), 'board.html should include button-based tag picker');

    // tools/call create_task returns both plain text content and structuredContent
    const createRes = await srv.call('tools/call', {
      name: 'create_task',
      arguments: { title: 'MCP 集成验证 !p1 @今天 #插件' },
    });
    assert.equal(createRes.result.content[0].type, 'text');
    assert.ok(createRes.result.content[0].text.includes('MCP 集成验证'));
    const createdId = createRes.result.structuredContent.task.id;
    assert.equal(createRes.result.structuredContent.task.priority, 1);

    // toggle_task updates status
    const toggleRes = await srv.call('tools/call', {
      name: 'toggle_task',
      arguments: { id: createdId },
    });
    assert.equal(toggleRes.result.structuredContent.task.status, 'done');

    // create_note & list_notes
    const noteRes = await srv.call('tools/call', {
      name: 'create_note',
      arguments: { title: 'MCP 测试笔记', content: '- [ ] 验证同步' },
    });
    assert.equal(noteRes.result.structuredContent.note.title, 'MCP 测试笔记');

    const briefCall = await srv.call('tools/call', { name: 'today_brief', arguments: {} });
    assert.ok(briefCall.result.content[0].text.includes('今日待办简报'));
    assert.ok(briefCall.result.structuredContent.stats);
  } finally {
    srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
