/*
  PEAR Society: content loader.

  This is the only file that knows where content lives. Every page asks for
  data through PEAR.content (settings, officers, speakers, meetings,
  categories, reflections, encounters) and gets back plain objects.

  Most data comes from Markdown files in /content/<chapter>/. Reflections and
  encounters approved through the submission forms come from the club's Google Apps
  Script backend (see backend/SETUP.md), whose address is the "backend"
  setting. To move to a different backend later, change the functions at the
  bottom of this file. Page scripts stay the same.

  File format (the same for every content file):

      ## Entry title
      key: value
      another key: value

      Body text in Markdown.

  Lines before the first ## are file-level settings. <!-- comments --> are ignored.
*/
(function () {
  'use strict';

  const root = document.documentElement;
  const config = {
    // Each chapter gets its own folder in /content. Set data-chapter on <html>
    // to point a page at a different chapter.
    chapter: root.getAttribute('data-chapter') || 'princeton',
    base: 'content',
    timeZone: 'America/New_York',
  };

  /* ---------- Parsing ---------- */

  const FIELD = /^([A-Za-z][A-Za-z0-9 _-]{0,40}):[ \t]*(.*)$/;
  const ENTRY = /^##(?!#)\s*(.+?)\s*#*\s*$/;

  const keyOf = (k) => k.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

  function parse(text) {
    const lines = String(text || '')
      .replace(/^\ufeff/, '')
      .replace(/\r\n?/g, '\n')
      .replace(/<!--[\s\S]*?-->/g, '')
      .split('\n');

    const doc = { fields: {}, entries: [] };
    let entry = null;
    let inFields = false;
    let body = [];

    const finish = () => {
      if (!entry) return;
      while (body.length && !body[body.length - 1].trim()) body.pop();
      entry.body = body.join('\n');
      doc.entries.push(entry);
    };

    for (const line of lines) {
      const heading = ENTRY.exec(line);
      if (heading) {
        finish();
        entry = { title: heading[1], fields: {}, body: '' };
        body = [];
        inFields = true;
        continue;
      }

      if (!entry) {
        const m = FIELD.exec(line.trim());
        if (m) doc.fields[keyOf(m[1])] = m[2].trim();
        continue;
      }

      if (inFields) {
        const m = FIELD.exec(line);
        if (m) { entry.fields[keyOf(m[1])] = m[2].trim(); continue; }
        if (!line.trim()) {
          if (Object.keys(entry.fields).length) inFields = false;
          continue;
        }
        inFields = false;
      }
      body.push(line);
    }
    finish();
    return doc;
  }

  /* ---------- Helpers ---------- */

  const yes = (v) => /^(y|yes|true|1)$/i.test(String(v || '').trim());

  function slugify(s) {
    return String(s)
      .toLowerCase()
      .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/['\u2019]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'entry';
  }

  function uniqueSlugs(items) {
    const seen = new Map();
    for (const item of items) {
      const n = seen.get(item.slug) || 0;
      seen.set(item.slug, n + 1);
      if (n) item.slug += '-' + (n + 1);
    }
    return items;
  }

  // Dates are written as 2026-10-09. They are read as calendar days, never
  // shifted by time zone.
  function parseDate(value) {
    const s = String(value || '').trim();
    if (!s) return null;
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(s);
    return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  const pad = (n) => String(n).padStart(2, '0');
  const isoDay = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

  // Today's date in Princeton, so a talk stays "upcoming" through its whole day.
  function today() {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: config.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date());
    } catch (e) {
      return isoDay(new Date());
    }
  }

  const byDateDesc = (a, b) => (b.iso || '').localeCompare(a.iso || '');
  const byDateAsc = (a, b) => (a.iso || '').localeCompare(b.iso || '');

  function base(entry) {
    const date = parseDate(entry.fields.date);
    return {
      title: entry.title,
      slug: slugify(entry.title),
      fields: entry.fields,
      body: entry.body,
      date,
      iso: date ? isoDay(date) : '',
      example: yes(entry.fields.example),
    };
  }

  const visible = (entry) => !yes(entry.fields.hidden) && !yes(entry.fields.draft);

  /* ---------- Loading ---------- */

  const cache = new Map();

  function url(path) {
    return config.base + '/' + config.chapter + '/' + path;
  }

  function load(path) {
    if (!cache.has(path)) {
      const request = fetch(url(path), { cache: 'no-cache' })
        .then((res) => {
          if (res.status === 404) return '';
          if (!res.ok) throw new Error('Could not load ' + url(path) + ' (HTTP ' + res.status + ')');
          return res.text();
        })
        .then(parse);
      cache.set(path, request);
    }
    return cache.get(path);
  }

  /* ---------- Public API ---------- */

  async function settings() {
    return (await load('settings.md')).fields;
  }

  async function officers() {
    const doc = await load('officers.md');
    return doc.entries.filter(visible).map((e) => ({
      name: e.title,
      slug: slugify(e.title),
      role: e.fields.role || '',
      email: e.fields.email || '',
      classYear: e.fields.class || '',
      titles: (e.fields.titles || '').split(';').map((t) => t.trim()).filter(Boolean),
      photo: e.fields.photo || '',
      bio: e.body,
    }));
  }

  // Each talk is 'upcoming' or 'past' by date. Entries without a date are left off the site.
  async function speakers() {
    const doc = await load('speakers.md');
    const now = today();
    const list = doc.entries.filter(visible).map((e) => {
      const s = base(e);
      const f = e.fields;
      s.name = e.title;
      s.tba = /^(to be announced|tba|tbd)\b/i.test(e.title);
      s.time = f.time || '';
      s.location = f.location || '';
      // Hybrid talks meet in a Princeton classroom and on Zoom; in-person events have no Zoom.
      s.format = /person/i.test(f.format || '') ? 'in-person' : 'hybrid';
      s.formatLabel = s.format === 'in-person' ? 'In person' : 'Hybrid';
      s.formatDetail = s.format === 'in-person' ? 'In person at Princeton' : 'Princeton classroom + Zoom';
      s.talk = f.talk || '';
      // Optional short note shown as a small tag next to the format, e.g. "Live demonstration".
      s.extra = f.extra || '';
      s.affiliation = f.affiliation || '';
      s.theme = f.theme || '';
      s.register = f.register || f.registration || '';
      s.recording = f.recording || '';
      s.website = f.website || '';
      s.photo = f.photo || '';
      s.bio = e.body;
      s.status = !s.iso ? 'undated' : s.iso >= now ? 'upcoming' : 'past';
      return s;
    });
    uniqueSlugs(list);
    return {
      upcoming: list.filter((s) => s.status === 'upcoming').sort(byDateAsc),
      past: list.filter((s) => s.status === 'past').sort(byDateDesc),
    };
  }

  // Newest first. Each entry is numbered in date order (Meeting 1 is the oldest).
  async function meetings() {
    const doc = await load('meetings.md');
    const list = doc.entries.filter(visible).map((e) => {
      const m = base(e);
      m.recordedBy = e.fields.recorded_by || e.fields.scribe || e.fields.author || '';
      m.label = e.fields.label || '';
      return m;
    });
    // Entries with their own label (e.g. "Speaker Event 01") don't use a meeting number.
    let n = 0;
    list.sort(byDateAsc).forEach((m) => { if (!m.label) m.number = ++n; });
    uniqueSlugs(list);
    return list.reverse();
  }

  async function categories() {
    const doc = await load('categories.md');
    return doc.entries.filter(visible).map((e) => ({
      id: slugify(e.fields.id || e.title),
      name: e.title,
      description: e.body,
    }));
  }

  /* ---------- Backend (forms and approved submissions) ---------- */

  async function backendUrl() {
    const url = ((await settings()).backend || '').trim();
    // https only, plus localhost for testing with a stand-in backend.
    return /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/i.test(url) ? url : '';
  }

  // Submissions approved through the forms: 'reflections' or 'encounters'. If
  // the backend is missing or slow, the site carries on with what's in the files.
  const approved = {};
  function approvedSubmissions(kind) {
    if (!approved[kind]) {
      approved[kind] = backendUrl().then((url) => {
        if (!url) return [];
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ctrl && setTimeout(() => ctrl.abort(), 9000);
        return fetch(url + (url.includes('?') ? '&' : '?') + 'action=' + kind, ctrl ? { signal: ctrl.signal } : {})
          .then((res) => res.json())
          .then((data) => (data && data.ok && Array.isArray(data[kind]) ? data[kind] : []))
          .catch((err) => { if (window.console) console.warn('Approved ' + kind + ' unavailable:', err); return []; })
          .finally(() => timer && clearTimeout(timer));
      });
    }
    return approved[kind];
  }

  // Sends a form to the backend. Rejects with err.code = 'no-backend' when the
  // backend isn't set up yet, so forms can offer email instead.
  async function submit(payload) {
    const url = await backendUrl();
    if (!url) { const err = new Error('The form backend is not set up yet.'); err.code = 'no-backend'; throw err; }
    // A plain-text body avoids a CORS preflight, which Apps Script can't answer.
    const res = await fetch(url, { method: 'POST', body: JSON.stringify(payload) });
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
      const err = new Error((data && data.error) || 'The form could not be sent.');
      // The backend answered but said no, as opposed to a dropped connection.
      if (data) err.code = data.error === 'Unknown request.' ? 'no-backend' : 'refused';
      throw err;
    }
    return data;
  }

  // A reflection published as a PDF: a Google Drive link or a file on this site.
  // Returns where to open it and what to show in the page's embedded viewer.
  function pdfLinks(urlOrId) {
    const s = String(urlOrId || '').trim();
    if (!s) return null;
    const drive = /\/d\/([\w-]{20,})/.exec(s) || /[?&]id=([\w-]{20,})/.exec(s) || /^([\w-]{20,})$/.exec(s);
    if (drive) {
      return { view: 'https://drive.google.com/file/d/' + drive[1] + '/view', embed: 'https://drive.google.com/file/d/' + drive[1] + '/preview' };
    }
    return { view: s, embed: s };
  }

  // All published reflections in one category, newest first: pieces in the
  // category's Markdown file plus approved submissions.
  async function reflections(categoryId) {
    const id = slugify(categoryId);
    const [doc, submitted] = await Promise.all([load('reflections/' + id + '.md'), approvedSubmissions('reflections')]);
    const fromFile = doc.entries.filter(visible).map((e) => {
      const r = base(e);
      r.author = e.fields.author || '';
      r.pdf = pdfLinks(e.fields.pdf);
      return r;
    });
    const fromForm = submitted.filter((s) => slugify(s.category || '') === id).map((s) => {
      const date = parseDate(s.date);
      return {
        title: String(s.title || 'Untitled'),
        slug: slugify(s.title || 'untitled'),
        fields: {},
        body: String(s.summary || s.text || ''),
        pdf: pdfLinks(s.fileId),
        date,
        iso: date ? isoDay(date) : '',
        example: false,
        author: String(s.author || ''),
      };
    });
    const list = fromFile.concat(fromForm);
    list.forEach((r) => { r.words = (r.body.match(/\S+/g) || []).length; });
    uniqueSlugs(list.sort(byDateDesc));
    return list;
  }

  // A video on YouTube, Google Drive, or this site.
  function videoLinks(urlOrId) {
    const s = String(urlOrId || '').trim();
    const yt = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/))([\w-]{11})/.exec(s);
    if (yt) return { view: 'https://www.youtube.com/watch?v=' + yt[1], embed: 'https://www.youtube-nocookie.com/embed/' + yt[1] };
    const links = pdfLinks(s); // Drive links work the same way for any file
    return links && links.embed === links.view ? { view: links.view, file: links.view } : links;
  }

  // Published encounters, newest first: encounters.md plus approved uploads.
  async function encounters() {
    const [doc, submitted] = await Promise.all([load('encounters.md'), approvedSubmissions('encounters')]);
    const make = (f, body) => {
      const date = parseDate(f.date);
      const location = String(f.location || '').trim();
      return {
        name: String(f.name || '').trim(),
        location,
        time: String(f.time || '').trim(),
        date,
        iso: date ? isoDay(date) : '',
        body: String(body || ''),
        video: videoLinks(f.video || f.fileId),
        slug: slugify([date ? isoDay(date) : '', location].join(' ')),
      };
    };
    const list = doc.entries.filter(visible).map((e) => make(Object.assign({ location: e.title }, e.fields), e.body))
      .concat(submitted.map((s) => make(s, s.description)))
      .filter((e) => e.video);
    return uniqueSlugs(list.sort(byDateDesc));
  }

  const PEAR = (window.PEAR = window.PEAR || {});
  PEAR.content = {
    config, parse, parseDate, slugify, today,
    settings, officers, speakers, meetings, categories, reflections, encounters, submit,
  };
})();
