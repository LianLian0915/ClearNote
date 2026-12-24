#!/usr/bin/env node
/**
 * Build script for ClearNote:
 *   1. Copies runtime server modules into plugin/lib/ so ./plugin/ is 100% self-contained
 *   2. Bundles src/web/* (CSS + JS modules) into single-file plugin/ui/board.html
 *   3. Copies quick-card.template.html -> plugin/ui/quick-card.html
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function stripEsmSyntax(source) {
  let out = source;
  // Remove multi-line or single-line static import declarations
  out = out.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
  out = out.replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '');
  // Remove leading export keywords while keeping declarations
  out = out.replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '');
  return out;
}

function escapeInlineScript(js) {
  return js.replace(/<\/script>/gi, '<\\/script>');
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function build() {
  const pluginLib = path.join(ROOT, 'plugin', 'lib');
  const pluginUi = path.join(ROOT, 'plugin', 'ui');
  ensureDir(pluginLib);
  ensureDir(pluginUi);

  // 1. Sync self-contained runtime modules into plugin/lib/
  fs.copyFileSync(
    path.join(ROOT, 'src', 'shared', 'quick-parse.mjs'),
    path.join(pluginLib, 'quick-parse.mjs')
  );
  fs.copyFileSync(
    path.join(ROOT, 'src', 'shared', 'note-organizer.mjs'),
    path.join(pluginLib, 'note-organizer.mjs')
  );
  fs.copyFileSync(
    path.join(ROOT, 'src', 'shared', 'note-search.mjs'),
    path.join(pluginLib, 'note-search.mjs')
  );
  fs.copyFileSync(
    path.join(ROOT, 'src', 'shared', 'note-export.mjs'),
    path.join(pluginLib, 'note-export.mjs')
  );
  fs.copyFileSync(
    path.join(ROOT, 'src', 'shared', 'store.mjs'),
    path.join(pluginLib, 'store.mjs')
  );
  const mcpCoreSrc = fs
    .readFileSync(path.join(ROOT, 'src', 'server', 'mcp-core.mjs'), 'utf8')
    .replace(/\.\.\/shared\//g, './');
  fs.writeFileSync(path.join(pluginLib, 'mcp-core.mjs'), mcpCoreSrc, 'utf8');

  // 2. Build single-file board.html (no external CDNs, works over file://, http://, and ui:// iframe)
  const css = fs.readFileSync(path.join(ROOT, 'src', 'web', 'styles.css'), 'utf8');
  const jsFiles = [
    path.join(ROOT, 'src', 'shared', 'quick-parse.mjs'),
    path.join(ROOT, 'src', 'shared', 'note-organizer.mjs'),
    path.join(ROOT, 'src', 'shared', 'note-search.mjs'),
    path.join(ROOT, 'src', 'shared', 'note-export.mjs'),
    path.join(ROOT, 'src', 'web', 'markdown.mjs'),
    path.join(ROOT, 'src', 'web', 'transport.mjs'),
    path.join(ROOT, 'src', 'web', 'app.mjs'),
  ];
  const bundledJsParts = jsFiles.map((fp) => {
    const label = path.relative(ROOT, fp);
    const cleaned = stripEsmSyntax(fs.readFileSync(fp, 'utf8'));
    return `// --- ${label} ---\n${cleaned.trim()}`;
  });
  const bundledJs = escapeInlineScript(
    `(function () {\n"use strict";\n\n${bundledJsParts.join('\n\n')}\n})();\n`
  );

  const boardTemplate = fs.readFileSync(path.join(ROOT, 'src', 'web', 'board.template.html'), 'utf8');
  const boardHtml = boardTemplate
    .replace('/*__CSS__*/', () => css)
    .replace('/*__JS__*/', () => bundledJs);

  const boardOut = path.join(pluginUi, 'board.html');
  fs.writeFileSync(boardOut, boardHtml, 'utf8');

  // 3. Build quick-card.html (inline chat card)
  const quickSrc = path.join(ROOT, 'src', 'web', 'quick-card.template.html');
  const quickOut = path.join(pluginUi, 'quick-card.html');
  fs.copyFileSync(quickSrc, quickOut);

  const boardKb = (Buffer.byteLength(boardHtml, 'utf8') / 1024).toFixed(1);
  const quickKb = (fs.statSync(quickOut).size / 1024).toFixed(1);
  console.log(`Built plugin/lib/ (quick-parse.mjs, note-organizer.mjs, note-search.mjs, note-export.mjs, store.mjs, mcp-core.mjs)`);
  console.log(`Built plugin/ui/board.html (${boardKb} KB)`);
  console.log(`Built plugin/ui/quick-card.html (${quickKb} KB)`);
}

build();
