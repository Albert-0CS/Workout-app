// The finished workout's extras (2026-12-09, run D2): the new bests line under "Workout complete", the "Next time" card
// (what each exercise will ask for next time and why, the explaining coach), and the share card (the summary drawn to
// a picture and handed to the share sheet, or saved, as the photo export does). workout.js draws the checklist and
// decides everything; this file draws these parts from what it is given (workoutSummary.create(ctx).draw(data)).
// The words come from workout-why.js; nothing here reads or writes saved data.
(root => {
  'use strict';

  // The picture: 1080 x 1350 (4:5, what phones' share targets crop least), the app's colours (styles.css).
  const CARD = { width: 1080, height: 1350, pad: 80 };
  const COLORS = { bg: '#121314', surface: '#26292c', border: '#2c2f32', text: '#f2f3f4', muted: '#a6aab0', primary: '#2dd4bf',
    green: '#34d399', best: '#fb7185', onPrimary: '#06201c' };
  const FONT = '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif';

  // Cuts text to fit width with an ellipsis.
  function fit(context, text, width) {
    if (context.measureText(text).width <= width) return text;
    let cut = text;
    while (cut.length > 1 && context.measureText(cut + '…').width > width) cut = cut.slice(0, -1);
    return cut.trimEnd() + '…';
  }
  function roundRect(context, x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }
  function check(context, x, y, size, color, ink) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = ink;
    context.lineWidth = size * 0.11;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.beginPath();
    context.moveTo(x + size * 0.28, y + size * 0.52);
    context.lineTo(x + size * 0.44, y + size * 0.68);
    context.lineTo(x + size * 0.74, y + size * 0.36);
    context.stroke();
  }

  // Where the picture's parts go, worked out before anything is drawn (pure, tested): the new-bests box (two named, then
  // "and N more" inside it; its height 84 + 52 a line, so no letter touches its border), then as many exercise rows as
  // fit above the mark, keeping room for "and N more" when some are left out. Gives { bests: null | { top, height,
  // shown, more }, label, rowsTop, rows, more }.
  const ROW = 116;
  const STATS_BOTTOM = CARD.pad + 160 + 150 + 48;
  function layout(card) {
    let y = STATS_BOTTOM;
    let bests = null;
    const count = card.bests?.length ?? 0;
    if (count) {
      const shown = Math.min(2, count);
      const more = count - shown;
      bests = { top: y, height: 84 + (shown + (more ? 1 : 0)) * 52, shown, more };
      y += bests.height + 40;
    }
    const label = y;
    const rowsTop = y + 40;
    const foot = CARD.height - CARD.pad - 70;
    const fits = room => Math.max(0, Math.floor((room - rowsTop - 100) / ROW) + 1);
    const total = card.rows.length;
    let rows = Math.min(total, fits(foot));
    if (rows < total) rows = Math.min(total, fits(foot - 44));
    return { bests, label, rowsTop, rows, more: total - rows };
  }

  // Draws the card (workout-why.js shareCard's words) on a new canvas. Gives the canvas.
  function paint(card) {
    const canvas = document.createElement('canvas');
    canvas.width = CARD.width;
    canvas.height = CARD.height;
    const c = canvas.getContext('2d');
    const { pad } = CARD;
    const inner = CARD.width - pad * 2;
    c.fillStyle = COLORS.bg;
    c.fillRect(0, 0, CARD.width, CARD.height);
    // A soft green wash at the top, as the summary screen has.
    const wash = c.createLinearGradient(0, 0, 0, 520);
    wash.addColorStop(0, '#12312c');
    wash.addColorStop(1, COLORS.bg);
    c.fillStyle = wash;
    c.fillRect(0, 0, CARD.width, 520);
    c.textBaseline = 'alphabetic';
    // The completion check and the title.
    check(c, pad, pad, 96, COLORS.green, COLORS.bg);
    c.fillStyle = COLORS.muted;
    c.font = '400 30px ' + FONT;
    c.fillText(fit(c, 'Workout complete' + (card.date ? ' · ' + card.date : ''), inner - 124), pad + 124, pad + 40);
    c.fillStyle = COLORS.text;
    c.font = '700 60px ' + FONT;
    c.fillText(fit(c, card.title, inner - 124), pad + 124, pad + 98);
    let y = pad + 160;
    // The numbers.
    const gap = 20;
    const boxW = (inner - gap * (card.stats.length - 1)) / card.stats.length;
    card.stats.forEach((stat, i) => {
      const x = pad + i * (boxW + gap);
      c.fillStyle = COLORS.surface;
      roundRect(c, x, y, boxW, 150, 24);
      c.fill();
      c.fillStyle = COLORS.text;
      c.font = '700 52px ' + FONT;
      c.fillText(fit(c, stat.value, boxW - 48), x + 24, y + 78);
      c.fillStyle = COLORS.muted;
      c.font = '400 28px ' + FONT;
      c.fillText(fit(c, stat.label, boxW - 48), x + 24, y + 122);
    });
    y += 150 + 48;
    const plan = layout(card);
    // New bests first: the moment worth sharing. Two named, then "and N more" inside the box (review 1, M2).
    if (plan.bests) {
      c.strokeStyle = COLORS.best;
      c.lineWidth = 3;
      roundRect(c, pad, plan.bests.top, inner, plan.bests.height, 24);
      c.stroke();
      c.fillStyle = COLORS.best;
      c.font = '700 30px ' + FONT;
      c.fillText(card.bests.length === 1 ? 'New best' : card.bests.length + ' new bests', pad + 32, plan.bests.top + 52);
      c.fillStyle = COLORS.text;
      c.font = '400 34px ' + FONT;
      card.bests.slice(0, plan.bests.shown).forEach((row, i) => c.fillText(fit(c, row.name + '  ' + row.text, inner - 64), pad + 32, plan.bests.top + 104 + i * 52));
      if (plan.bests.more) {
        c.fillStyle = COLORS.muted;
        c.font = '400 30px ' + FONT;
        c.fillText('and ' + plan.bests.more + ' more', pad + 32, plan.bests.top + 104 + plan.bests.shown * 52);
      }
    }
    // The exercises: as many as fit, then "and N more" for the rest, counted from what was really drawn (review 1, M1).
    c.fillStyle = COLORS.muted;
    c.font = '700 26px ' + FONT;
    c.fillText('EXERCISES', pad, plan.label + 8);
    card.rows.slice(0, plan.rows).forEach((row, i) => {
      const top = plan.rowsTop + i * ROW;
      c.fillStyle = COLORS.border;
      c.fillRect(pad, top, inner, 2);
      c.fillStyle = COLORS.text;
      c.font = '700 36px ' + FONT;
      c.fillText(fit(c, row.name, inner - (row.best ? 120 : 0)), pad, top + 52);
      if (row.best) {
        c.fillStyle = COLORS.best;
        c.font = '700 26px ' + FONT;
        const word = 'best';
        c.fillText(word, pad + inner - c.measureText(word).width, top + 50);
      }
      c.fillStyle = COLORS.muted;
      c.font = '400 30px ' + FONT;
      c.fillText(fit(c, row.text, inner), pad, top + 94);
    });
    if (plan.more) {
      c.fillStyle = COLORS.muted;
      c.font = '400 28px ' + FONT;
      c.fillText('and ' + plan.more + ' more', pad, plan.rowsTop + plan.rows * ROW + 36);
    }
    // The app's mark at the foot.
    c.fillStyle = COLORS.primary;
    roundRect(c, pad, CARD.height - pad - 36, 36, 36, 10);
    c.fill();
    c.fillStyle = COLORS.muted;
    c.font = '400 26px ' + FONT;
    c.fillText('Workout Optimizer', pad + 52, CARD.height - pad - 8);
    return canvas;
  }

  function create(ctx) {
    const { element } = ctx;
    const $ = selector => document.querySelector(selector);
    const dialog = $('#share-card');
    let prepared = null;   // { url, file, name }
    let opener = null;
    let ticket = 0;
    const release = () => {
      if (prepared?.url) URL.revokeObjectURL(prepared.url);
      prepared = null;
    };

    // The new bests line under "Workout complete" (P2: a small win said plainly). bests: [{ name, text }].
    function drawBests(bests, celebrate) {
      const line = $('#summary-bests');
      // One best a line, at most three, then "and N more" (review 1, S8); a name never breaks inside its line's words.
      const shown = bests.slice(0, 3);
      line.replaceChildren(...(bests.length ? [element('span', { className: 'bests-mark' }, bests.length === 1 ? 'New best' : bests.length + ' new bests'),
        element('ul', { className: 'bests-list' }, ...shown.map(best => element('li', {}, element('span', { className: 'bests-name' }, best.name), ' ', element('span', { className: 'bests-set' }, best.text))),
          ...(bests.length > shown.length ? [element('li', { className: 'bests-more' }, 'and ' + (bests.length - shown.length) + ' more')] : []))] : []));
      line.hidden = !bests.length;
      line.classList.toggle('bests-pop', Boolean(celebrate && bests.length));
    }

    // "Next time": each exercise with a target, its next target and a short reason; one line for the rest; hidden when
    // nothing has a target (review 1, S3 and S4). card: workout-why.js nextTimeCard(). promise: the honest line.
    function drawNextTime(card, promise) {
      const section = $('#next-time');
      section.hidden = !card?.show;
      if (!card?.show) {
        $('#next-time-list').replaceChildren();
        return;
      }
      const list = card.items.map(item => element('li', { className: 'next-time-item' },
        element('h4', {}, ctx.exerciseName(item.exerciseId)),
        element('p', { className: 'next-time-target' }, item.targets),
        element('p', { className: 'next-time-why' }, item.short),
        ...item.lines.map(line => element('p', { className: 'next-time-why' }, line))));
      $('#next-time-list').replaceChildren(...list);
      $('#next-time-intro').textContent = 'What each exercise will ask for next time. The rules add a rep each time until every set reaches the top of its range, then add weight. ' + promise;
      const note = $('#next-time-note');
      note.textContent = card.note;
      note.hidden = !card.note;
    }

    // The share card: Share workout opens a small window with the picture, Share (where the phone can share a file)
    // and Save image (always). Two taps, so the share sheet opens straight from a tap, as Safari asks.
    async function prepare(card, base) {
      const mine = ++ticket;
      release();
      const status = $('#share-status');
      const preview = $('#share-preview');
      const send = $('#share-send');
      const saveLink = $('#share-save');
      status.textContent = 'Making the picture…';
      send.hidden = true;
      saveLink.hidden = true;
      preview.hidden = true;
      try {
        try { await document.fonts?.load('700 60px "Plus Jakarta Sans"'); } catch { /* the fallback font draws it */ }
        const canvas = paint(card);
        const blob = await new Promise((resolve, reject) => canvas.toBlob(made => made ? resolve(made) : reject(new Error('no picture')), 'image/png'));
        canvas.width = 0;
        canvas.height = 0;
        if (mine !== ticket || !dialog.open) return;
        // The file name's extension comes from the picture's own type.
        const name = base + '.' + blob.type.split('/')[1];
        const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
        let canShare = false;
        try { canShare = Boolean(file && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })); } catch { canShare = false; }
        // The share sheet's title is the workout's own, never the file name (review 1, C4).
        prepared = { url: URL.createObjectURL(blob), file, name, canShare, title: card.title + (card.date ? ' · ' + card.date : '') };
        preview.src = prepared.url;
        preview.alt = 'Your workout card: ' + card.title + (card.date ? ', ' + card.date : '') + ', ' + card.stats.map(stat => stat.value + ' ' + stat.label).join(', ') +
          (card.bests.length ? ', ' + card.bests.map(best => 'new best ' + best.name + ' ' + best.text).join(', ') : '') + '.';
        preview.hidden = false;
        saveLink.href = prepared.url;
        saveLink.download = name;
        saveLink.hidden = false;
        saveLink.classList.toggle('button-primary', !canShare);
        send.hidden = !canShare;
        status.textContent = canShare ? 'Ready. Share it, or save it: Share, then Save Image, puts it in Photos.' : 'Ready. Save the image to share it from your photos.';
      } catch {
        if (mine === ticket) status.textContent = 'The picture could not be made in this browser.';
      }
    }
    async function share() {
      if (!prepared?.canShare) return;
      const status = $('#share-status');
      try {
        await navigator.share({ files: [prepared.file], title: prepared.title });
        status.textContent = 'Shared.';
      } catch (error) {
        status.textContent = error?.name === 'AbortError' ? 'Not shared. You can share or save it any time.' : 'Sharing did not work here. Use Save image instead.';
      }
    }
    // Both go through sheet-motion.js where it is loaded.
    const shut = () => { if (root.sheetMotion) root.sheetMotion.close(dialog); else dialog.close(); };
    function open(card, name, event) {
      opener = event?.currentTarget instanceof HTMLElement ? event.currentTarget : $('#share-workout');
      if (root.sheetMotion) root.sheetMotion.open(dialog); else dialog.showModal();
      $('#share-title').focus({ preventScroll: true });
      prepare(card, name);
    }
    if (dialog) {
      $('#share-send').addEventListener('click', share);
      $('#share-close').addEventListener('click', shut);
      // A page cannot know where a download went (an iPhone may show a preview instead), so it says what it started
      // (review 1, S12).
      $('#share-save').addEventListener('click', () => { $('#share-status').textContent = 'Saving. Look in your downloads.'; });
      // A tap on the dimmed backdrop closes it where the browser has no closedby="any", as the logger's other pop-ups do
      // (review 1, S10): only a press that both starts and ends outside the box.
      if (!('closedBy' in HTMLDialogElement.prototype)) {
        const outside = event => {
          const box = dialog.getBoundingClientRect();
          return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
        };
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', event => { pressedOutside = event.target === dialog && outside(event); });
        dialog.addEventListener('click', event => {
          if (pressedOutside && event.target === dialog && outside(event)) shut();
          pressedOutside = false;
        });
      }
      dialog.addEventListener('close', () => {
        ticket++;
        $('#share-preview').removeAttribute('src');
        // The link may still be saving the file: let it go a little later.
        const url = prepared?.url;
        prepared = null;
        if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        opener = null;
      });
    }

    // data: { workout, celebrate, bests: [{ name, text }], nextTime, card, fileName }.
    function draw(data) {
      drawBests(data.bests, data.celebrate);
      drawNextTime(data.nextTime, data.promise ?? '');
      const button = $('#share-workout');
      button.hidden = !data.card;
      button.onclick = event => open(data.card, data.fileName, event);
    }
    return { draw };
  }

  const api = { create, CARD, layout };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutSummary = api;
})(typeof window === 'object' ? window : globalThis);
