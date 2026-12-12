/*
  PEAR Society: a small, safe Markdown renderer.

  Supports what members actually write: paragraphs, line breaks, *italics*,
  **bold**, [links](https://\u2026), bare URLs, > quotes, - lists, 1. lists,
  ### subheadings and --- dividers.

  All HTML in the source is escaped first, so content can never inject
  markup or scripts. That matters once the site accepts submissions directly.
*/
(function () {
  'use strict';

  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

  function safeHref(url) {
    const u = url.trim();
    if (/^(https?:\/\/|mailto:|#|\/)/i.test(u)) return u;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u; // relative path
    return null; // javascript:, data:, etc.
  }

  function link(text, href) {
    const external = /^https?:\/\//i.test(href);
    return '<a href="' + escape(href) + '"' +
      (external ? ' target="_blank" rel="noopener"' : '') + '>' + text + '</a>';
  }

  // Inline formatting for one line of text. Links become placeholders first so
  // emphasis rules never touch URLs.
  function inline(raw) {
    const saved = [];
    const hold = (html) => '\u0000' + (saved.push(html) - 1) + '\u0000';

    let s = String(raw).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
      const href = safeHref(url);
      return href ? hold(link(escape(text), href)) : text;
    });
    s = s.replace(/\bhttps?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g, (url) => hold(link(escape(url), url)));

    s = escape(s);
    s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^\w])_(?=\S)([^_]*?\S)_(?!\w)/g, '$1<em>$2</em>');

    return s.replace(/\u0000(\d+)\u0000/g, (m, i) => saved[+i]);
  }

  const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
  const HEADING = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
  const QUOTE = /^\s{0,3}>\s?/;
  const BULLET = /^\s{0,3}[-*\u2022]\s+/;
  const NUMBER = /^\s{0,3}\d+[.)]\s+/;
  const startsBlock = (l) => RULE.test(l) || HEADING.test(l) || QUOTE.test(l) || BULLET.test(l) || NUMBER.test(l);

  function render(src) {
    const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      if (RULE.test(line)) { out.push('<hr>'); i++; continue; }

      const h = HEADING.exec(line);
      if (h) {
        // Entry titles use h2/h3, so headings inside a body start at h3.
        const level = Math.min(Math.max(h[1].length, 3), 4);
        out.push('<h' + level + '>' + inline(h[2]) + '</h' + level + '>');
        i++; continue;
      }

      if (QUOTE.test(line)) {
        const inner = [];
        while (i < lines.length && QUOTE.test(lines[i])) inner.push(lines[i++].replace(QUOTE, ''));
        out.push('<blockquote>' + render(inner.join('\n')) + '</blockquote>');
        continue;
      }

      if (BULLET.test(line) || NUMBER.test(line)) {
        const ordered = NUMBER.test(line);
        const marker = ordered ? NUMBER : BULLET;
        const items = [];
        while (i < lines.length && marker.test(lines[i])) {
          let item = lines[i++].replace(marker, '');
          // Indented continuation lines belong to the same item.
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !marker.test(lines[i])) item += '\n' + lines[i++].trim();
          items.push('<li>' + item.split('\n').map(inline).join('<br>') + '</li>');
        }
        const tag = ordered ? 'ol' : 'ul';
        out.push('<' + tag + '>' + items.join('') + '</' + tag + '>');
        continue;
      }

      // Paragraph. Single line breaks are kept, since text pasted from forms
      // and poems both rely on them.
      const para = [];
      while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) para.push(lines[i++].trim());
      out.push('<p>' + para.map(inline).join('<br>') + '</p>');
    }
    return out.join('\n');
  }

  function plain(src) {
    return String(src || '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_>#`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const PEAR = (window.PEAR = window.PEAR || {});
  PEAR.md = { render, inline, plain, escape };
})();
