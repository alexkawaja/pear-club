/*
  PEAR Society: shared layout and helpers.

  Loaded (without defer) at the top of <body> on every page so the header
  appears with the first paint. Also renders the footer, the theme toggle,
  starfields, sigils, and copy buttons, and exposes small helpers as PEAR.ui.

  To add a page to the navigation, add a line to NAV below.
*/
(function () {
  'use strict';

  const PEAR = (window.PEAR = window.PEAR || {});
  const page = (document.body && document.body.getAttribute('data-page')) || '';

  // short: the label used on phones, where space is tight.
  const NAV = [
    { id: 'home', href: 'index.html', label: 'Home' },
    { id: 'speakers', href: 'speakers.html', label: 'Speakers' },
    { id: 'log', href: 'log.html', label: 'Meeting Log', short: 'Log' },
    { id: 'reflections', href: 'reflections.html', label: 'Reflections' },
    { id: 'encounters', href: 'encounters.html', label: 'Anomalous Encounters', short: 'Encounters' },
    { id: 'history', href: 'history.html', label: 'History' },
  ];

  /* ---------- Small helpers ---------- */

  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

  const fmt = {
    long: (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    date: (d) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    short: (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    dow: (d) => d.toLocaleDateString('en-US', { weekday: 'short' }),
    mon: (d) => d.toLocaleDateString('en-US', { month: 'short' }),
  };

  function initials(name) {
    const parts = String(name).replace(/[^\p{L}\s'-]/gu, ' ').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '\u00b7';
    const first = parts[0][0];
    const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (first + last).toUpperCase();
  }

  function monogram(name, extra) {
    return '<span class="monogram' + (extra ? ' ' + extra : '') + '" aria-hidden="true">' + esc(initials(name)) + '</span>';
  }

  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

  /* ---------- Sigils ----------
     Each category (and each page) gets its own geometric emblem, drawn from
     its name. New categories get one automatically. */

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function seeded(seed) {
    let a = seed || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sigil(seed, className) {
    const rnd = seeded(hash(String(seed)));
    const c = 50, R = 46, r = 33;
    const n = 3 + Math.floor(rnd() * 6);
    const rot = -Math.PI / 2 + Math.floor(rnd() * 4) * (Math.PI / (2 * n));
    const f = (v) => v.toFixed(2);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i * 2 * Math.PI) / n;
      pts.push([c + r * Math.cos(a), c + r * Math.sin(a)]);
    }
    const inner = r * Math.cos(Math.PI / n);
    const s = [];
    s.push('<svg class="sigil' + (className ? ' ' + className : '') + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">');
    s.push('<g fill="none" stroke="currentColor" stroke-width="1" vector-effect="non-scaling-stroke">');
    s.push('<circle cx="50" cy="50" r="' + R + '" vector-effect="non-scaling-stroke"/>');
    s.push('<circle cx="50" cy="50" r="' + (R - 4) + '" stroke-dasharray="1 3" opacity=".6" vector-effect="non-scaling-stroke"/>');
    s.push('<polygon points="' + pts.map((p) => f(p[0]) + ',' + f(p[1])).join(' ') + '" vector-effect="non-scaling-stroke"/>');
    s.push('<circle cx="50" cy="50" r="' + f(inner) + '" vector-effect="non-scaling-stroke"/>');
    if (rnd() > 0.4) {
      for (let i = 0; i < n; i += 2) s.push('<line x1="50" y1="50" x2="' + f(pts[i][0]) + '" y2="' + f(pts[i][1]) + '" opacity=".55" vector-effect="non-scaling-stroke"/>');
    } else {
      s.push('<circle cx="50" cy="50" r="' + f(inner * 0.45) + '" vector-effect="non-scaling-stroke"/>');
    }
    s.push('</g>');
    s.push('<g class="sigil-dots">');
    for (const p of pts) s.push('<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="1.6"/>');
    s.push('</g>');
    const a1 = rnd() * Math.PI * 2;
    const a2 = a1 + Math.PI * (0.6 + rnd() * 0.8);
    s.push('<circle class="sigil-planet" cx="' + f(c + R * Math.cos(a1)) + '" cy="' + f(c + R * Math.sin(a1)) + '" r="3.2"/>');
    s.push('<circle class="sigil-moon" cx="' + f(c + R * Math.cos(a2)) + '" cy="' + f(c + R * Math.sin(a2)) + '" r="2.2"/>');
    s.push('<circle class="sigil-core" cx="50" cy="50" r="1.8"/>');
    s.push('</svg>');
    return s.join('');
  }

  /* ---------- Theme ----------
     Night is the default. The choice is remembered per browser. */

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('pear-theme', theme); } catch (e) { /* private mode */ }
    syncToggle();
  }

  function syncToggle() {
    const btn = document.querySelector('[data-theme-toggle]');
    if (!btn) return;
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    btn.setAttribute('aria-label', 'Switch to ' + next + ' theme');
    btn.setAttribute('title', 'Switch to ' + next + ' theme');
  }

  // Anything drawn on a canvas listens for this and repaints.
  new MutationObserver(() => {
    syncToggle();
    document.dispatchEvent(new CustomEvent('pear:theme', { detail: currentTheme() }));
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- Header (rendered immediately) ---------- */

  const navLinks = NAV.map((item) =>
    '<a href="' + item.href + '"' + (item.id === page ? ' aria-current="page"' : '') + '>' +
      (item.short ? '<span class="nav-long">' + item.label + '</span><span class="nav-short">' + item.short + '</span>' : item.label) +
    '</a>'
  ).join('');

  const header =
    '<a class="skip-link" href="#main">Skip to content</a>' +
    '<header class="site-header">' +
      '<div class="wrap header-inner">' +
        '<a class="brand" href="index.html" aria-label="PEAR Society home">' +
          '<img src="assets/img/logo-mark.webp" width="80" height="80" alt="">' +
          '<span class="brand-text"><span class="brand-name">PEAR Society</span><span class="brand-sub">Princeton</span></span>' +
        '</a>' +
        '<nav class="nav" aria-label="Main">' + navLinks + '</nav>' +
        '<button class="theme-toggle" type="button" data-theme-toggle>' +
          '<svg class="icon-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.5"/><g stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>' +
          '<svg class="icon-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>' +
        '</button>' +
      '</div>' +
    '</header>';

  // Normally this script sits at the top of <body>, so the header is inserted
  // right before it. If it ends up in <head>, wait for the body instead.
  const script = document.currentScript;
  if (script && script.parentNode === document.body) {
    script.insertAdjacentHTML('beforebegin', header);
    syncToggle();
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      document.body.insertAdjacentHTML('afterbegin', header);
      syncToggle();
    });
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-theme-toggle]')) setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
  });

  /* ---------- Copy buttons ---------- */

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    const text = btn.getAttribute('data-copy');
    const done = () => {
      const label = btn.textContent;
      btn.textContent = 'Copied';
      btn.classList.add('is-done');
      setTimeout(() => { btn.textContent = label; btn.classList.remove('is-done'); }, 1600);
    };
    const fallback = () => {
      const target = btn.parentElement && btn.parentElement.querySelector('[data-copy-text]');
      if (!target) return;
      const range = document.createRange();
      range.selectNodeContents(target);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  });

  function emailRow(person) {
    return (
      '<li class="contact">' +
        '<div class="contact-who"><span class="contact-name">' + esc(person.name) + '</span>' +
        (person.role ? '<span class="label">' + esc(person.role) + '</span>' : '') + '</div>' +
        '<div class="contact-email">' +
          '<a class="mono" href="mailto:' + esc(person.email) + '" data-copy-text>' + esc(person.email) + '</a>' +
          '<button class="copy-btn" type="button" data-copy="' + esc(person.email) + '">Copy</button>' +
        '</div>' +
      '</li>'
    );
  }

  /* ---------- Starfield ---------- */

  function paintStars(canvas) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const styles = getComputedStyle(canvas);
    const star = styles.getPropertyValue('--star').trim() || '239, 230, 214';
    const ember = styles.getPropertyValue('--ember').trim() || '#ff7a29';
    const rnd = seeded(hash(canvas.getAttribute('data-seed') || 'pear'));
    const count = Math.round((rect.width * rect.height) / 2600);

    for (let i = 0; i < count; i++) {
      const x = rnd() * rect.width;
      const y = rnd() * rect.height;
      const size = Math.pow(rnd(), 3) * 1.5 + 0.3;
      ctx.fillStyle = 'rgba(' + star + ',' + (0.12 + rnd() * 0.5).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    // A handful of brighter stars with a faint cross glint.
    for (let i = 0; i < Math.max(3, count / 90); i++) {
      const x = rnd() * rect.width;
      const y = rnd() * rect.height;
      const len = 4 + rnd() * 7;
      ctx.strokeStyle = rnd() > 0.6 ? ember : 'rgba(' + star + ',.75)';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(' + star + ',.95)';
      ctx.beginPath();
      ctx.arc(x, y, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function initStarfields() {
    const canvases = document.querySelectorAll('canvas.starfield');
    if (!canvases.length) return;
    const paintAll = () => canvases.forEach(paintStars);
    paintAll();
    if ('ResizeObserver' in window) {
      let frame = 0;
      const ro = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paintAll); });
      canvases.forEach((c) => ro.observe(c));
    }
    document.addEventListener('pear:theme', paintAll);
  }

  /* ---------- Settings-driven links ----------
     <a data-setting="mailing_list"> gets its href from settings.md, or is
     hidden when that setting is blank. */

  function bindSettings(settings) {
    document.querySelectorAll('[data-setting]').forEach((el) => {
      const value = settings[el.getAttribute('data-setting')];
      if (value) {
        el.setAttribute('href', value);
        if (/^https?:/i.test(value)) { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener'); }
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
  }

  /* ---------- Footer ---------- */

  function renderFooter(settings, officers) {
    const footer = document.getElementById('site-footer');
    if (!footer) return;
    const contacts = officers.filter((o) => o.email);
    const links = [
      settings.mailing_list && '<a href="' + esc(settings.mailing_list) + '" target="_blank" rel="noopener">Join the mailing list</a>',
      settings.youtube && '<a href="' + esc(settings.youtube) + '" target="_blank" rel="noopener">YouTube: talk recordings</a>',
      settings.instagram && '<a href="' + esc(settings.instagram) + '" target="_blank" rel="noopener">Instagram</a>',
    ].filter(Boolean);
    const year = new Date().getFullYear();
    const since = settings.founded && +settings.founded < year ? settings.founded + '\u2013' : '';

    footer.innerHTML =
      '<div class="wrap footer-grid">' +
        '<div class="footer-brand">' +
          '<img src="assets/img/logo-mark.webp" width="80" height="80" alt="">' +
          '<div><p class="footer-name">PEAR Society</p><p class="footer-tag">Princeton Exploration of Anomalous Reality</p></div>' +
        '</div>' +
        '<nav class="footer-col" aria-label="Footer">' +
          '<p class="label">Pages</p>' +
          NAV.map((n) => '<a href="' + n.href + '">' + n.label + '</a>').join('') +
        '</nav>' +
        '<div class="footer-col">' +
          '<p class="label">Contact</p>' +
          contacts.map((o) => '<a class="mono" href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a>').join('') +
          links.join('') +
        '</div>' +
      '</div>' +
      '<div class="wrap footer-fine">' +
        '<p>PEAR Society is an officially recognized student organization at ' + esc(settings.university || 'Princeton University') +
        '. Views expressed by speakers and members are their own. Named for and inspired by the Princeton Engineering Anomalies Research laboratory (1979\u20132007).</p>' +
        '<p class="mono">\u00a9 ' + since + year + ' PEAR Society</p>' +
      '</div>';
  }

  /* ---------- Errors ---------- */

  function showError(target, err) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    const local = location.protocol === 'file:';
    el.innerHTML =
      '<div class="empty is-error" role="alert"><p class="label">Content didn\u2019t load</p><p>' +
      (local
        ? 'This page reads its content from files, which browsers block when a page is opened straight from disk. Run a local server instead (see README.md).'
        : 'Something went wrong loading this section. Refresh the page to try again. If it keeps happening, check the content file for a typo.') +
      '</p></div>';
    if (window.console) console.error(err);
  }

  /* ---------- Boot ---------- */

  document.addEventListener('DOMContentLoaded', () => {
    initStarfields();
    document.querySelectorAll('[data-sigil]').forEach((el) => { el.innerHTML = sigil(el.getAttribute('data-sigil')); });

    if (!PEAR.content) return;
    Promise.all([PEAR.content.settings(), PEAR.content.officers()])
      .then(([settings, officers]) => {
        bindSettings(settings);
        renderFooter(settings, officers);
        document.querySelectorAll('[data-contacts]').forEach((el) => {
          el.innerHTML = officers.filter((o) => o.email).map(emailRow).join('');
        });
      })
      .catch((err) => { if (window.console) console.error(err); });
  });

  PEAR.ui = { esc, fmt, initials, monogram, sigil, plural, showError, seeded, hash };
})();
