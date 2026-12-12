/*
  Preview only (not part of the real site): turns the separate pages into one
  page with hash routes (#home, #speakers, #log, #reflections,
  #reflections-<id>, #submit, #submit-<id>, #history) so the site can be
  shared as a single-page Claude preview.
*/
(function () {
  'use strict';

  const views = {};
  document.querySelectorAll('[data-view]').forEach((v) => { views[v.getAttribute('data-view')] = v; });
  const FILE_TO_VIEW = { index: 'home', speakers: 'speakers', log: 'log', reflections: 'reflections', submit: 'submit', history: 'history' };
  const NAV_FOR = { submit: 'reflections' };
  const TOPICAL = { reflections: true, submit: true };
  const TITLES = {
    home: 'PEAR Society',
    speakers: 'Speakers \u00b7 PEAR Society',
    log: 'Meeting Log \u00b7 PEAR Society',
    reflections: 'Reflections \u00b7 PEAR Society',
    submit: 'Submit a Reflection \u00b7 PEAR Society',
    history: 'History \u00b7 PEAR Society',
  };
  let current = '';

  const tokenFor = (view, topic) => (TOPICAL[view] && topic ? view + '-' + topic : view);

  function parseToken(t) {
    if (!t) return { view: 'home' };
    if (views[t]) return { view: t };
    const m = /^(reflections|submit)-([a-z0-9-]+)$/.exec(t);
    return m ? { view: m[1], topic: m[2] } : null;
  }

  function activeView() {
    return views[document.body.getAttribute('data-page')] || views.home;
  }

  function scrollToId(id) {
    const esc = window.CSS && CSS.escape ? CSS.escape(id) : id;
    const el = id === 'main'
      ? document.getElementById('main')
      : activeView().querySelector('#' + esc) || document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'start' });
  }

  function go(view, topic, anchor, fromHash) {
    Object.keys(views).forEach((k) => { views[k].hidden = k !== view; });
    document.body.setAttribute('data-page', view);
    const navView = NAV_FOR[view] || view;
    document.querySelectorAll('.nav a').forEach((a) => {
      const file = (a.getAttribute('href') || '').replace(/\.html.*$/, '');
      if (FILE_TO_VIEW[file] === navView) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    const token = tokenFor(view, topic);
    if (token !== current) {
      current = token;
      if (!fromHash) { try { location.hash = token; } catch (e) { /* ignore */ } }
    }

    const pages = (window.PEAR && PEAR.pages) || {};
    let ready = null;
    if (view === 'reflections' && pages.reflections) ready = pages.reflections(topic || null);
    if (view === 'submit' && pages.submit) pages.submit(topic || '');
    Promise.resolve(ready).then(() => {
      if (!(view === 'reflections' && topic)) document.title = TITLES[view];
      if (anchor) scrollToId(anchor);
      else window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    const page = /^(?:\.\/)?(index|speakers|log|reflections|submit|history)\.html(?:\?topic=([^#]+))?(?:#(.+))?$/.exec(href);
    if (page) {
      e.preventDefault();
      go(FILE_TO_VIEW[page[1]], page[2] && decodeURIComponent(page[2]), page[3]);
    } else if (href.charAt(0) === '#' && href.length > 1) {
      e.preventDefault();
      scrollToId(decodeURIComponent(href.slice(1)));
    }
  });

  window.addEventListener('hashchange', () => {
    const t = location.hash.slice(1);
    if (t === current) return;
    const r = parseToken(t);
    if (r) go(r.view, r.topic, null, true);
  });

  const start = parseToken(location.hash.slice(1)) || { view: 'home' };
  go(start.view, start.topic, null, true);
})();
