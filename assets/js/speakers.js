/* PEAR Society: speakers page. Sorts speakers.md into upcoming and past talks. */
(function () {
  'use strict';
  const { esc, fmt, monogram, plural, showError } = PEAR.ui;
  const md = PEAR.md;

  const upcomingEl = document.querySelector('[data-upcoming]');
  const pastEl = document.querySelector('[data-past]');
  const countEl = (name) => document.querySelector('[data-count="' + name + '"]');

  const exampleTag = '<span class="tag-example" title="Sample content. Delete it from the content file.">Example</span>';

  function avatar(s, size) {
    if (s.photo) return '<img class="avatar ' + (size || '') + '" src="' + esc(s.photo) + '" alt="" loading="lazy">';
    if (s.tba) return '<span class="monogram ' + (size || '') + ' is-tba" aria-hidden="true">?</span>';
    return monogram(s.name, size);
  }

  function upcomingCard(s, i, settings) {
    const d = s.date;
    const meta = [
      '<li><span class="label">Time</span>' + esc(s.time || 'To be announced') + '</li>',
      '<li><span class="label">Format</span>' + esc(s.formatDetail) + '</li>',
      s.location ? '<li><span class="label">Where</span>' + esc(s.location) + '</li>' : '',
    ].join('');

    const button = s.register
      ? '<a class="btn btn-primary" href="' + esc(s.register) + '" target="_blank" rel="noopener">Register to attend</a>'
      : '<button class="btn btn-primary" type="button" data-register="' + esc(s.slug) + '">Register to attend</button>';
    const cta = button + '<p class="fine">' + (s.format === 'in-person'
      ? 'An in-person event at Princeton. Register and we\u2019ll email you the room details.'
      : 'Join us in the room at Princeton, or on Zoom from anywhere. We email the Zoom link to registered guests; it\u2019s never posted publicly.') + '</p>';

    return (
      '<article class="talk' + (i === 0 ? ' is-next' : '') + '" id="' + s.slug + '">' +
        '<time class="datebox" datetime="' + s.iso + '">' +
          '<span class="datebox-dow">' + esc(fmt.dow(d)) + '</span>' +
          '<span class="datebox-day">' + d.getDate() + '</span>' +
          '<span class="datebox-mon">' + esc(fmt.mon(d)) + ' ' + d.getFullYear() + '</span>' +
        '</time>' +
        '<div class="talk-main">' +
          '<p class="talk-tags">' + (i === 0 ? '<span class="eyebrow">Next talk</span>' : '') +
            '<span class="format-tag is-' + s.format + '">' + esc(s.formatLabel) + '</span>' +
            (s.extra ? '<span class="format-tag is-extra">' + esc(s.extra) + '</span>' : '') + '</p>' +
          '<div class="talk-who">' + avatar(s) +
            '<div><h3 class="talk-name">' + esc(s.name) + (s.example ? ' ' + exampleTag : '') + '</h3>' +
            (s.affiliation ? '<p class="talk-aff">' + esc(s.affiliation) + '</p>' : '') + '</div>' +
          '</div>' +
          (s.talk ? '<p class="talk-title">' + md.inline(s.talk) + '</p>' : '') +
          (s.bio ? '<div class="prose talk-bio">' + md.render(s.bio) + '</div>' : '') +
          (s.website ? '<p><a class="more" href="' + esc(s.website) + '" target="_blank" rel="noopener">Speaker website \u2197</a></p>' : '') +
          '<ul class="talk-meta">' + meta + '</ul>' +
        '</div>' +
        '<div class="talk-cta">' + cta + '</div>' +
      '</article>'
    );
  }

  function pastRow(s, settings) {
    const link = s.recording
      ? '<a class="btn btn-ghost btn-sm" href="' + esc(s.recording) + '" target="_blank" rel="noopener">Watch the recording \u2197</a>'
      : '<span class="fine">Recording coming soon</span>';
    return (
      '<li class="past" id="' + s.slug + '">' +
        '<time class="past-date mono" datetime="' + s.iso + '">' + esc(fmt.short(s.date)) + '</time>' +
        '<div class="past-main">' +
          '<p class="past-name">' + esc(s.name) + (s.example ? ' ' + exampleTag : '') + '</p>' +
          (s.talk ? '<p class="past-talk">' + md.inline(s.talk) + '</p>' : s.affiliation ? '<p class="past-talk">' + esc(s.affiliation) + '</p>' : '') +
        '</div>' +
        '<div class="past-link">' + link + '</div>' +
      '</li>'
    );
  }

  Promise.all([PEAR.content.speakers(), PEAR.content.settings()])
    .then(([{ upcoming, past }, settings]) => {
      countEl('upcoming').textContent = upcoming.length ? plural(upcoming.length, 'talk') : '';
      countEl('past').textContent = past.length ? plural(past.length, 'talk') : '';

      upcomingEl.innerHTML = upcoming.length
        ? upcoming.map((s, i) => upcomingCard(s, i, settings)).join('')
        : '<div class="empty"><p>No talks are scheduled right now. New talks are posted here as soon as their dates are set.</p></div>';


      const channel = settings.youtube
        ? '<a class="youtube-card" href="' + esc(settings.youtube) + '" target="_blank" rel="noopener">' +
            '<span class="youtube-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 8.5v7l6-3.5-6-3.5Z" fill="currentColor"/></svg></span>' +
            '<span><strong>Full-length recordings on YouTube</strong><span class="fine">Every talk is posted in full on our channel' +
              ((settings.youtube.match(/@[\w.-]+/) || [''])[0] ? ', ' + esc(settings.youtube.match(/@[\w.-]+/)[0]) : '') + '.</span></span>' +
            '<span class="youtube-go" aria-hidden="true">\u2197</span>' +
          '</a>'
        : '';
      pastEl.innerHTML = channel + (past.length
        ? '<ol class="past-list">' + past.map((s) => pastRow(s, settings)).join('') + '</ol>'
        : '<div class="empty"><p>Recordings appear here after each talk.</p></div>');

      if (location.hash) {
        const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    })
    .catch((err) => showError(upcomingEl, err));
})();
