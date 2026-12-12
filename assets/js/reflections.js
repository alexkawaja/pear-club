/*
  PEAR Society: reflections.
  reflections.html             -> all categories
  reflections.html?topic=love  -> every published piece in one category
*/
(function () {
  'use strict';
  const { esc, fmt, sigil, plural, showError } = PEAR.ui;
  const md = PEAR.md;

  const head = document.querySelector('[data-head]');
  const body = document.querySelector('[data-body]');
  if (!head || !body) return;

  const indexHead = head.innerHTML;
  const indexTitle = document.title;
  let headShowsTopic = false;

  const exampleTag = '<span class="tag-example" title="Sample content. Delete it from the category file.">Example</span>';
  const minutes = (words) => Math.max(1, Math.round(words / 230)) + ' min read';

  // Submit buttons open the on-site form, with the current category preselected.
  function bindSubmit(category) {
    document.querySelectorAll('[data-submit]').forEach((a) => {
      a.href = 'submit.html' + (category ? '?topic=' + encodeURIComponent(category.id) : '');
    });
  }

  // All reflections, newest first, with category buttons that filter the list in place.
  function renderIndex(categories, pieces) {
    const all = [];
    categories.forEach((c, i) => pieces[i].forEach((r) => all.push({ r, c })));
    all.sort((a, b) => (b.r.iso || '').localeCompare(a.r.iso || ''));

    const chip = (id, label, count) =>
      '<button class="chip" type="button" data-filter="' + esc(id) + '" aria-pressed="' + (id ? 'false' : 'true') + '">' +
        esc(label) + ' <span class="chip-count">' + count + '</span></button>';

    const item = ({ r, c }) => {
      const meta = [r.author && 'By ' + esc(r.author), r.date && esc(fmt.short(r.date)), r.pdf ? 'PDF' : minutes(r.words)].filter(Boolean).join(' \u00b7 ');
      const desc = md.plain(r.body);
      return (
        '<li data-cat="' + esc(c.id) + '"><a class="ref-item" href="reflections.html?topic=' + encodeURIComponent(c.id) + '#' + r.slug + '">' +
          '<span class="ref-cat label">' + esc(c.name) + (r.example ? ' ' + exampleTag : '') + '</span>' +
          '<span class="ref-title">' + esc(r.title) + '</span>' +
          '<span class="ref-meta mono">' + meta + '</span>' +
          (desc ? '<span class="ref-desc">' + esc(desc.length > 220 ? desc.slice(0, 217).replace(/\s+\S*$/, '') + '\u2026' : desc) + '</span>' : '') +
        '</a></li>'
      );
    };

    body.innerHTML =
      '<nav class="chips" aria-label="Filter reflections by category">' +
        chip('', 'All', all.length) + categories.map((c, i) => chip(c.id, c.name, pieces[i].length)).join('') +
      '</nav>' +
      '<p class="ref-about" data-ref-about hidden></p>' +
      (all.length
        ? '<ol class="ref-list" data-ref-list>' + all.map(item).join('') + '</ol>'
        : '') +
      '<div class="empty" data-ref-empty' + (all.length ? ' hidden' : '') + '><p>' +
        (all.length ? '' : 'No reflections have been published yet. Members can submit one with the button above.') + '</p></div>';

    const about = body.querySelector('[data-ref-about]');
    const empty = body.querySelector('[data-ref-empty]');
    body.querySelectorAll('[data-filter]').forEach((btn) => btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-filter');
      body.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      let shown = 0;
      body.querySelectorAll('[data-ref-list] > li').forEach((li) => {
        li.hidden = !!id && li.getAttribute('data-cat') !== id;
        if (!li.hidden) shown++;
      });
      const cat = categories.find((c) => c.id === id);
      about.hidden = !cat;
      about.innerHTML = cat
        ? md.inline(md.plain(cat.description)) + ' <a href="reflections.html?topic=' + encodeURIComponent(cat.id) + '">Read all ' + esc(cat.name) + ' pieces in full \u2192</a>'
        : '';
      empty.hidden = shown > 0;
      empty.querySelector('p').textContent = cat
        ? 'No reflections in ' + cat.name + ' yet. Members can submit one with the button above.'
        : 'No reflections have been published yet. Members can submit one with the button above.';
    }));
  }


  function piece(r, category) {
    const byline = [r.author && 'By ' + esc(r.author), r.date && esc(fmt.date(r.date)), r.pdf ? 'PDF' : minutes(r.words)]
      .filter(Boolean).join('<span aria-hidden="true"> \u00b7 </span>');
    // PDF pieces show their short description (if any) above an embedded viewer.
    const content = r.pdf
      ? (r.body.trim() ? '<div class="prose prose-reading piece-summary">' + md.render(r.body) + '</div>' : '') +
        '<iframe class="pdf-frame" src="' + esc(r.pdf.embed) + '" title="' + esc(r.title) + ' (PDF)" loading="lazy" allow="autoplay"></iframe>' +
        '<div class="pdf-actions"><a class="btn btn-ghost btn-sm" href="' + esc(r.pdf.view) + '" target="_blank" rel="noopener">Open the PDF in a new tab \u2197</a></div>'
      : '<div class="prose prose-reading">' + md.render(r.body) + '</div>';
    return (
      '<article class="piece" id="' + r.slug + '">' +
        '<header class="piece-head">' +
          '<p class="label">' + esc(category.name) + (r.example ? ' ' + exampleTag : '') + '</p>' +
          '<h2 class="piece-title">' + esc(r.title) + '</h2>' +
          '<p class="piece-byline">' + byline + '</p>' +
        '</header>' +
        content +
        '<footer class="piece-foot"><a href="#' + r.slug + '" class="mono">Link to this piece</a><a href="#contents" class="mono">Back to contents \u2191</a></footer>' +
      '</article>'
    );
  }

  function renderTopic(category, categories, pieces, settings) {
    document.title = category.name + ' \u00b7 Reflections \u00b7 PEAR Society';
    const list = pieces[categories.indexOf(category)];

    head.innerHTML =
      '<div class="page-head-text">' +
        '<p class="eyebrow"><a href="reflections.html">Reflections</a> <span aria-hidden="true">/</span> ' + esc(category.name) + '</p>' +
        '<h1>' + esc(category.name) + '</h1>' +
        (category.description ? '<p class="lede">' + md.inline(md.plain(category.description)) + '</p>' : '') +
        '<div class="actions">' +
          '<a class="btn btn-primary" data-submit href="#">Submit a reflection</a>' +
          '<a class="btn btn-ghost" href="reflections.html">All categories</a>' +
        '</div>' +
        '<p class="fine">' + (list.length ? plural(list.length, 'published reflection') + '. ' : '') + 'Officers review every submission before it appears here.</p>' +
      '</div>' +
      '<div class="page-sigil">' + sigil(category.id) + '</div>';
    headShowsTopic = true;
    bindSubmit(category);

    const chips =
      '<nav class="chips" aria-label="Reflection categories">' +
      '<a class="chip" href="reflections.html">All <span class="chip-count">' + pieces.reduce((n, l) => n + l.length, 0) + '</span></a>' +
      categories.map((c, i) =>
        '<a class="chip" href="reflections.html?topic=' + encodeURIComponent(c.id) + '"' + (c === category ? ' aria-current="page"' : '') + '>' +
          esc(c.name) + ' <span class="chip-count">' + pieces[i].length + '</span></a>'
      ).join('') +
      '</nav>';

    if (!list.length) {
      body.innerHTML = chips +
        '<div class="empty"><p>No reflections have been published in ' + esc(category.name) + ' yet. Members can submit one with the button above.</p></div>';
      return;
    }

    body.innerHTML = chips +
      '<div class="topic-layout">' +
        '<aside class="toc" id="contents">' +
          '<p class="label">Contents</p>' +
          '<ol>' + list.map((r) =>
            '<li><a href="#' + r.slug + '">' + esc(r.title) + '</a>' +
            '<span class="toc-meta">' + [r.author, r.date && fmt.short(r.date)].filter(Boolean).map(esc).join(' \u00b7 ') + '</span></li>'
          ).join('') + '</ol>' +
        '</aside>' +
        '<div class="pieces">' + list.map((r) => piece(r, category)).join('') + '</div>' +
      '</div>';

    if (location.hash) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }

  // Puts the page header back to the all-categories version after a topic was shown.
  function restoreIndexHead() {
    if (!headShowsTopic) return;
    head.innerHTML = indexHead;
    head.querySelectorAll('[data-sigil]').forEach((el) => { el.innerHTML = sigil(el.getAttribute('data-sigil')); });
    document.title = indexTitle;
    headShowsTopic = false;
  }

  let data = null;
  function loadAll() {
    if (!data) {
      data = Promise.all([PEAR.content.categories(), PEAR.content.settings()]).then(async ([categories, settings]) => ({
        categories,
        settings,
        pieces: await Promise.all(categories.map((c) => PEAR.content.reflections(c.id))),
      }));
    }
    return data;
  }

  // Renders the index (no topic) or one category. Exposed so a single-page
  // preview can switch topics without reloading.
  function render(topicId) {
    return loadAll()
      .then(({ categories, settings, pieces }) => {
        const category = topicId && categories.find((c) => c.id === PEAR.content.slugify(topicId));
        if (category) return renderTopic(category, categories, pieces, settings);

        restoreIndexHead();
        bindSubmit(null);
        renderIndex(categories, pieces);
        if (topicId) body.insertAdjacentHTML('afterbegin', '<div class="empty"><p>There\u2019s no reflection category called \u201c' + esc(topicId) + '\u201d. Here are the ones we have.</p></div>');
      })
      .catch((err) => showError(body, err));
  }

  PEAR.pages = PEAR.pages || {};
  PEAR.pages.reflections = render;
  render(new URLSearchParams(location.search).get('topic'));
})();
