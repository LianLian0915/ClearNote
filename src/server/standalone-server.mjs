#!/usr/bin/env node
/**
 * ClearNote Standalone Desktop App Server (HTTP + SSE on 127.0.0.1).
 * Shares the exact same data.json and MCP tool engine with the AGY plugin.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ClearNoteStore } from '../shared/store.mjs';
import { createToolExecutor } from './mcp-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const DEFAULT_PORT = 3847;

function parseArgs(argv) {
  let port = DEFAULT_PORT;
  let open = true;
  let dataDir = null;
  let isolated = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      port = Number(argv[i + 1]);
      i += 1;
    } else if (arg === '--no-open' || arg === '--headless') {
      open = false;
    } else if (arg === '--open') {
      open = true;
    } else if (arg === '--data-dir' && argv[i + 1]) {
      dataDir = argv[i + 1];
      i += 1;
    } else if (arg === '--isolated') {
      isolated = true;
    }
  }
  return { port: Number.isFinite(port) && port >= 0 ? port : DEFAULT_PORT, open, dataDir, isolated };
}

function isAllowedHost(hostHeader) {
  if (!hostHeader) return false;
  const raw = String(hostHeader).trim().toLowerCase();
  // Strip optional port safely (supporting IPv6 bracket notation)
  const hostname = raw.startsWith('[')
    ? raw.slice(1, raw.indexOf(']'))
    : raw.split(':')[0];
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}

function isAllowedOrigin(originHeader) {
  if (!originHeader) return true; // Non-browser curl/test clients omit Origin
  try {
    const url = new URL(originHeader);
    const h = url.hostname.toLowerCase();
    return h === '127.0.0.1' || h === 'localhost' || h === '[::1]' || h === '::1';
  } catch {
    return false;
  }
}

function readJsonBody(req, limitBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        req.destroy();
        reject(new Error('请求体过大'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(new Error(`无效 JSON: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function findChromiumExecutable() {
  const platform = process.platform;
  if (platform === 'darwin') {
    const macPaths = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    ];
    return macPaths.find((p) => fs.existsSync(p)) || null;
  }
  if (platform === 'win32') {
    const roots = [
      process.env['PROGRAMFILES'],
      process.env['PROGRAMFILES(X86)'],
      process.env['LOCALAPPDATA'],
    ].filter(Boolean);
    const suffixes = [
      'Google\\Chrome\\Application\\chrome.exe',
      'Microsoft\\Edge\\Application\\msedge.exe',
      'BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    ];
    for (const root of roots) {
      for (const suffix of suffixes) {
        const full = path.join(root, suffix);
        if (fs.existsSync(full)) return full;
      }
    }
    return null;
  }
  // Linux / POSIX
  const bins = ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'];
  for (const bin of bins) {
    try {
      const out = execFileSync('which', [bin], { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
        .split('\n')[0];
      if (out) return out;
    } catch {
      // Try next
    }
  }
  return null;
}

export function launchStandaloneWindow(url) {
  const chromium = findChromiumExecutable();
  if (chromium) {
    const child = spawn(
      chromium,
      [`--app=${url}`, '--window-size=1220,820', '--no-first-run', '--no-default-browser-check'],
      { detached: true, stdio: 'ignore' }
    );
    child.unref();
    return { launcher: 'chromium-app', executable: chromium };
  }
  if (process.platform === 'darwin') {
    spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    return { launcher: 'open' };
  }
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    return { launcher: 'start' };
  }
  spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
  return { launcher: 'xdg-open' };
}

function listenWithFallback(server, preferredPort, host = '127.0.0.1', maxTries = 20) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    const tryListen = (port) => {
      const onError = (err) => {
        server.off('listening', onListening);
        if (err.code === 'EADDRINUSE' && preferredPort !== 0 && attempt < maxTries) {
          attempt += 1;
          tryListen(preferredPort + attempt);
          return;
        }
        reject(err);
      };
      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        resolve(typeof addr === 'object' && addr ? addr.port : port);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    };
    tryListen(preferredPort);
  });
}

export async function startStandaloneServer(options = {}) {
  const store = new ClearNoteStore({
    dataDir: options.dataDir ?? null,
    isolated: Boolean(options.isolated),
  });
  const executeTool = createToolExecutor(store);
  const uiDir = options.uiDir || path.join(REPO_ROOT, 'plugin', 'ui');
  const assetsDir = options.assetsDir || path.join(REPO_ROOT, 'plugin', 'assets');
  const dataFile = store.getDataFile();
  const dataDir = path.dirname(dataFile);

  const sseClients = new Set();
  let lastBroadcastRev = store.getRevision();

  function broadcastUpdate(force = false) {
    const rev = store.getRevision();
    if (!force && rev === lastBroadcastRev) return;
    lastBroadcastRev = rev;
    const payload = `event: state_updated\ndata: ${JSON.stringify({ revision: rev })}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  // Watch data directory for external edits (e.g., from Antigravity MCP server)
  let watcher = null;
  try {
    watcher = fs.watch(dataDir, { persistent: false }, (_eventType, filename) => {
      if (!filename || String(filename).includes('data.json')) {
        broadcastUpdate(false);
      }
    });
  } catch {
    // Fallback poll timer covers environments where fs.watch is unavailable
  }
  const pollTimer = setInterval(() => broadcastUpdate(false), 1500);
  if (typeof pollTimer.unref === 'function') pollTimer.unref();

  const server = http.createServer(async (req, res) => {
    // Host header DNS-rebinding protection
    if (!isAllowedHost(req.headers.host)) {
      res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Forbidden host' }));
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://${req.headers.host}`);
    const pathname = reqUrl.pathname;

    if (req.method === 'GET' && pathname === '/') {
      const boardPath = path.join(uiDir, 'board.html');
      try {
        const html = fs.readFileSync(boardPath, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(html);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`未能加载 UI 文件，请先运行 npm run build。\n${err.message}`);
      }
      return;
    }

    if (req.method === 'GET' && pathname === '/manifest.json') {
      const manifest = {
        name: 'ClearNote 待办记事本',
        short_name: 'ClearNote',
        description: '双模式 TODOList 与 Markdown 记事本（支持 AGY 看板插件与独立桌面应用）',
        start_url: '/',
        display: 'standalone',
        background_color: '#FCFBF9',
        theme_color: '#D95338',
        icons: [
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      };
      res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
      res.end(JSON.stringify(manifest, null, 2));
      return;
    }

    if (req.method === 'GET' && pathname === '/icon.svg') {
      const iconPath = path.join(assetsDir, 'logo.svg');
      if (fs.existsSync(iconPath)) {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
        res.end(fs.readFileSync(iconPath, 'utf8'));
      } else {
        res.writeHead(404);
        res.end();
      }
      return;
    }

    if (req.method === 'GET' && pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          mode: 'standalone',
          dataFile,
          revision: store.getRevision(),
        })
      );
      return;
    }

    if (req.method === 'GET' && pathname === '/api/state') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(store.getState()));
      return;
    }

    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(`event: connected\ndata: ${JSON.stringify({ revision: store.getRevision() })}\n\n`);
      sseClients.add(res);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/rpc') {
      const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
      if (secFetchSite === 'cross-site' || !isAllowedOrigin(req.headers.origin)) {
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Cross-site request rejected' }));
        return;
      }
      try {
        const body = await readJsonBody(req);
        const toolName = body?.tool;
        const toolArgs = body?.arguments || {};
        if (!toolName || typeof toolName !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: '缺少 tool 参数' }));
          return;
        }
        const result = await executeTool(toolName, toolArgs);
        broadcastUpdate(false);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err?.message || String(err) }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  const requestedPort = options.port !== undefined ? options.port : DEFAULT_PORT;
  const actualPort = await listenWithFallback(server, requestedPort, '127.0.0.1');
  const url = `http://127.0.0.1:${actualPort}`;

  const close = () =>
    new Promise((resolve) => {
      clearInterval(pollTimer);
      if (watcher) {
        try {
          watcher.close();
        } catch {
          // Ignore
        }
      }
      for (const client of sseClients) {
        try {
          client.end();
        } catch {
          // Ignore
        }
      }
      sseClients.clear();
      server.close(() => resolve());
    });

  return { server, url, port: actualPort, store, dataFile, close };
}

// Run as CLI entrypoint when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const cliArgs = parseArgs(process.argv.slice(2));
  startStandaloneServer(cliArgs)
    .then(({ url, dataFile, close }) => {
      console.log(`ClearNote 独立应用已启动: ${url}`);
      console.log(`共享数据文件: ${dataFile}`);
      if (cliArgs.open) {
        try {
          const launched = launchStandaloneWindow(url);
          console.log(`已自动唤起窗口 (${launched.launcher})`);
        } catch (err) {
          console.error(`自动打开窗口失败，请手动访问 ${url}: ${err.message}`);
        }
      }
      const shutdown = async () => {
        await close();
        process.exit(0);
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('启动 ClearNote 失败:', err);
      process.exit(1);
    });
}
