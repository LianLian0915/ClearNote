/**
 * Safe zero-dependency Markdown renderer for ClearNote.
 * Escapes all raw HTML first, restricts links to http/https/mailto,
 * supports fenced code blocks, headings H1-H6, tables, nested list indentation,
 * soft line breaks, CSP-safe image links, bare URL auto-linking, and interactive checklists.
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function toggleMarkdownChecklistLine(source = '', lineIndex) {
  const lines = String(source ?? '').split(/\r?\n/);
  const idx = Number(lineIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= lines.length) {
    return String(source ?? '');
  }
  const match = lines[idx].match(/^(\s*[-*+]\s+)\[([ xX])\](.*)$/);
  if (!match) {
    return String(source ?? '');
  }
  const nextMark = match[2] === ' ' ? 'x' : ' ';
  lines[idx] = `${match[1]}[${nextMark}]${match[3]}`;
  return lines.join('\n');
}

function sanitizeHref(raw) {
  const decoded = String(raw ?? '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
  if (!decoded || /[\s\u0000-\u001f]/.test(decoded)) return '';
  if (/^(https?:\/\/|mailto:)/i.test(decoded)) {
    return decoded;
  }
  return '';
}

function formatMdEmphasis(text) {
  let out = text;
  out = out.replace(/\*\*\*([^\s*](?:.*?\S)?)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*([^\s*](?:.*?\S)?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^\w])__([^\s_](?:.*?\S)?)__(?=$|[^\w])/g, '$1<strong>$2</strong>');
  out = out.replace(/~~([^\s~](?:.*?\S)?)~~/g, '<del>$1</del>');
  out = out.replace(/(^|[^*])\*([^\s*](?:[^*\n]*?[^\s*])?)\*(?!\*)/g, '$1<em>$2</em>');
  return out;
}

function renderInlineMarkdown(escapedLine) {
  const tokens = [];
  const stash = (html) => {
    const idx = tokens.length;
    tokens.push(html);
    return `\u0000MDTOK${idx}\u0000`;
  };

  let text = String(escapedLine ?? '').replace(/\u0000/g, '');

  // Double-backtick and single-backtick inline code first
  text = text.replace(/``([^`]+(?:`[^`]+)*)``/g, (_m, code) =>
    stash(`<code class="md-inline-code">${code.trim()}</code>`)
  );
  text = text.replace(/`([^`]+)`/g, (_m, code) =>
    stash(`<code class="md-inline-code">${code}</code>`)
  );

  // CSP-safe image links: ![alt](url) -> clickable text link (no external image request)
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt, url) => {
    const label = alt ? `[图片: ${alt}]` : '[图片]';
    const safe = sanitizeHref(url);
    if (!safe) return stash(label);
    return stash(
      `<a class="md-link md-img-link" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );
  });

  // Links: [label](url) — stash whole tag so URL characters (_ * ~) cannot be corrupted by emphasis regexes
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) => {
    const safe = sanitizeHref(url);
    if (!safe) return `${formatMdEmphasis(label)} (${url})`;
    return stash(
      `<a class="md-link" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${formatMdEmphasis(label)}</a>`
    );
  });

  // Bare http(s) URL auto-linking (strip trailing punctuation and escaped quotes/brackets)
  text = text.replace(/https?:\/\/[^\s<>\u0000]+/gi, (rawUrl) => {
    const trailMatch = rawUrl.match(/((?:[.,;:!?)。，；：）】\]]|&quot;|&#39;|&gt;|&lt;)+)$/);
    const trail = trailMatch ? trailMatch[1] : '';
    const urlPart = trail ? rawUrl.slice(0, -trail.length) : rawUrl;
    const safe = sanitizeHref(urlPart);
    if (!safe) return rawUrl;
    return `${stash(`<a class="md-link" href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${urlPart}</a>`)}${trail}`;
  });

  // Emphasis
  text = formatMdEmphasis(text);

  // Restore tokens (two passes to support inline code nested inside link labels)
  for (let pass = 0; pass < 2; pass += 1) {
    text = text.replace(/\u0000MDTOK(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] ?? '');
  }
  return text;
}

function splitMdTableRow(line) {
  let s = String(line ?? '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|';
      i += 1;
    } else if (s[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += s[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isMdTableSeparator(line) {
  const s = String(line ?? '').trim();
  if (!s.includes('|') || !s.includes('-')) return false;
  const cells = splitMdTableRow(s);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function parseMdTableAligns(line) {
  return splitMdTableRow(line).map((c) => {
    if (c.startsWith(':') && c.endsWith(':')) return 'center';
    if (c.endsWith(':')) return 'right';
    if (c.startsWith(':')) return 'left';
    return '';
  });
}

function calcMdListIndent(leadingWhitespace) {
  const width = String(leadingWhitespace ?? '').replace(/\t/g, '  ').length;
  return Math.min(4, Math.floor(width / 2));
}

export function renderMarkdown(source = '', options = {}) {
  const interactive = options.interactiveCheckboxes !== false;
  const lines = String(source ?? '').split(/\r?\n/);
  const out = [];
  let inCode = false;
  let fenceChar = '';
  let fenceLen = 0;
  let codeLang = '';
  let codeLines = [];
  let listType = null; // 'ul' | 'ol' | 'task'
  let inQuote = false;
  let quoteLines = [];
  let paraLines = [];

  const flushPara = () => {
    if (paraLines.length > 0) {
      out.push(
        `<p class="md-p">${paraLines.map((l) => renderInlineMarkdown(escapeHtml(l))).join('<br />')}</p>`
      );
      paraLines = [];
    }
  };
  const closeList = () => {
    if (listType) {
      out.push(listType === 'ol' ? '</ol>' : '</ul>');
      listType = null;
    }
  };
  const flushQuotePara = () => {
    if (quoteLines.length > 0) {
      out.push(
        `<p>${quoteLines.map((l) => renderInlineMarkdown(escapeHtml(l))).join('<br />')}</p>`
      );
      quoteLines = [];
    }
  };
  const closeQuote = () => {
    if (inQuote) {
      flushQuotePara();
      out.push('</blockquote>');
      inQuote = false;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];

    // Inside fenced code block: only close on matching fence char & length >= opening length
    if (inCode) {
      const closeMatch = raw.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        const langAttr = codeLang ? ` data-lang="${escapeHtml(codeLang)}"` : '';
        out.push(`<pre class="md-pre"${langAttr}><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
        fenceChar = '';
        fenceLen = 0;
        codeLang = '';
        codeLines = [];
      } else {
        codeLines.push(raw);
      }
      continue;
    }

    // Opening fenced code block (supports ``` and ~~~, plus languages like c++, c#, json5, "ts title")
    const openFence = raw.match(/^\s{0,3}(`{3,}|~{3,})\s*([^\s`~]*)(.*)$/);
    if (openFence && !(openFence[1][0] === '`' && openFence[3].includes('`'))) {
      flushPara();
      closeList();
      closeQuote();
      inCode = true;
      fenceChar = openFence[1][0];
      fenceLen = openFence[1].length;
      codeLang = openFence[2] || '';
      codeLines = [];
      continue;
    }

    const trimmed = raw.trim();
    if (!trimmed) {
      flushPara();
      closeList();
      closeQuote();
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushPara();
      closeList();
      closeQuote();
      out.push('<hr class="md-hr" />');
      continue;
    }

    // Headings H1-H6
    const heading = raw.match(/^\s{0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/);
    if (heading) {
      flushPara();
      closeList();
      closeQuote();
      const level = heading[1].length;
      out.push(
        `<h${level} class="md-h${level}">${renderInlineMarkdown(escapeHtml(heading[2]))}</h${level}>`
      );
      continue;
    }

    // Blockquote
    const quote = raw.match(/^\s*>\s?(.*)$/);
    if (quote) {
      flushPara();
      closeList();
      if (!inQuote) {
        out.push('<blockquote class="md-quote">');
        inQuote = true;
        quoteLines = [];
      }
      if (quote[1].trim() === '') {
        flushQuotePara();
      } else {
        quoteLines.push(quote[1]);
      }
      continue;
    }
    closeQuote();

    // Markdown table
    if (raw.includes('|') && i + 1 < lines.length && isMdTableSeparator(lines[i + 1])) {
      flushPara();
      closeList();
      const headers = splitMdTableRow(raw);
      const aligns = parseMdTableAligns(lines[i + 1]);
      const headHtml = headers
        .map((h, colIdx) => {
          const al = aligns[colIdx] ? ` style="text-align:${aligns[colIdx]}"` : '';
          return `<th${al}>${renderInlineMarkdown(escapeHtml(h))}</th>`;
        })
        .join('');
      const bodyRows = [];
      let rowIdx = i + 2;
      while (rowIdx < lines.length) {
        const rowLine = lines[rowIdx];
        if (!rowLine.trim() || !rowLine.includes('|')) break;
        const cells = splitMdTableRow(rowLine);
        const colsHtml = headers
          .map((_h, colIdx) => {
            const al = aligns[colIdx] ? ` style="text-align:${aligns[colIdx]}"` : '';
            return `<td${al}>${renderInlineMarkdown(escapeHtml(cells[colIdx] ?? ''))}</td>`;
          })
          .join('');
        bodyRows.push(`<tr>${colsHtml}</tr>`);
        rowIdx += 1;
      }
      out.push(
        `<div class="md-table-wrap"><table class="md-table"><thead><tr>${headHtml}</tr></thead>` +
          (bodyRows.length > 0 ? `<tbody>${bodyRows.join('')}</tbody>` : '') +
          `</table></div>`
      );
      i = rowIdx - 1;
      continue;
    }

    // Task list item: - [ ] / * [x] / + [ ]
    const taskMatch = raw.match(/^(\s*)[-*+]\s+\[([ xX])\]\s*(.*)$/);
    if (taskMatch) {
      flushPara();
      if (listType !== 'task') {
        closeList();
        out.push('<ul class="md-task-list">');
        listType = 'task';
      }
      const indent = calcMdListIndent(taskMatch[1]);
      const indentAttr = indent > 0 ? ` style="--md-indent:${indent}"` : '';
      const checked = taskMatch[2].toLowerCase() === 'x';
      const disabledAttr = interactive ? '' : ' disabled';
      out.push(
        `<li class="md-task-item${checked ? ' is-checked' : ''}"${indentAttr}>` +
          `<label class="md-task-label">` +
          `<input type="checkbox" class="md-checkbox" data-line-index="${i}"${checked ? ' checked' : ''}${disabledAttr} />` +
          `<span>${renderInlineMarkdown(escapeHtml(taskMatch[3]))}</span>` +
          `</label></li>`
      );
      continue;
    }

    // Unordered list
    const ulMatch = raw.match(/^(\s*)[-*+]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (listType !== 'ul') {
        closeList();
        out.push('<ul class="md-ul">');
        listType = 'ul';
      }
      const indent = calcMdListIndent(ulMatch[1]);
      const indentAttr = indent > 0 ? ` style="--md-indent:${indent}"` : '';
      out.push(`<li${indentAttr}>${renderInlineMarkdown(escapeHtml(ulMatch[2]))}</li>`);
      continue;
    }

    // Ordered list
    const olMatch = raw.match(/^(\s*)\d+[.)]\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (listType !== 'ol') {
        closeList();
        out.push('<ol class="md-ol">');
        listType = 'ol';
      }
      const indent = calcMdListIndent(olMatch[1]);
      const indentAttr = indent > 0 ? ` style="--md-indent:${indent}"` : '';
      out.push(`<li${indentAttr}>${renderInlineMarkdown(escapeHtml(olMatch[2]))}</li>`);
      continue;
    }

    closeList();
    paraLines.push(raw);
  }

  flushPara();
  if (inCode) {
    const langAttr = codeLang ? ` data-lang="${escapeHtml(codeLang)}"` : '';
    out.push(`<pre class="md-pre"${langAttr}><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  closeList();
  closeQuote();
  return out.join('\n');
}
