/*
  PEAR Society: "Try the experiment" on the History page.

  A plain-language version of PEAR's random event generator: the browser
  flips 200,000 digital coins (crypto.getRandomValues) while the visitor
  aims for heads or tails. The line shows extra heads compared with an even
  split; the shaded band is the range ordinary luck stays inside 95% of the
  time. It demonstrates the method and makes no claim either way.
*/
(function () {
  'use strict';

  const fig = document.querySelector('[data-reg]');
  if (!fig) return;

  const canvas = fig.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const buttons = Array.from(fig.querySelectorAll('[data-intent]'));
  const out = (name) => fig.querySelector('[data-stat="' + name + '"]');

  const FLIPS = 200000;
  const BATCH = 200;              // flips per step (25 random bytes)
  const STEPS = FLIPS / BATCH;
  const DURATION = 5000;          // ms
  const LUCK = 1.96;              // 95% of runs stay inside this many standard deviations

  const POP = new Uint8Array(256);
  for (let i = 1; i < 256; i++) POP[i] = POP[i >> 1] + (i & 1);
  const bytes = new Uint8Array(BATCH / 8);
  const fill = window.crypto && crypto.getRandomValues
    ? () => crypto.getRandomValues(bytes)
    : () => { for (let i = 0; i < bytes.length; i++) bytes[i] = (Math.random() * 256) | 0; };

  // Extra heads in one batch, compared with an even split.
  function batch() {
    fill();
    let heads = 0;
    for (let i = 0; i < bytes.length; i++) heads += POP[bytes[i]];
    return heads - BATCH / 2;
  }

  let run = null;     // { aim: 'heads' | 'tails' | null, extra: Float64Array, steps }
  let running = false;

  function newRun(aim) {
    return { aim, extra: new Float64Array(STEPS + 1), steps: 0 };
  }

  function advance(r, count) {
    for (let k = 0; k < count && r.steps < STEPS; k++) {
      r.extra[r.steps + 1] = r.extra[r.steps] + batch();
      r.steps++;
    }
  }

  const fmtNum = (n) => Math.round(n).toLocaleString('en-US');
  const luckAt = (flips) => LUCK * Math.sqrt(flips) / 2;   // in extra heads

  function report() {
    const flips = run.steps * BATCH;
    const extra = run.extra[run.steps];
    const heads = flips / 2 + extra;
    out('heads').textContent = fmtNum(heads);
    out('tails').textContent = fmtNum(flips - heads);

    let text;
    if (running) {
      text = 'Flipping\u2026 ' + fmtNum(flips) + ' of ' + fmtNum(FLIPS) + ' coins.';
    } else {
      const diff = Math.abs(Math.round(heads - (flips - heads)));
      const more = heads >= flips - heads ? 'heads' : 'tails';
      const lead = diff === 0 ? 'A perfect tie.' : fmtNum(diff) + ' more ' + more + ' than ' + (more === 'heads' ? 'tails' : 'heads') + '.';
      const inside = Math.abs(extra) <= luckAt(flips);
      const verdict = inside
        ? ' That\u2019s inside the normal-luck zone, so plain chance explains it.'
        : ' That\u2019s outside the normal-luck zone. Luck alone does this about once in 20 tries, so a single run can\u2019t tell you much.';
      text = (run.aim ? '' : 'Sample run with no one aiming. ') + lead + verdict;
    }
    out('verdict').textContent = text;
    canvas.setAttribute('aria-label', 'Line chart of extra heads over ' + fmtNum(flips) + ' coin flips. ' + out('verdict').textContent);
  }

  function colors() {
    const cs = getComputedStyle(fig);
    const v = (name) => cs.getPropertyValue(name).trim();
    return { heads: v('--ember'), tails: v('--aurora'), none: v('--text-muted'), line: v('--line-strong'), ink: v('--text-faint'), band: v('--band') };
  }

  function draw() {
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const c = colors();
    const small = W < 460;
    const pad = { l: 14, r: small ? 64 : 92, t: 30, b: 30 };   // right margin holds the labels
    const pw = W - pad.l - pad.r;
    const ph = H - pad.t - pad.b;
    let range = luckAt(FLIPS) * 1.6;
    for (let i = 0; i <= run.steps; i++) range = Math.max(range, Math.abs(run.extra[i]) * 1.15);
    const x = (step) => pad.l + (step / STEPS) * pw;
    const y = (v) => pad.t + ph / 2 - (v / range) * (ph / 2);

    // Normal-luck zone.
    ctx.fillStyle = c.band;
    ctx.beginPath();
    for (let s = 0; s <= STEPS; s += 10) ctx.lineTo(x(s), y(luckAt(s * BATCH)));
    for (let s = STEPS; s >= 0; s -= 10) ctx.lineTo(x(s), y(-luckAt(s * BATCH)));
    ctx.closePath();
    ctx.fill();

    // Even-split line.
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad.l, Math.round(y(0)) + 0.5); ctx.lineTo(W - pad.r, Math.round(y(0)) + 0.5); ctx.stroke();

    // Labels.
    ctx.font = '500 ' + (small ? 10 : 11) + 'px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillStyle = c.ink;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText('\u2191 MORE HEADS', pad.l, 8);
    ctx.textBaseline = 'bottom';
    ctx.fillText('\u2193 MORE TAILS', pad.l, H - 8);
    ctx.textAlign = 'right';
    ctx.fillText(fmtNum(FLIPS) + ' FLIPS \u2192', W - pad.r, H - 8);
    // Right margin: name the even-split line and the edges of the luck zone.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const gx = W - pad.r + 10;
    const lines = (words, yy) => words.forEach((w, i) => ctx.fillText(w, gx, yy + (i - (words.length - 1) / 2) * 13));
    lines(['EVEN', 'SPLIT'], y(0));
    lines(['NORMAL', 'LUCK'], y(luckAt(FLIPS)));
    lines(['NORMAL', 'LUCK'], y(-luckAt(FLIPS)));

    // The run.
    const color = run.aim === 'heads' ? c.heads : run.aim === 'tails' ? c.tails : c.none;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= run.steps; i += 1) i ? ctx.lineTo(x(i), y(run.extra[i])) : ctx.moveTo(x(0), y(0));
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x(run.steps), y(run.extra[run.steps]), 4, 0, Math.PI * 2); ctx.fill();
  }

  function setBusy(busy) {
    running = busy;
    fig.classList.toggle('is-running', busy);
    buttons.forEach((b) => {
      b.disabled = busy;
      b.setAttribute('aria-pressed', String(!!run.aim && b.getAttribute('data-intent') === run.aim));
    });
  }

  function start(aim) {
    if (running) return;
    run = newRun(aim);
    setBusy(true);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { advance(run, STEPS); return finish(); }
    const t0 = performance.now();
    const frame = (now) => {
      advance(run, Math.min(STEPS, Math.ceil(((now - t0) / DURATION) * STEPS)) - run.steps);
      draw();
      report();
      if (run.steps < STEPS) requestAnimationFrame(frame);
      else finish();
    };
    requestAnimationFrame(frame);
  }

  function finish() {
    setBusy(false);
    draw();
    report();
  }

  buttons.forEach((b) => b.addEventListener('click', () => start(b.getAttribute('data-intent'))));

  // Open with a finished sample run so the figure makes sense at a glance.
  run = newRun(null);
  advance(run, STEPS);
  finish();

  if ('ResizeObserver' in window) new ResizeObserver(() => draw()).observe(canvas);
  else window.addEventListener('resize', draw);
  document.addEventListener('pear:theme', draw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
})();
