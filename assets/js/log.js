/* PEAR Society: meeting log. Newest first, grouped by semester, with a text filter. */
(function () {
  'use strict';
  const { esc, fmt, plural, showError } = PEAR.ui;
  const md = PEAR.md;

  const listEl = document.querySelector('[data-log]');
  const search = document.getElementById('log-search');
  const status = document.querySelector('[data-log-status]');

  function term(date) {
    if (!date) return 'Undated';
    const m = date.getMonth();
    const season = m >= 7 ? 'Fall' : m <= 4 ? 'Spring' : 'Summer';
    return season + ' ' + date.getFullYear();
  }

  const pad = (n) => String(n).padStart(2, '0');

  function entry(m) {
    return (
      '<li class="entry" id="' + m.slug + '" data-text="' + esc((m.title + ' ' + m.recordedBy + ' ' + md.plain(m.body)).toLowerCase()) + '">' +
        '<div class="entry-rail">' +
          '<span class="entry-no mono">' + esc(m.label || 'Meeting ' + pad(m.number)) + '</span>' +
          (m.date ? '<time class="entry-date" datetime="' + m.iso + '">' + esc(fmt.date(m.date)) + '</time>' : '') +
        '</div>' +
        '<article class="entry-body">' +
          '<h3 class="entry-title"><a href="#' + m.slug + '">' + esc(m.title) + '</a>' + (m.example ? ' <span class="tag-example" title="Sample content. Delete it from content/princeton/meetings.md.">Example</span>' : '') + '</h3>' +
          (m.recordedBy ? '<p class="entry-by label">Recorded by ' + esc(m.recordedBy) + '</p>' : '') +
          '<div class="prose">' + md.render(m.body) + '</div>' +
        '</article>' +
      '</li>'
    );
  }

  PEAR.content.meetings()
    .then((meetings) => {
      if (!meetings.length) {
        listEl.innerHTML = '<div class="empty"><p>The log starts after our first meeting. Each summary will appear here, newest first.</p></div>';
        search.closest('.log-tools').hidden = true;
        return;
      }

      const groups = new Map();
      meetings.forEach((m) => {
        const t = term(m.date);
        if (!groups.has(t)) groups.set(t, []);
        groups.get(t).push(m);
      });

      listEl.innerHTML = Array.from(groups, ([name, items]) =>
        '<section class="term" data-term>' +
          '<h2 class="term-title">' + esc(name) + ' <span class="label">' + plural(items.length, 'entry', 'entries') + '</span></h2>' +
          '<ol class="entries">' + items.map(entry).join('') + '</ol>' +
        '</section>'
      ).join('');

      status.textContent = plural(meetings.length, 'entry', 'entries');

      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        let shown = 0;
        listEl.querySelectorAll('.entry').forEach((el) => {
          const hit = !q || el.getAttribute('data-text').includes(q);
          el.hidden = !hit;
          if (hit) shown++;
        });
        listEl.querySelectorAll('[data-term]').forEach((sec) => {
          sec.hidden = !sec.querySelector('.entry:not([hidden])');
        });
        status.textContent = q
          ? (shown ? plural(shown, 'entry', 'entries') + ' match \u201c' + search.value.trim() + '\u201d' : 'No entries match \u201c' + search.value.trim() + '\u201d')
          : plural(meetings.length, 'entry', 'entries');
      });

      if (location.hash) {
        const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    })
    .catch((err) => showError(listEl, err));
})();
