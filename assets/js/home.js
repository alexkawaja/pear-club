/* PEAR Society: home page. Fills the next-talk bar, the upcoming talks list, and the officers. */
(function () {
  'use strict';
  const { esc, fmt, monogram, showError } = PEAR.ui;
  const md = PEAR.md;

  function registerButton(talk, className) {
    return talk.register
      ? '<a class="btn ' + className + '" href="' + esc(talk.register) + '" target="_blank" rel="noopener">Register</a>'
      : '<button class="btn ' + className + '" type="button" data-register="' + esc(talk.slug) + '">Register</button>';
  }

  function firstSentence(text) {
    const plain = md.plain(text);
    // A sentence ends at . ! or ? followed by a capitalized word, so "U.S. government" stays whole.
    // A period after an initial or a title ("Paul H. Smith", "U.S. Army", "Dr. Smith") does not end it.
    const stop = /[.!?]\s+(?=[A-Z])/g;
    const abbrev = /(?:\b[A-Z]|\b(?:Dr|Mr|Mrs|Ms|Prof|Gen|Col|Lt|Sgt|Rev|St|Jr|Sr|vs))$/;
    let m;
    while ((m = stop.exec(plain))) {
      if (plain[m.index] === '.' && abbrev.test(plain.slice(0, m.index))) continue;
      return plain.slice(0, m.index + 1);
    }
    return plain;
  }

  /* ---------- Next talk and upcoming list ---------- */

  const next = document.querySelector('[data-next-talk]');
  const list = document.querySelector('[data-upcoming-list]');

  const talksReady = PEAR.content.speakers()
    .then(({ upcoming }) => {
      const talk = upcoming[0];
      if (!talk) {
        next.innerHTML =
          '<span class="label next-label">Next talk</span>' +
          '<p class="next-what"><strong>No talk on the calendar yet.</strong> <span>New dates are posted on the speakers page.</span></p>' +
          '<a class="btn btn-ghost btn-sm" href="speakers.html">All speakers</a>';
        list.closest('section').hidden = true;
        return;
      }

      const d = talk.date;
      const when = [fmt.long(d), talk.time, talk.formatLabel].filter(Boolean).join(' \u00b7 ');
      next.innerHTML =
        '<span class="label next-label"><span class="pulse" aria-hidden="true"></span>Next talk</span>' +
        '<time class="next-date" datetime="' + talk.iso + '"><span class="next-day">' + d.getDate() + '</span>' +
          '<span class="next-month">' + esc(fmt.mon(d)) + '<br>' + esc(fmt.dow(d)) + '</span></time>' +
        '<p class="next-what"><strong>' + esc(talk.name) + '</strong>' +
          (talk.talk ? ' <span>' + esc(talk.talk) + '</span>' : '') +
          '<span class="next-when mono">' + esc(when) + '</span></p>' +
        registerButton(talk, 'btn-primary btn-sm');

      list.innerHTML = upcoming.slice(0, 8).map((t) =>
        '<li class="sched">' +
          '<time class="sched-date" datetime="' + t.iso + '">' +
            '<span class="sched-day">' + t.date.getDate() + '</span>' +
            '<span class="sched-mon">' + esc(fmt.mon(t.date)) + '<br>' + esc(fmt.dow(t.date)) + '</span>' +
          '</time>' +
          '<div class="sched-main">' +
            '<a class="sched-name" href="speakers.html#' + t.slug + '">' + esc(t.name) + '</a>' +
            '<p class="sched-bio">' + esc(t.talk || firstSentence(t.bio)) + '</p>' +
          '</div>' +
          '<p class="sched-time mono">' + esc(t.time || '') + '<span class="format-tag is-' + t.format + '">' + esc(t.formatLabel) + '</span>' +
            (t.extra ? '<span class="format-tag is-extra">' + esc(t.extra) + '</span>' : '') + '</p>' +
          '<div class="sched-cta">' + registerButton(t, 'btn-ghost btn-sm') + '</div>' +
        '</li>'
      ).join('');
    })
    .catch((err) => showError(next, err));

  /* ---------- Officers and about-me profiles ---------- */

  const officersEl = document.querySelector('[data-officers]');
  const profilesEl = document.querySelector('[data-profiles]');

  function profile(o) {
    const first = o.name.split(/\s+/)[0];
    const paragraphs = o.bio.split(/\n\s*\n/).filter((p) => p.trim());
    const shown = paragraphs.length > 3 ? paragraphs.slice(0, 2) : paragraphs;
    const rest = paragraphs.length > 3 ? paragraphs.slice(2) : [];
    const id = 'about-' + o.slug;
    return (
      '<article class="profile" id="' + id + '">' +
        '<div class="profile-side">' +
          (o.photo ? '<img class="profile-photo" src="' + esc(o.photo) + '" alt="' + esc(o.name) + '" loading="lazy">' : monogram(o.name, 'lg')) +
          '<div class="profile-id">' +
            '<p class="profile-name">' + esc(o.name) + '</p>' +
            '<ul class="profile-titles">' +
              [o.classYear].concat(o.titles).filter(Boolean).map((t) => '<li>' + esc(t) + '</li>').join('') +
            '</ul>' +
            (o.email ? '<a class="officer-email mono" href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a>' : '') +
          '</div>' +
        '</div>' +
        '<div class="profile-main">' +
          '<p class="eyebrow">From our ' + esc(o.role.toLowerCase() || 'officers') + '</p>' +
          '<h3 class="profile-heading">About ' + esc(first) + '</h3>' +
          '<div class="prose profile-bio">' + md.render(shown.join('\n\n')) + '</div>' +
          (rest.length
            ? '<div class="prose profile-bio" id="' + id + '-more" hidden>' + md.render(rest.join('\n\n')) + '</div>' +
              '<button class="btn btn-ghost btn-sm" type="button" data-expand="' + id + '-more" aria-expanded="false" aria-controls="' + id + '-more">Read the rest</button>'
            : '') +
        '</div>' +
      '</article>'
    );
  }

  const officersReady = PEAR.content.officers()
    .then((officers) => {
      officersEl.innerHTML = officers.map((o) =>
        '<li class="officer">' +
          (o.photo ? '<img class="avatar" src="' + esc(o.photo) + '" alt="" loading="lazy">' : monogram(o.name)) +
          '<div class="officer-text">' +
            '<p class="officer-name">' + esc(o.name) + '</p>' +
            '<p class="label">' + esc(o.role) + '</p>' +
            (o.email ? '<a class="officer-email mono" href="mailto:' + esc(o.email) + '">' + esc(o.email) + '</a>' : '') +
            (o.bio ? '<a class="more" href="#about-' + o.slug + '">About ' + esc(o.name.split(/\s+/)[0]) + ' \u2193</a>' : '') +
          '</div>' +
        '</li>'
      ).join('');
      profilesEl.innerHTML = officers.filter((o) => o.bio.trim()).map(profile).join('');
    })
    .catch((err) => showError(officersEl, err));

  // Links like index.html#about-charlie-vaksman arrive before that section
  // exists, so jump to it once everything above it has rendered.
  Promise.all([talksReady, officersReady]).then(() => {
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-expand]');
    if (!btn) return;
    const more = document.getElementById(btn.getAttribute('data-expand'));
    const open = more.hidden;
    more.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Show less' : 'Read the rest';
    if (!open) btn.closest('.profile').scrollIntoView({ block: 'start' });
  });
})();
