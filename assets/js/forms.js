/*
  PEAR Society: forms.

  Register to attend: any element with data-register opens a short form
  (name, email, talk). data-register="<speaker-slug>" preselects that talk.
  The form is sent to the club backend, which emails the officers.

  Submit a reflection: the form on submit.html. Members upload a PDF, which
  goes to the officers for approval and appears on the site once approved.

  Until the backend is set up (backend/SETUP.md), both forms offer email.
*/
(function () {
  'use strict';
  const { esc, fmt } = PEAR.ui;

  const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

  function contactEmail() {
    return PEAR.content.settings().then((s) => s.contact_email || '');
  }

  function setStatus(el, html, kind) {
    el.innerHTML = html;
    el.className = 'form-status' + (kind ? ' is-' + kind : '');
    el.hidden = !html;
  }

  /* ---------- Register to attend ---------- */

  let dialog = null;
  let talks = [];

  function talkLabel(t) {
    return [t.name, t.date && fmt.dow(t.date) + ', ' + fmt.mon(t.date) + ' ' + t.date.getDate(), t.time, t.formatLabel].filter(Boolean).join(' \u00b7 ');
  }

  function buildDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'modal';
    dialog.setAttribute('aria-labelledby', 'register-title');
    dialog.innerHTML =
      '<div class="modal-card">' +
        '<button class="modal-close" type="button" data-close aria-label="Close">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<form class="form" data-register-form novalidate>' +
          '<div class="modal-head">' +
            '<p class="eyebrow">Register to attend</p>' +
            '<h2 id="register-title">Save your spot</h2>' +
            '<p class="modal-sub">Hybrid talks meet in a Princeton classroom and on Zoom, so you can join from anywhere. In-person events are at Princeton only. Leave your name and email and we\u2019ll send you the details.</p>' +
          '</div>' +
          '<label class="field" for="register-talk"><span class="field-label">Talk</span>' +
            '<select id="register-talk" name="talk"></select></label>' +
          '<label class="field" for="register-name"><span class="field-label">Name</span>' +
            '<input id="register-name" name="name" type="text" autocomplete="name" required maxlength="120"></label>' +
          '<label class="field" for="register-email"><span class="field-label">Email</span>' +
            '<input id="register-email" name="email" type="email" autocomplete="email" required maxlength="200"></label>' +
          '<div class="hp" aria-hidden="true"><label for="register-website">Leave this empty</label>' +
            '<input id="register-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>' +
          '<p class="form-status" role="status" aria-live="polite" hidden></p>' +
          '<button class="btn btn-primary btn-block" type="submit">Register</button>' +
          '<p class="fine">Your name and email go to the club\u2019s officers. They\u2019re never shown on the site.</p>' +
        '</form>' +
        '<div class="modal-done" data-register-done hidden></div>' +
      '</div>';
    document.body.appendChild(dialog);

    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
    });
    dialog.querySelector('form').addEventListener('submit', onRegister);
  }

  function fillTalks(selected) {
    const select = dialog.querySelector('#register-talk');
    select.innerHTML = talks.map((t) => '<option value="' + esc(t.slug) + '">' + esc(talkLabel(t)) + '</option>').join('') +
      '<option value="all">All upcoming talks</option>';
    select.value = talks.some((t) => t.slug === selected) ? selected : (talks[0] ? talks[0].slug : 'all');
  }

  async function openRegister(slug) {
    if (!dialog) buildDialog();
    try { talks = (await PEAR.content.speakers()).upcoming; } catch (e) { talks = []; }
    fillTalks(slug);
    const form = dialog.querySelector('form');
    const done = dialog.querySelector('[data-register-done]');
    form.hidden = false;
    done.hidden = true;
    setStatus(form.querySelector('.form-status'), '');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    form.querySelector('#register-name').focus();
  }

  async function onRegister(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const status = form.querySelector('.form-status');
    const button = form.querySelector('button[type="submit"]');
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    if (!name || !form.elements.email.checkValidity() || !email) {
      setStatus(status, 'Please enter your name and a valid email address.', 'error');
      (name ? form.elements.email : form.elements.name).focus();
      return;
    }
    const talk = talks.find((t) => t.slug === form.elements.talk.value);
    const payload = {
      type: 'register',
      name, email,
      talk: talk ? talk.name : 'All upcoming talks',
      talkDate: talk ? talk.iso : '',
      website: form.elements.website.value,
    };

    button.disabled = true;
    button.textContent = 'Sending\u2026';
    try {
      await PEAR.content.submit(payload);
      const done = dialog.querySelector('[data-register-done]');
      done.innerHTML =
        '<p class="eyebrow">You\u2019re registered</p>' +
        '<h2>Thanks, ' + esc(firstName(name)) + '.</h2>' +
        '<p class="modal-sub">' + (talk
          ? 'You\u2019re on the list for <strong>' + esc(talk.name) + '</strong> on ' + esc(fmt.long(talk.date)) + (talk.time ? ' at ' + esc(talk.time) : '') + '.'
          : 'You\u2019re on the list for our upcoming talks.') +
        ' We\u2019ll email ' + (talk && talk.format === 'in-person' ? 'the room details' : 'the Zoom link and room details') + ' to <strong>' + esc(email) + '</strong> before the talk.</p>' +
        '<button class="btn btn-ghost" type="button" data-close>Close</button>';
      form.hidden = true;
      done.hidden = false;
      form.reset();
    } catch (err) {
      const to = await contactEmail();
      const subject = 'Talk registration: ' + name + ' for ' + payload.talk;
      const body = 'Name: ' + name + '\nEmail: ' + email + '\nTalk: ' + payload.talk;
      const mail = to ? 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body) : '';
      setStatus(status,
        (err.code === 'no-backend' ? 'Online registration isn\u2019t switched on yet.' : esc(err.message) + '.') +
        (to ? ' Email <a href="' + esc(mail) + '">' + esc(to) + '</a> with your name and the talk, and we\u2019ll send you the link.' : ''),
        'error');
    } finally {
      button.disabled = false;
      button.textContent = 'Register';
    }
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-register]');
    if (!trigger) return;
    e.preventDefault();
    openRegister(trigger.getAttribute('data-register'));
  });

  /* ---------- Submit a reflection (PDF upload) ---------- */

  const MAX_MB = 10;
  const form = document.querySelector('[data-reflection-form]');
  if (!form) return;

  const status = form.querySelector('.form-status');
  const select = form.querySelector('#reflection-category');
  const fileInput = form.querySelector('#reflection-file');
  const fileLabel = form.querySelector('[data-file-name]');
  const doneEl = document.querySelector('[data-reflection-done]');
  let categoryList = [];

  function chooseCategory(id) {
    if (id && categoryList.some((c) => c.id === id)) select.value = id;
  }

  PEAR.content.categories().then((cats) => {
    categoryList = cats;
    select.innerHTML = '<option value="">Choose a category</option>' +
      cats.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
    chooseCategory(new URLSearchParams(location.search).get('topic'));
  });

  function isPdf(file) {
    return !!file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
  }

  function showFile() {
    const file = fileInput.files[0];
    if (!file) { fileLabel.textContent = 'No file chosen'; return; }
    const mb = file.size / (1024 * 1024);
    fileLabel.textContent = file.name + ' \u00b7 ' + (mb < 1 ? Math.max(1, Math.round(file.size / 1024)) + ' KB' : mb.toFixed(1) + ' MB');
    if (!isPdf(file)) setStatus(status, 'Please choose a PDF file.', 'error');
    else if (mb > MAX_MB) setStatus(status, 'That file is over ' + MAX_MB + ' MB. Please upload a smaller PDF.', 'error');
    else setStatus(status, '');
  }
  fileInput.addEventListener('change', showFile);

  // Dropping a file anywhere on the upload box selects it.
  const drop = form.querySelector('.upload');
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files.length) { fileInput.files = e.dataTransfer.files; showFile(); }
  });

  const readBase64 = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Your file could not be read'));
    reader.readAsDataURL(file);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const required = ['author', 'email', 'category', 'title'];
    const missing = required.find((f) => !form.elements[f].value.trim());
    if (missing || !form.elements.email.checkValidity()) {
      setStatus(status, 'Please fill in your name, email, category, and title.', 'error');
      form.elements[missing || 'email'].focus();
      return;
    }
    const file = fileInput.files[0];
    if (!isPdf(file)) { setStatus(status, 'Please attach your reflection as a PDF.', 'error'); fileInput.focus(); return; }
    if (file.size > MAX_MB * 1024 * 1024) { setStatus(status, 'That file is over ' + MAX_MB + ' MB. Please upload a smaller PDF.', 'error'); return; }
    if (!form.elements.agree.checked) {
      setStatus(status, 'Please confirm you\u2019re happy for the piece to be published.', 'error');
      form.elements.agree.focus();
      return;
    }

    const category = categoryList.find((c) => c.id === form.elements.category.value);
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    button.textContent = 'Uploading\u2026';
    try {
      await PEAR.content.submit({
        type: 'reflection',
        author: form.elements.author.value.trim(),
        email: form.elements.email.value.trim(),
        category: form.elements.category.value,
        categoryName: category ? category.name : form.elements.category.value,
        title: form.elements.title.value.trim(),
        summary: form.elements.summary.value.trim(),
        fileName: file.name,
        fileData: await readBase64(file),
        website: form.elements.website.value,
      });
      doneEl.innerHTML =
        '<p class="eyebrow">Submitted</p>' +
        '<h2>Thanks, ' + esc(firstName(form.elements.author.value)) + '.</h2>' +
        '<p class="lede">Your reflection is with the officers. Once it\u2019s approved, it will appear under ' +
        '<a href="reflections.html?topic=' + encodeURIComponent(form.elements.category.value) + '">' + esc(category ? category.name : 'Reflections') + '</a> automatically.</p>';
      form.hidden = true;
      doneEl.hidden = false;
      doneEl.scrollIntoView({ block: 'start' });
    } catch (err) {
      const to = await contactEmail();
      setStatus(status,
        (err.code === 'no-backend' ? 'Online submissions aren\u2019t switched on yet.' : esc(err.message) + '.') +
        (to ? ' Please email your PDF to <a href="mailto:' + esc(to) + '">' + esc(to) + '</a> instead.' : ''),
        'error');
    } finally {
      button.disabled = false;
      button.textContent = 'Submit for review';
    }
  });

  PEAR.pages = PEAR.pages || {};
  PEAR.pages.submit = chooseCategory;
})();
