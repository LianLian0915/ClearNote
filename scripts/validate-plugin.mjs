#!/usr/bin/env node
/**
 * Strict offline validator for the ClearNote Antigravity plugin package.
 * Verifies:
 *   1. plugin.json schema & naming constraints
 *   2. mcp_config.json rules (${PLUGIN_ROOT}/${PLUGIN_DATA} only in args/env/cwd)
 *   3. Plugin self-containment (no imports escaping ./plugin/)
 *   4. Built HTML size (< 10 MiB) & zero external CDN URLs (default-deny CSP)
 *   5. SKILL.md frontmatter validity
 *   6. Live stdio MCP handshake + tools/list + resources/read smoke test in an isolated temp dir
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PLUGIN_DIR = path.join(ROOT, 'plugin');

const errors = [];
function assert(cond, msg) {
  if (!cond) errors.push(msg);
  else console.log(`  PASS: ${msg}`);
}

console.log('1) Checking plugin.json...');
const manifestPath = path.join(PLUGIN_DIR, 'plugin.json');
assert(fs.existsSync(manifestPath), 'plugin/plugin.json exists');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const allowedKeys = new Set([
  '$schema', 'name', 'displayName', 'description', 'version', 'disabled',
  'logo', 'suggestedPrompts', 'skills', 'author', 'homepage', 'repository',
  'license', 'keywords', 'extensions',
]);
for (const k of Object.keys(manifest)) {
  assert(allowedKeys.has(k), `plugin.json key "${k}" is allowed`);
}
assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name || ''), 'plugin.json name is kebab-case');
assert(manifest.displayName && !/^(Antigravity|Gemini|Claude|Cursor)\b/i.test(manifest.displayName), 'displayName has no forbidden brand prefix');
assert(!/\b(Plugin|MCP)\s*$/i.test(manifest.displayName || ''), 'displayName has no forbidden suffix');
assert(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length <= 3, 'suggestedPrompts <= 3');
assert(fs.existsSync(path.join(PLUGIN_DIR, manifest.logo || '')), `logo file exists (${manifest.logo})`);

console.log('2) Checking mcp_config.json...');
const mcpPath = path.join(PLUGIN_DIR, 'mcp_config.json');
const mcpCfg = JSON.parse(fs.readFileSync(mcpPath, 'utf8'));
const boardServer = mcpCfg?.mcpServers?.board;
assert(Boolean(boardServer), 'mcpServers.board defined');
assert(boardServer?.command === 'node', 'command is "node" (never ${PLUGIN_ROOT})');
assert(!/\$\{PLUGIN_/.test(boardServer?.command || ''), 'command does not contain PLUGIN_* variables');
assert(Array.isArray(boardServer?.args) && boardServer.args.some((a) => a.includes('${PLUGIN_ROOT}')), 'args uses ${PLUGIN_ROOT}');
assert(Array.isArray(boardServer?.args) && boardServer.args.some((a) => a.includes('${PLUGIN_DATA}')), 'args uses ${PLUGIN_DATA}');

console.log('3) Checking SKILL.md...');
const skillPath = path.join(PLUGIN_DIR, 'skills', 'todo-notepad', 'SKILL.md');
assert(fs.existsSync(skillPath), 'skills/todo-notepad/SKILL.md exists');
const skillText = fs.readFileSync(skillPath, 'utf8');
assert(/^---\r?\n[\s\S]*?name:\s*todo-notepad[\s\S]*?description:[\s\S]*?\r?\n---/.test(skillText), 'SKILL.md has valid frontmatter');

console.log('4) Checking plugin self-containment & CSP...');
const serverSrc = fs.readFileSync(path.join(PLUGIN_DIR, 'server', 'mcp-server.mjs'), 'utf8');
assert(!serverSrc.includes('../../src'), 'plugin/server/mcp-server.mjs has no imports escaping plugin/');
for (const file of ['quick-parse.mjs', 'store.mjs', 'mcp-core.mjs']) {
  assert(fs.existsSync(path.join(PLUGIN_DIR, 'lib', file)), `plugin/lib/${file} exists`);
}
for (const htmlFile of ['board.html', 'quick-card.html']) {
  const full = path.join(PLUGIN_DIR, 'ui', htmlFile);
  assert(fs.existsSync(full), `plugin/ui/${htmlFile} exists`);
  const content = fs.readFileSync(full, 'utf8');
  const bytes = Buffer.byteLength(content, 'utf8');
  assert(bytes < 10 * 1024 * 1024, `${htmlFile} is under 10 MiB (${(bytes / 1024).toFixed(1)} KB)`);
  // Audit for external resource URLs in src=, href=, url(, @import
  const badRef = content.match(/(?:src|href)\s*=\s*["']https?:\/\/|@import\s+["']?https?:\/\/|url\(\s*["']?https?:\/\//i);
  assert(!badRef, `${htmlFile} has zero external CDN/URL references`);
}

console.log('5) Running isolated stdio MCP smoke test...');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearnote-validate-'));
const child = spawn('node', [path.join(PLUGIN_DIR, 'server', 'mcp-server.mjs'), '--data-dir', tmpDir, '--isolated'], {
  stdio: ['pipe', 'pipe', 'pipe'],
});
const pending = new Map();
const rl = readline.createInterface({ input: child.stdout });
rl.on('line', (line) => {
  const msg = JSON.parse(line);
  if (pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const rpc = (id, method, params) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout on ${method}`)), 5000);
    pending.set(id, (res) => { clearTimeout(t); resolve(res); });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });

try {
  const init = await rpc(1, 'initialize', { protocolVersion: '2025-11-25', capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } } });
  assert(Boolean(init.result?.capabilities?.extensions?.['io.modelcontextprotocol/ui']), 'initialize advertises io.modelcontextprotocol/ui');

  const tools = await rpc(2, 'tools/list', {});
  const list = tools.result?.tools || [];
  const openBoard = list.find((t) => t.name === 'open_todo_board');
  const brief = list.find((t) => t.name === 'today_brief');
  const sync = list.find((t) => t.name === 'sync_state');
  assert(Boolean(openBoard?._meta?.['com.google.antigravity/ui']?.entrypoints?.some((e) => e.type === 'aux_pane')), 'open_todo_board declares aux_pane entrypoint');
  assert(Boolean(openBoard?._meta?.['com.google.antigravity/ui']?.entrypoints?.some((e) => e.type === 'global')), 'open_todo_board declares global entrypoint');
  assert(brief?._meta?.ui?.resourceUri === 'ui://clearnote-todo/quick-card.html' && !brief?._meta?.['com.google.antigravity/ui'], 'today_brief is inline-only MCP App');
  assert(JSON.stringify(sync?._meta?.ui?.visibility) === '["app"]', 'sync_state is app-only visibility');

  const res = await rpc(3, 'resources/read', { uri: 'ui://clearnote-todo/board.html' });
  assert(res.result?.contents?.[0]?.mimeType === 'text/html;profile=mcp-app', 'board.html resource has exact MIME type');

  const resBrief = await rpc(4, 'resources/read', { uri: 'ui://clearnote-todo/quick-card.html' });
  assert(resBrief.result?.contents?.[0]?.mimeType === 'text/html;profile=mcp-app', 'quick-card.html resource has exact MIME type');
} finally {
  child.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (errors.length > 0) {
  console.error(`\nValidation FAILED (${errors.length} error(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nAll ClearNote plugin validation checks PASSED.');
