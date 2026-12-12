/*
  PEAR Society: Anomalous Encounters.
  encounters.html        -> published videos
  submit-encounter.html  -> upload form

  Videos are sent to the club backend in pieces, which passes them on to a
  private Google Drive folder. They appear here once an officer approves them.
*/
(function () {
  'use strict';
  const { esc, fmt, showError } = PEAR.ui;

  /* ---------- Published videos ---------- */

  // 21:30 -> 9:30 PM. Anything else is shown as written.
  function clock(t) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(t);
    if (!m || +m[1] > 23) return t;
    return ((+m[1] % 12) || 12) + ':' + m[2] + ' ' + (+m[1] < 12 ? 'AM' : 'PM');
  }

  function card(e) {
    const label = 'Video: ' + (e.location || 'encounter');
    const meta = [e.date && fmt.date(e.date), e.time && clock(e.time), e.name || 'Anonymous'].filter(Boolean).map(esc).join(' \u00b7 ');
    return (
      '<li class="encounter" id="' + esc(e.slug) + '">' +
        (e.video.file
          ? '<video class="video-frame" src="' + esc(e.video.file) + '" controls preload="metadata" playsinline aria-label="' + esc(label) + '"></video>'
          : '<iframe class="video-frame" src="' + esc(e.video.embed) + '" title="' + esc(label) + '" loading="lazy" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>') +
        '<div class="encounter-text">' +
          '<h2 class="encounter-title">' + esc(e.location || 'Location not given') + '</h2>' +
          '<p class="encounter-meta mono">' + meta + '</p>' +
          (e.body.trim() ? '<div class="prose">' + PEAR.md.render(e.body) + '</div>' : '') +
        '</div>' +
      '</li>'
    );
  }

  const listEl = document.querySelector('[data-encounters]');
  if (listEl) {
    PEAR.content.encounters()
      .then((list) => {
        listEl.innerHTML = list.length
          ? '<ol class="encounters">' + list.map(card).join('') + '</ol>'
          : '<div class="empty"><p>No encounters have been published yet. If you\u2019ve recorded something you can\u2019t explain, share it with the button above.</p></div>';
      })
      .catch((err) => showError(listEl, err));
  }

  /* ---------- Share a video ---------- */

  const form = document.querySelector('[data-encounter-form]');
  if (!form) return;

  const MAX_MB = 200;
  const TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', avi: 'video/x-msvideo', mkv: 'video/x-matroska', '3gp': 'video/3gpp' };
  const status = form.querySelector('.form-status');
  const fileInput = form.querySelector('#encounter-file');
  const fileLabel = form.querySelector('[data-file-name]');
  const progress = form.querySelector('[data-progress]');
  const doneEl = document.querySelector('[data-encounter-done]');
  const button = form.querySelector('button[type="submit"]');
  const pad = (n) => String(n).padStart(2, '0');
  const now = new Date();
  form.elements.date.max = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  let uploading = false;

  function setStatus(html) {
    status.innerHTML = html;
    status.className = 'form-status' + (html ? ' is-error' : '');
    status.hidden = !html;
  }

  function videoType(file) {
    if (!file) return '';
    const ext = (/\.([a-z0-9]+)$/i.exec(file.name) || [])[1] || '';
    if (/^video\/[\w.+-]+$/.test(file.type)) return file.type;
    return file.type ? '' : TYPES[ext.toLowerCase()] || '';
  }

  const size = (bytes) => {
    const mb = bytes / 1048576;
    return mb < 1 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : mb.toFixed(mb < 10 ? 1 : 0) + ' MB';
  };

  function fileProblem(file) {
    if (!videoType(file)) return 'Please attach a video.';
    if (file.size > MAX_MB * 1048576) return 'That video is over ' + MAX_MB + ' MB. Please trim it or send a smaller version.';
    return '';
  }

  function showFile() {
    const file = fileInput.files[0];
    fileLabel.textContent = file ? file.name + ' \u00b7 ' + size(file.size) : 'No file chosen';
    setStatus(file ? esc(fileProblem(file)) : '');
  }
  fileInput.addEventListener('change', showFile);

  const drop = form.querySelector('.upload');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!uploading && e.dataTransfer && e.dataTransfer.files.length) { fileInput.files = e.dataTransfer.files; showFile(); }
  });

  window.addEventListener('beforeunload', (e) => { if (uploading) { e.preventDefault(); e.returnValue = ''; } });

  function showProgress(sent, total) {
    const pct = Math.min(100, Math.round((sent / total) * 100));
    progress.hidden = false;
    progress.querySelector('progress').value = pct;
    progress.querySelector('[data-progress-text]').textContent = pct + '% of ' + size(total) + ' uploaded. Keep this page open.';
  }

  const readBase64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => { const err = new Error('Your video could not be read'); err.code = 'refused'; reject(err); };
    reader.readAsDataURL(blob);
  });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Sends the video piece by piece. After a failed piece it asks how much
  // arrived and carries on from there, up to four tries in a row.
  async function upload(file, details) {
    const start = await PEAR.content.submit(Object.assign({ type: 'encounter-start' }, details));
    if (!start.uploadId) return; // the hidden spam field was filled in
    let offset = 0;
    let failures = 0; // in a row, without getting any further
    let resync = false;
    showProgress(0, file.size);
    for (;;) {
      try {
        const res = resync
          ? await PEAR.content.submit({ type: 'encounter-status', uploadId: start.uploadId })
          : await PEAR.content.submit({
            type: 'encounter-chunk', uploadId: start.uploadId, offset,
            data: await readBase64(file.slice(offset, offset + start.chunkSize)),
          });
        if (res.done) { showProgress(file.size, file.size); return; }
        // A piece Drive didn't keep is the same as a failed one.
        if (!resync && !(res.received > offset)) throw new Error('The upload stalled');
        if (res.received > offset) failures = 0;
        offset = res.received;
        resync = false;
        showProgress(offset, file.size);
      } catch (err) {
        if (++failures > 4 || err.code === 'no-backend' || /expired|look like a video|could not be read/.test(err.message)) throw err;
        resync = true;
        await wait(1500 * failures);
      }
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (uploading) return;
    const value = (f) => form.elements[f].value.trim();
    const missing = ['description', 'location', 'date', 'time'].find((f) => !value(f));
    if (missing) {
      setStatus('Please fill in the description, location, date, and time.');
      form.elements[missing].focus();
      return;
    }
    if (value('date') > form.elements.date.max) { setStatus('That date is in the future.'); form.elements.date.focus(); return; }
    const file = fileInput.files[0];
    const problem = fileProblem(file);
    if (problem) { setStatus(esc(problem)); fileInput.focus(); return; }
    if (!form.elements.agree.checked) {
      setStatus('Please confirm you can share this video and are happy for it to be published.');
      form.elements.agree.focus();
      return;
    }

    setStatus('');
    uploading = true;
    button.disabled = true;
    fileInput.disabled = true;
    button.textContent = 'Uploading\u2026';
    try {
      await upload(file, {
        name: value('name'), description: value('description'), location: value('location'),
        date: value('date'), time: value('time').slice(0, 5),
        fileName: file.name, fileType: videoType(file), fileSize: file.size,
        website: form.elements.website.value,
      });
      doneEl.innerHTML =
        '<p class="eyebrow">Submitted</p>' +
        '<h2>Thank you.</h2>' +
        '<p class="lede">Your video is with the officers. Once it\u2019s approved, it will appear on the <a href="encounters.html">Anomalous Encounters</a> page automatically.</p>';
      form.hidden = true;
      doneEl.hidden = false;
      doneEl.scrollIntoView({ block: 'start' });
    } catch (err) {
      const to = await PEAR.content.settings().then((s) => s.contact_email || '', () => '');
      const message = err.code === 'no-backend' ? 'Video uploads aren\u2019t switched on yet'
        : err.code === 'refused' ? err.message.replace(/\.$/, '') : 'The upload was interrupted. Check your connection and try again';
      setStatus(esc(message) + '.' + (to ? ' You can also email <a href="mailto:' + esc(to) + '">' + esc(to) + '</a> with a link to your video and these details.' : ''));
      progress.hidden = true;
    } finally {
      uploading = false;
      button.disabled = false;
      fileInput.disabled = false;
      button.textContent = 'Send for review';
    }
  });
})();
