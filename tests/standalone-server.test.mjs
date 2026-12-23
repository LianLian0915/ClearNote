import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startStandaloneServer } from '../src/server/standalone-server.mjs';
import { ClearNoteStore } from '../src/shared/store.mjs';

function httpRequest({ host = '127.0.0.1', port, path: reqPath = '/', method = 'GET', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host, port, path: reqPath, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

test('standalone server serves UI, handles RPC, blocks cross-site/evil Host, and pushes SSE on external file change', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clearnote-http-test-'));
  const srv = await startStandaloneServer({ port: 0, dataDir: tmpDir, isolated: true });
  try {
    // GET /
    const home = await httpRequest({ port: srv.port, path: '/' });
    assert.equal(home.status, 200);
    assert.ok(home.headers['content-type'].includes('text/html'));
    assert.ok(home.body.includes('ClearNote'));

    // GET /manifest.json & /icon.svg
    const manifest = await httpRequest({ port: srv.port, path: '/manifest.json' });
    assert.equal(manifest.status, 200);
    assert.equal(JSON.parse(manifest.body).short_name, 'ClearNote');

    const icon = await httpRequest({ port: srv.port, path: '/icon.svg' });
    assert.equal(icon.status, 200);
    assert.ok(icon.body.includes('<svg'));

    // GET /api/health & /api/state
    const health = await httpRequest({ port: srv.port, path: '/api/health' });
    assert.equal(health.status, 200);
    assert.equal(JSON.parse(health.body).mode, 'standalone');

    // POST /api/rpc create_task
    const rpcRes = await httpRequest({
      port: srv.port,
      path: '/api/rpc',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'create_task', arguments: { title: '独立端任务 !p2' } }),
    });
    assert.equal(rpcRes.status, 200);
    const rpcJson = JSON.parse(rpcRes.body);
    assert.equal(rpcJson.structuredContent.task.title, '独立端任务');

    // Security: reject evil Host header
    const evilHost = await httpRequest({
      port: srv.port,
      path: '/api/state',
      headers: { Host: 'evil.example.com' },
    });
    assert.equal(evilHost.status, 403);

    // Security: reject cross-site POST /api/rpc
    const crossSite = await httpRequest({
      port: srv.port,
      path: '/api/rpc',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ tool: 'get_workspace_state', arguments: {} }),
    });
    assert.equal(crossSite.status, 403);

    const foreignOrigin = await httpRequest({
      port: srv.port,
      path: '/api/rpc',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://attacker.example.com',
      },
      body: JSON.stringify({ tool: 'get_workspace_state', arguments: {} }),
    });
    assert.equal(foreignOrigin.status, 403);

    // SSE real-time push on external data.json modification
    const ssePromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('SSE state_updated timeout')), 4500);
      const req = http.get(`http://127.0.0.1:${srv.port}/api/events`, (res) => {
        let buffer = '';
        res.on('data', (chunk) => {
          buffer += chunk.toString('utf8');
          if (buffer.includes('event: state_updated')) {
            clearTimeout(timer);
            req.destroy();
            resolve(buffer);
          }
        });
      });
      req.on('error', (err) => {
        if (err.code !== 'ECONNRESET') reject(err);
      });

      // Trigger external write shortly after connecting
      setTimeout(() => {
        const ext = new ClearNoteStore({ dataDir: tmpDir, isolated: true });
        ext.createTask({ title: '外部 MCP 写入触发 SSE' });
      }, 250);
    });

    const sseData = await ssePromise;
    assert.ok(sseData.includes('event: state_updated'));
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
