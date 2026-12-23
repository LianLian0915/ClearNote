import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  renderMarkdown,
  toggleMarkdownChecklistLine,
} from '../src/web/markdown.mjs';

describe('markdown renderer', () => {
  it('escapes raw HTML to prevent XSS', () => {
    const html = renderMarkdown('<script>alert(1)</script> & <img src=x onerror=alert(2)>');
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('<img '));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  });

  it('renders headings H1 through H6 and preserves C# trailing hash', () => {
    const md = [
      '# H1 标题',
      '## H2 标题 ##',
      '### H3 标题',
      '#### H4 标题',
      '##### H5 标题',
      '###### H6 标题',
      '## 学习 C#',
    ].join('\n');
    const html = renderMarkdown(md);
    assert.ok(html.includes('<h1 class="md-h1">H1 标题</h1>'));
    assert.ok(html.includes('<h2 class="md-h2">H2 标题</h2>'));
    assert.ok(html.includes('<h3 class="md-h3">H3 标题</h3>'));
    assert.ok(html.includes('<h4 class="md-h4">H4 标题</h4>'));
    assert.ok(html.includes('<h5 class="md-h5">H5 标题</h5>'));
    assert.ok(html.includes('<h6 class="md-h6">H6 标题</h6>'));
    assert.ok(html.includes('<h2 class="md-h2">学习 C#</h2>'));
  });

  it('joins consecutive plain lines with <br /> and splits blank lines into paragraphs', () => {
    const html = renderMarkdown('第一行\n第二行\n\n第二段');
    assert.ok(html.includes('<p class="md-p">第一行<br />第二行</p>'));
    assert.ok(html.includes('<p class="md-p">第二段</p>'));
  });

  it('supports fenced code blocks with c++, c#, extra info strings, and ~~~ fences', () => {
    const md = [
      '```c++',
      'int x = 1;',
      '```',
      '',
      '```c# title="demo"',
      'var y = 2;',
      '```',
      '',
      '~~~json5',
      '{ a: 1 }',
      '~~~',
      '',
      '```inline```',
      '后续正文',
    ].join('\n');
    const html = renderMarkdown(md);
    assert.ok(html.includes('<pre class="md-pre" data-lang="c++"><code>int x = 1;</code></pre>'));
    assert.ok(html.includes('<pre class="md-pre" data-lang="c#"><code>var y = 2;</code></pre>'));
    assert.ok(html.includes('<pre class="md-pre" data-lang="json5"><code>{ a: 1 }</code></pre>'));
    assert.ok(html.includes('<p class="md-p">'));
    assert.ok(html.includes('后续正文'));
  });

  it('protects link URLs containing __, *, ~~, and & from emphasis corruption', () => {
    const md = '[**加粗** 链接](https://example.com/a__b__c?x=1&y=2*3~4)';
    const html = renderMarkdown(md);
    assert.ok(html.includes('href="https://example.com/a__b__c?x=1&amp;y=2*3~4"'));
    assert.ok(html.includes('><strong>加粗</strong> 链接</a>'));
    assert.ok(!html.includes('<strong>b</strong>'));
    assert.ok(!html.includes('<em>'));
  });

  it('rejects unsafe link protocols and renders CSP-safe image links', () => {
    const bad = renderMarkdown('[危险](javascript:alert(1))');
    assert.ok(!bad.includes('<a '));
    assert.ok(bad.includes('危险 (javascript:alert(1))'));

    const img = renderMarkdown('![架构图](https://example.com/arch.png)');
    assert.ok(!img.includes('<img'));
    assert.ok(img.includes('class="md-link md-img-link"'));
    assert.ok(img.includes('[图片: 架构图]'));
    assert.ok(!img.includes('![图片'));
  });

  it('auto-links bare URLs while stripping trailing punctuation', () => {
    const html = renderMarkdown('参考文档：https://example.com/docs/intro?a=1&b=2。');
    assert.ok(html.includes('<a class="md-link" href="https://example.com/docs/intro?a=1&amp;b=2"'));
    assert.ok(html.includes('</a>。'));
  });

  it('does not italicize math expressions like 2 * 3 * 4', () => {
    const html = renderMarkdown('计算结果：2 * 3 * 4 = 24，以及 *斜体* 和 ***粗斜体***');
    assert.ok(html.includes('2 * 3 * 4 = 24'));
    assert.ok(html.includes('<em>斜体</em>'));
    assert.ok(html.includes('<strong><em>粗斜体</em></strong>'));
  });

  it('renders Markdown tables with column alignment', () => {
    const md = [
      '| 项目 | 进度 | 备注 |',
      '| :--- | :---: | ---: |',
      '| A | **50%** | 100 |',
      '| B | `done` | 200 |',
    ].join('\n');
    const html = renderMarkdown(md);
    assert.ok(html.includes('<div class="md-table-wrap"><table class="md-table">'));
    assert.ok(html.includes('<th style="text-align:left">项目</th>'));
    assert.ok(html.includes('<th style="text-align:center">进度</th>'));
    assert.ok(html.includes('<th style="text-align:right">备注</th>'));
    assert.ok(html.includes('<td style="text-align:center"><strong>50%</strong></td>'));
    assert.ok(html.includes('<td style="text-align:center"><code class="md-inline-code">done</code></td>'));
  });

  it('renders nested list indentation and +, -, * interactive checklists', () => {
    const md = [
      '- 一级项目',
      '  - 二级项目',
      '    - 三级项目',
      '+ [ ] 加号待办',
      '  - [x] 缩进已完成',
    ].join('\n');
    const html = renderMarkdown(md, { interactiveCheckboxes: true });
    assert.ok(html.includes('<li style="--md-indent:1">二级项目</li>'));
    assert.ok(html.includes('<li style="--md-indent:2">三级项目</li>'));
    assert.ok(html.includes('data-line-index="3"'));
    assert.ok(html.includes('style="--md-indent:1"'));
    assert.ok(html.includes('checked'));
    assert.ok(!html.includes(' disabled'));
  });

  it('toggles checklist items for -, *, and + markers without altering other lines', () => {
    const source = ['说明文字', '- [ ] 第一项', '* [x] 第二项', '+ [ ] 第三项'].join('\n');
    const t1 = toggleMarkdownChecklistLine(source, 1);
    assert.equal(t1.split('\n')[1], '- [x] 第一项');
    const t2 = toggleMarkdownChecklistLine(t1, 2);
    assert.equal(t2.split('\n')[2], '* [ ] 第二项');
    const t3 = toggleMarkdownChecklistLine(t2, 3);
    assert.equal(t3.split('\n')[3], '+ [x] 第三项');
    // Non-checklist line stays unchanged
    assert.equal(toggleMarkdownChecklistLine(t3, 0), t3);
    assert.equal(toggleMarkdownChecklistLine(t3, 99), t3);
    assert.equal(escapeHtml('<>&"\''), '&lt;&gt;&amp;&quot;&#39;');
  });
});
