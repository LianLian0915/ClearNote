/**
 * Safe zero-dependency Markdown renderer for ClearNote.
 * Escapes all raw HTML first, restricts links to http/https/mailto,
 * and marks task checkboxes with data-line-index for interactive toggling.
 */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHref(raw) {
  const trimmed = String(raw ?? '').trim();
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) {
    return trimmed.replace(/"/g, '%22');
  }
  return '';
}

function renderInlineMarkdown(escapedLine) {
  const codeTokens = [];
  let text = escapedLine.replace(/`([^`]+)`/g, (_m, code) => {
    const idx = codeTokens.length;
    codeTokens.push(`<code class="md-inline-code">${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // Links: [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) => {
    const decoded = url.replace(/&amp;/g, '&');
    const safe = sanitizeHref(decoded);
    if (!safe) return `${label} (${url})`;
    return `<a class="md-link" href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });

  // Bold, italic, strikethrough
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');

  // Restore inline code
  text = text.replace(/\u0000CODE(\d+)\u0000/g, (_m, idx) => codeTokens[Number(idx)] || '');
  return text;
}

export function renderMarkdown(source = '', options = {}) {
  const interactive = options.interactiveCheckboxes !== false;
  const lines = String(source ?? '').split(/\r?\n/);
  const out = [];
  let inCode = false;
  let codeLang = '';
  let codeLines = [];
  let listType = null; // 'ul' | 'ol' | 'task'
  let inQuote = false;

  const closeList = () => {
    if (listType) {
      out.push(listType === 'ol' ? '</ol>' : '</ul>');
      listType = null;
    }
  };
  const closeQuote = () => {
    if (inQuote) {
      out.push('</blockquote>');
      inQuote = false;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];

    // Fenced code blocks
    const fence = raw.match(/^\s*```([\w-]*)\s*$/);
    if (fence) {
      closeList();
      closeQuote();
      if (!inCode) {
        inCode = true;
        codeLang = fence[1] || '';
        codeLines = [];
      } else {
        const langAttr = codeLang ? ` data-lang="${escapeHtml(codeLang)}"` : '';
        out.push(`<pre class="md-pre"${langAttr}><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
        inCode = false;
        codeLang = '';
        codeLines = [];
      }
      continue;
    }
    if (inCode) {
      codeLines.push(raw);
      continue;
    }

    const trimmed = raw.trim();
    if (!trimmed) {
      closeList();
      closeQuote();
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      closeList();
      closeQuote();
      out.push('<hr class="md-hr" />');
      continue;
    }

    // Headings
    const heading = raw.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      closeList();
      closeQuote();
      const level = heading[1].length;
      out.push(`<h${level} class="md-h${level}">${renderInlineMarkdown(escapeHtml(heading[2]))}</h${level}>`);
      continue;
    }

    // Blockquote
    const quote = raw.match(/^\s*>\s?(.*)$/);
    if (quote) {
      closeList();
      if (!inQuote) {
        out.push('<blockquote class="md-quote">');
        inQuote = true;
      }
      out.push(`<p>${renderInlineMarkdown(escapeHtml(quote[1]))}</p>`);
      continue;
    }
    closeQuote();

    // Task list item: - [ ] / - [x]
    const taskMatch = raw.match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (taskMatch) {
      if (listType !== 'task') {
        closeList();
        out.push('<ul class="md-task-list">');
        listType = 'task';
      }
      const checked = taskMatch[1].toLowerCase() === 'x';
      const disabledAttr = interactive ? '' : ' disabled';
      out.push(
        `<li class="md-task-item${checked ? ' is-checked' : ''}">` +
          `<label class="md-task-label">` +
          `<input type="checkbox" class="md-checkbox" data-line-index="${i}"${checked ? ' checked' : ''}${disabledAttr} />` +
          `<span>${renderInlineMarkdown(escapeHtml(taskMatch[2]))}</span>` +
          `</label></li>`
      );
      continue;
    }

    // Unordered list
    const ulMatch = raw.match(/^\s*[-*+]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        closeList();
        out.push('<ul class="md-ul">');
        listType = 'ul';
      }
      out.push(`<li>${renderInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
      continue;
    }

    // Ordered list
    const olMatch = raw.match(/^\s*\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        closeList();
        out.push('<ol class="md-ol">');
        listType = 'ol';
      }
      out.push(`<li>${renderInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
      continue;
    }

    closeList();
    out.push(`<p class="md-p">${renderInlineMarkdown(escapeHtml(raw))}</p>`);
  }

  if (inCode) {
    out.push(`<pre class="md-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
  }
  closeList();
  closeQuote();
  return out.join('\n');
}
