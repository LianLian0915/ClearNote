#!/usr/bin/env node
/**
 * ClearNote MCP stdio server for Google Antigravity Plugin.
 * Self-contained inside ./plugin/ — imports only sibling ../lib/*.mjs files.
 * Writes strictly JSON-RPC lines to stdout; diagnostics go to stderr.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { ClearNoteStore } from '../lib/store.mjs';
import { createMcpHandler, BOARD_UI_URI, QUICK_CARD_UI_URI } from '../lib/mcp-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let dataDir = process.env.PLUGIN_DATA || null;
  let isolated = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--data-dir' && argv[i + 1]) {
      dataDir = argv[i + 1];
      i += 1;
    } else if (arg === '--isolated') {
      isolated = true;
    }
  }
  return { dataDir, isolated };
}

function loadUiHtml(uri) {
  const filename = uri === QUICK_CARD_UI_URI ? 'quick-card.html' : 'board.html';
  const target = path.join(PLUGIN_ROOT, 'ui', filename);
  return fs.readFileSync(target, 'utf8');
}

const args = parseArgs(process.argv.slice(2));
const store = new ClearNoteStore({
  dataDir: args.dataDir,
  isolated: args.isolated,
});
const { handleMessage } = createMcpHandler({ store, loadUiHtml });

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

// Serialize message handling to preserve response ordering over stdio
let queue = Promise.resolve();
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  queue = queue.then(async () => {
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch (err) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: `JSON 解析错误: ${err.message}` },
        })}\n`
      );
      return;
    }
    const response = await handleMessage(msg);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  }).catch((err) => {
    console.error('[clearnote-mcp] unhandled error:', err);
  });
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

// Keep process referenced until stdin closes
rl.on('close', () => {
  queue.finally(() => process.exit(0));
});

// Touch reference so bundler/lint knows BOARD_UI_URI is imported intentionally
if (!BOARD_UI_URI) console.error('Missing BOARD_UI_URI');
