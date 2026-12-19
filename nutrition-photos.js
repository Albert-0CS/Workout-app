// Progress photos on the Nutrition tab's Progress view (2d, second commit; D18, D11, D104 to D119; changed in review
// 2026-12-05, planning/NUTRITION_PHOTOS_REVIEW.md and _REVIEW_2.md). Spec: "Nutrition - Weight Tracking" and "Nutrition -
// Data and Storage" in the vault one level up.
// Take or pick a photo (an <input type="file" accept="image/*"> with no capture, so the iPhone offers both), pick the pose
// and the day; it is decoded through <img> and decode() (the browser applies the photo's orientation), drawn to a canvas
// at 1280 px on its long edge and saved as a JPEG (0.82) with a 320 px thumbnail: the redraw drops the location data. The
// grid and the compare stay closed behind "Show photos", and close again when the page is hidden or Progress is left.
// Photos are never in the backup file: they are exported and imported on their own, as a ZIP file (nutrition-zip.js).
// The records and every number are nutritionData's (checkPhoto, photoSettings ...); the storage is nutritionStorage's
// (one transaction for a photo and its image).
// Progress (nutrition-progress.js) puts this card in its view: window.foodPhotos.node() gives it, refresh() reads again.
// Every name and date is put on screen with textContent (D31).
(() => {
  'use strict';

  const D = window.nutritionData;
  const S = window.nutritionStorage;
  const F = window.foodTab;
  const Z = window.nutritionZip;
  if (!D || !S || !F || !Z || typeof S.allPhotos !== 'function') return;
  const { h, put } = F;
  const P = D.photoSettings;

  // open: the grid and compare shown (closed on load, when the page is hidden and when Progress is left; D115). pose, day:
  // the add form's choices (day is null for today, so a page left open overnight files the next photo under the new
  // day; review M1). compare: the pose and the two photo ids picked. prepared: a made ZIP file waiting to be saved.
  // revive: the photos an import skipped because you deleted them here, with the file, for Bring back (D112).
  const state = { photos: [], lastExport: null, loaded: false, failed: false, open: false, pose: 'front', day: null, status: '', progress: '',
    compare: { pose: null, a: null, b: null }, prepared: null, revive: null, busy: false };
  const section = h('section', { class: 'progress-card photos-card', 'aria-labelledby': 'progress-photos', 'data-card': 'photos' });
  const today = () => D.dayKey();
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const count = (n, one, many) => (n === 1 ? `1 ${one}` : `${D.fmtInt(n)} ${many}`);

  // The status line and the progress line are made once and kept across redraws, so a change of their text is spoken
  // (a live region that arrives already filled may not be; review S7).
  const statusNode = h('p', { class: 'note progress-status', role: 'status', 'data-photos-status': true });
  const progressNode = h('p', { class: 'note progress-status', 'aria-hidden': 'true', 'data-photos-progress': true });

  // The two file inputs are made once: a redraw while the picker is open (the page coming back into view) must never
  // take away the input the picker answers to (review S1). Hidden, opened by their buttons, as Home's Restore is.
  const fileInput = (accept, data, onchange) => {
    const input = h('input', { type: 'file', accept, hidden: true, tabindex: '-1', 'aria-hidden': 'true', [data]: true });
    input.addEventListener('change', () => { const file = input.files?.[0] ?? null; input.value = ''; onchange(file); });
    return input;
  };
  const addInput = fileInput('image/*', 'data-photo-file', file => addFile(file));
  const importInput = fileInput('.zip,application/zip', 'data-photo-import-file', file => importFile(file));

  // Thumbnail URLs are kept per photo (its thumbnail never changes), so a redraw does not decode every thumbnail again.
  // Full images (compare) are made per drawing and released on the next one.
  const thumbUrls = new Map();
  const thumbUrl = photo => {
    if (!thumbUrls.has(photo.id)) thumbUrls.set(photo.id, URL.createObjectURL(new Blob([photo.thumb], { type: 'image/jpeg' })));
    return thumbUrls.get(photo.id);
  };
  const pruneThumbs = () => {
    const ids = new Set(state.photos.map(photo => photo.id));
    for (const [id, url] of thumbUrls) if (!ids.has(id)) { URL.revokeObjectURL(url); thumbUrls.delete(id); }
  };
  let urls = [];
  const urlOf = (buffer, type = 'image/jpeg') => { const url = URL.createObjectURL(new Blob([buffer], { type })); urls.push(url); return url; };
  const release = () => { for (const url of urls) URL.revokeObjectURL(url); urls = []; };

  // ---------- reading ----------
  let ticket = 0;
  async function load() {
    const mine = ++ticket;
    try {
      const [photos, lastExport] = await Promise.all([S.allPhotos(), S.readSetting('lastPhotoExport')]);
      if (mine !== ticket) return;
      Object.assign(state, { photos: photos.sort(D.photoOrder), lastExport, loaded: true, failed: false });
      pruneThumbs();
    } catch (error) {
      if (mine !== ticket) return;
      console.warn('Photos could not be read.', error);
      state.failed = true;
    }
    draw();
  }

  // ---------- the picture pipeline (D18) ----------
  // Decodes through <img> and decode(), so the photo's orientation is applied; draws at 1280 px on the long edge (never
  // larger) on white, then the thumbnail from that. keep: the bytes of a JPEG to keep as they are when it is already no
  // larger than 1280 px (an imported photo, so it is not made worse by a second JPEG pass). Canvases are emptied after,
  // so a 48 MP photo does not hold the phone's memory. Gives { image, thumb, width, height } (ArrayBuffers).
  const canvasOf = (source, size) => {
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size.width, size.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, size.width, size.height);
    return canvas;
  };
  const jpegOf = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => (blob ? blob.arrayBuffer().then(resolve, reject) : reject(new Error('No JPEG was made.'))), 'image/jpeg', P.quality));
  async function makeImages(blob, keep = null) {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    const canvases = [];
    try {
      img.src = url;
      await img.decode();
      const size = D.fitSize(img.naturalWidth, img.naturalHeight, P.longEdge);
      if (!size) throw new Error('The picture has no size.');
      const kept = keep && D.isJpeg(keep) && size.width === img.naturalWidth && size.height === img.naturalHeight && keep.length <= P.maxImageBytes;
      const big = canvasOf(img, size);
      canvases.push(big);
      const image = kept ? keep.slice().buffer : await jpegOf(big);
      const small = canvasOf(big, D.fitSize(size.width, size.height, P.thumbEdge));
      canvases.push(small);
      const thumb = await jpegOf(small);
      return { image, thumb, ...size };
    } finally {
      URL.revokeObjectURL(url);
      img.removeAttribute('src');
      for (const canvas of canvases) { canvas.width = 0; canvas.height = 0; }
    }
  }

  // Asks the browser to keep the app's storage when a photo is saved or imported, as long as it does not keep it yet (D18,
  // D117, changed 2026-12-05: a no in a Safari tab is asked again later, in the installed app). Stage 1's request only
  // runs after a workout. Never throws and says nothing: Home's Your data shows whether the browser keeps the data.
  async function keepStorage() {
    try {
      const storage = navigator.storage;
      if (typeof storage?.persist !== 'function') return;
      if (typeof storage.persisted === 'function' && await storage.persisted()) return;
      await storage.persist();
    } catch { /* nothing to do */ }
  }

  // ---------- adding ----------
  const unreadable = 'That picture could not be read. Try a JPEG, or a screenshot of it.';
  async function addFile(file) {
    if (!file || state.busy) return;
    const day = state.day ?? today();
    if (!D.isDay(day) || day > today()) { done('Pick a date up to today.', 'date'); return; }
    const pose = state.pose;
    busy('Saving the photo…');
    let made;
    try {
      made = await makeImages(file);
    } catch (error) {
      console.warn(error);
      done(unreadable, 'add');
      return;
    }
    const id = newId();
    const photo = { id, v: 1, day, pose, thumb: made.thumb, thumbType: 'image/jpeg', width: made.width, height: made.height, bytes: made.image.byteLength,
      exported: false, createdAt: new Date().toISOString() };
    let result;
    try {
      result = await S.addPhoto(photo, { id, image: made.image, type: 'image/jpeg' });
    } catch (error) {
      console.warn(error);
      done('That photo could not be saved. This phone may be out of space.', 'add');
      return;
    }
    keepStorage();
    state.busy = false;
    state.status = '';
    await load();
    focusKey('add');
    const words = `${D.poseNames[pose].toLowerCase()} photo for ${D.shortDay(day, today())}`;
    F.toast(`Saved a ${words}.`, async () => { await S.deletePhoto(id, { stone: false }); await load(); F.toast(`Took back the ${words}.`); });
  }

  // ---------- deleting (from the full-size view), with Undo; tombstoned (D9, D116) ----------
  // A photo never exported asks once more first: it is the only copy (review S8).
  async function remove(photo) {
    let gone;
    try {
      gone = await S.deletePhoto(photo.id);
    } catch (error) {
      console.warn(error);
      // The message is placed inside the open view, where it can be seen (it would be under the dialog otherwise).
      F.toast('That photo could not be deleted. Try again.');
      viewer.querySelector('[data-viewer-delete]')?.focus();
      return;
    }
    returnTo = null;
    viewer.close();
    await load();
    focusKey(state.open && state.photos.length ? 'grid' : state.photos.length ? 'toggle' : 'add');
    if (gone) F.toast(`Deleted the ${D.poseNames[photo.pose].toLowerCase()} photo from ${D.shortDay(photo.day, today())}.`, async () => { await S.restorePhoto(gone); await load(); });
  }

  // ---------- export (D11, D111 as changed in review 2026-12-05) ----------
  // Export photos makes the file from the stored images a few at a time, each joined into a Blob at once, so memory
  // stays near the photos' size. Then Save: where the browser can share files, the share sheet (Save to Files, AirDrop):
  // a finished share marks the photos exported, a cancelled one does not. Elsewhere a download link, and after its tap the
  // card asks "Did the ZIP file save?": only Yes marks them. Nothing is marked, and nothing says "saved", before that.
  async function prepareExport() {
    if (state.busy || !state.photos.length) return;
    dropPrepared();
    busy('Making the ZIP file…');
    try {
      const photos = [...state.photos].reverse();   // oldest first in the file
      const writer = Z.zipWriter({ date: new Date() });
      const blobs = [];
      const included = [];
      let missing = 0;
      for (let i = 0; i < photos.length; i += 10) {
        const batch = photos.slice(i, i + 10);
        const images = await S.photoImages(batch.map(photo => photo.id));
        batch.forEach((photo, j) => {
          const image = images[j];
          if (!image || image.image.byteLength !== photo.bytes) { missing++; return; }
          blobs.push(new Blob(writer.add(D.photoFileName(photo), image.image)));
          included.push(photo);
        });
        progress(`Read ${D.fmtInt(Math.min(i + 10, photos.length))} of ${D.fmtInt(photos.length)} photos…`);
      }
      if (!included.length) { done('No photo could be read, so no file was made.', 'export'); return; }
      const meta = new TextEncoder().encode(D.photoMetaText(included, new Date().toISOString()));
      blobs.push(new Blob(writer.add('photos.json', meta)));
      blobs.push(new Blob(writer.finish()));
      const blob = new Blob(blobs, { type: 'application/zip' });
      const name = D.photoZipName();
      const file = typeof File === 'function' ? new File([blob], name, { type: 'application/zip' }) : null;
      let share = false;
      try { share = Boolean(file && typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })); } catch { share = false; }
      state.prepared = { url: URL.createObjectURL(blob), file, share, size: blob.size, ids: included.map(photo => photo.id), name, missing, tapped: false, asking: false };
      done(`The file is ready: ${count(included.length, 'photo', 'photos')}, ${D.mbText(blob.size)}. Save it to keep it.` +
        (missing ? ` ${count(missing, 'photo', 'photos')} could not be read and ${missing === 1 ? 'is' : 'are'} not in it.` : ''), 'save-zip');
    } catch (error) {
      console.warn(error);
      done(error instanceof Z.ZipError ? error.message : 'The ZIP file could not be made. This phone may be low on memory: close other apps and try again.', 'export');
    }
  }
  // A made file replaced or done with: released at once when it was never saved, else after a while, so a download that
  // has started can finish reading it.
  function dropPrepared() {
    if (!state.prepared) return;
    const { url, tapped } = state.prepared;
    state.prepared = null;
    if (tapped) setTimeout(() => URL.revokeObjectURL(url), 600000);
    else URL.revokeObjectURL(url);
  }
  async function shareZip() {
    const prepared = state.prepared;
    if (!prepared || state.busy) return;
    prepared.tapped = true;
    try {
      await navigator.share({ files: [prepared.file], title: prepared.name });
    } catch (error) {
      if (error?.name === 'AbortError') {
        done('The file was not saved, so your photos still count as not exported. Save it when you are ready.', 'save-zip');
        return;
      }
      // The share sheet could not open (or the browser refused it): the download link instead.
      console.warn(error);
      prepared.share = false;
      done('The share sheet did not open. Use Save the ZIP file to download it instead.', 'save-zip');
      return;
    }
    await markSaved(prepared);
  }
  function linkTapped(prepared) {
    // After the download link's tap: the browser may still ask, and a cancel there is not seen here. So ask.
    prepared.tapped = true;
    prepared.asking = true;
    setTimeout(() => { state.status = 'Check that the ZIP file saved, then answer below.'; draw(); focusKey('saved-yes'); }, 0);
  }
  async function markSaved(prepared) {
    try {
      await S.markPhotosExported(prepared.ids, new Date().toISOString());
    } catch (error) {
      console.warn(error);
      done('Your photos could not be marked as exported in this browser. The file is still yours to keep.', 'export');
      return;
    }
    if (state.prepared === prepared) dropPrepared();
    state.status = `Exported ${count(prepared.ids.length, 'photo', 'photos')} to ${prepared.name}. Keep it somewhere other than this phone, such as iCloud Drive in Files or a computer.`;
    await load();
    focusKey('export');
  }
  function notYet(prepared) {
    prepared.asking = false;
    done('Your photos still count as not exported. Save the file again when you are ready.', 'save-zip');
  }

  // ---------- import (D11, D112): adds the photos this phone does not have, by id ----------
  // A photo you deleted here is skipped, and then offered back with one button ("Bring back"), which removes its tombstone
  // and adds it, one transaction a photo. A photo here whose full image is missing is mended from the file. A ZIP made
  // again on a computer is read too: deflated files where the browser can inflate them, and one folder around the files.
  const folderOf = entries => {
    const names = entries.map(entry => entry.name).filter(name => !name.startsWith('__MACOSX/'));
    if (names.includes('photos.json')) return '';
    const inFolder = names.filter(name => /^[^/]+\/photos\.json$/.test(name));
    return inFolder.length === 1 ? inFolder[0].slice(0, -'photos.json'.length) : null;
  };
  async function readImport(file) {
    const source = Z.blobSource(file);
    const entries = await Z.readZip(source);
    const prefix = folderOf(entries);
    if (prefix === null) throw new Z.ZipError('not-zip');
    const metaEntry = entries.find(entry => entry.name === `${prefix}photos.json`);
    if (!metaEntry || metaEntry.size > P.metaBytes) throw new Z.ZipError('not-zip');
    const meta = D.readPhotoMeta(new TextDecoder().decode(await Z.readEntry(source, metaEntry)));
    if (!meta.ok) throw new Z.ZipError('not-zip');
    return { source, byName: new Map(entries.map(entry => [entry.name, entry])), prefix, meta };
  }
  // Adds a list of items from a read file. Gives { counts, first, stopped }.
  async function importItems(read, items, { revive = false, label = 'Adding' } = {}) {
    const counts = { added: 0, here: 0, deleted: 0, bad: 0, mended: 0, revived: 0 };
    let first = false;
    let stopped = false;
    for (const [i, item] of items.entries()) {
      progress(`${label} photo ${D.fmtInt(i + 1)} of ${D.fmtInt(items.length)}…`);
      const entry = read.byName.get(read.prefix + item.file);
      let made;
      try {
        if (!entry || entry.size > P.maxImageBytes) throw new Error('Not in the file.');
        const bytes = await Z.readEntry(read.source, entry);
        if (!D.isJpeg(bytes)) throw new Error('Not a JPEG.');
        made = await makeImages(new Blob([bytes], { type: 'image/jpeg' }), bytes);
      } catch (error) {
        console.warn(error);
        counts.bad++;
        continue;
      }
      // From an export, so it has a copy outside this phone (D112).
      const photo = { id: item.id, v: 1, day: item.day, pose: item.pose, thumb: made.thumb, thumbType: 'image/jpeg', width: made.width, height: made.height,
        bytes: made.image.byteLength, exported: true, createdAt: item.createdAt ?? new Date().toISOString() };
      try {
        const result = await S.importPhoto(photo, { id: item.id, image: made.image, type: 'image/jpeg' }, { revive });
        counts[result.result]++;
        first = first || result.first;
      } catch (error) {
        console.warn(error);
        stopped = true;
        break;
      }
    }
    return { counts, first, stopped };
  }
  const stoppedWords = ' The rest could not be saved: this phone may be out of space, or the app was closed. Import the same file again to finish.';
  async function importFile(file) {
    if (!file || state.busy) return;
    state.revive = null;
    busy('Reading the ZIP file…');
    let read;
    try {
      read = await readImport(file);
    } catch (error) {
      console.warn(error);
      done(error instanceof Z.ZipError ? error.message : 'That file could not be read.', 'import');
      return;
    }
    let plan;
    try {
      plan = D.photoImportPlan({ ...(await S.photoIdsHere()), items: read.meta.items });
    } catch (error) {
      console.warn(error);
      done('Your photos could not be read in this browser, so nothing was imported.', 'import');
      return;
    }
    const { counts, stopped } = await importItems(read, [...plan.mend, ...plan.add]);
    counts.here += plan.here;
    counts.deleted += plan.deleted;
    counts.bad += read.meta.bad;
    if (counts.added || counts.revived) keepStorage();
    // The photos you deleted here can be brought back on purpose (D112, changed in review 2026-12-05).
    state.revive = plan.gone.length && !stopped ? { read, items: plan.gone } : null;
    state.busy = false;
    state.progress = '';
    state.status = D.photoImportText(counts) + (stopped ? stoppedWords : '');
    await load();
    focusKey(state.revive ? 'revive' : 'import');
  }
  async function reviveDeleted() {
    const revive = state.revive;
    if (!revive || state.busy) return;
    state.revive = null;
    busy('Bringing back the photos you deleted…');
    const { counts, stopped } = await importItems(revive.read, revive.items, { revive: true, label: 'Bringing back' });
    if (counts.added || counts.revived) keepStorage();
    state.busy = false;
    state.progress = '';
    state.status = D.photoImportText(counts) + (stopped ? stoppedWords : '');
    await load();
    focusKey('import');
  }

  // ---------- drawing ----------
  // focus: the data-focus name of the control to put focus on afterwards (a failure never leaves focus on the page; S6).
  function busy(text) { state.busy = true; state.status = text; state.progress = ''; draw(); }
  function done(text, focus = null) { state.busy = false; state.status = text; state.progress = ''; draw(); focusKey(focus); }
  // Long work shows its progress in a line that is not spoken each time (the status line speaks the start and the end).
  function progress(text) { state.progress = text; progressNode.textContent = text; }
  // Focus goes back to the control it was on (by its data-focus name) when the card is drawn again.
  const focusKey = key => (key ? section.querySelector(`[data-focus="${key}"]`) : null)?.focus({ preventScroll: false });

  function poseGroup(get, set, label, id, list = D.poses, data = 'data-pose') {
    const row = h('div', { class: 'choice-row', role: 'group', 'aria-labelledby': id },
      list.map(pose => h('button', { class: 'button', type: 'button', [data]: pose, 'data-focus': `${data}-${pose}`, 'aria-pressed': String(pose === get()), text: D.poseNames[pose],
        onclick: () => { set(pose); draw(); focusKey(`${data}-${pose}`); } })));
    // Through the style object: a style attribute is refused by the page's Content Security Policy.
    row.style.setProperty('--count', String(list.length));
    return [h('p', { class: 'choice-label', id, text: label }), row];
  }

  // The date field shows today unless you picked another day; the pick is kept only when it is not today (review M1).
  const pickDay = value => (D.isDay(value) && value !== today() ? value : null);
  function addBlock() {
    const date = h('input', { type: 'date', id: 'photo-date', max: today(), value: state.day ?? today(), 'data-photo-date': true, 'data-focus': 'date' });
    date.addEventListener('change', () => { state.day = pickDay(date.value); });
    return h('div', { class: 'photo-add', 'data-photo-add': true },
      poseGroup(() => state.pose, pose => { state.pose = pose; }, 'Pose', 'photo-pose-label'),
      h('label', { class: 'field', for: 'photo-date' }, h('span', { text: 'Date' }), date),
      h('button', { class: 'button button-primary big', type: 'button', 'data-photo-add-button': true, 'data-focus': 'add', disabled: state.busy || null,
        text: 'Add a photo', onclick: () => { state.day = pickDay(date.value); addInput.click(); } }),
      addInput);
  }

  function gridBlock(names) {
    const list = h('ul', { class: 'photo-grid', 'data-photo-grid': true, 'aria-labelledby': 'photo-grid-title', tabindex: '-1', 'data-focus': 'grid' },
      state.photos.map(photo => {
        const size = D.fitSize(photo.width, photo.height, P.thumbEdge);
        return h('li', {},
          h('button', { class: 'photo-thumb', type: 'button', 'data-photo-open': photo.id, onclick: event => openViewer(photo, event.currentTarget) },
            h('img', { src: thumbUrl(photo), alt: names[photo.id], width: String(size.width), height: String(size.height), loading: 'lazy', decoding: 'async' }),
            h('span', { class: 'photo-caption', 'aria-hidden': 'true', text: names[photo.id].replace(' photo', '') })));
      }));
    return h('div', { class: 'photo-section' }, h('h3', { id: 'photo-grid-title', text: `All photos (${D.fmtInt(state.photos.length)})` }), list);
  }

  function compareBlock(names) {
    const choices = D.comparePoses(state.photos);
    const box = h('div', { class: 'photo-section photo-compare', 'data-photo-compare': true }, h('h3', { id: 'photo-compare-title', text: 'Compare' }));
    if (!choices.length) {
      box.append(h('p', { class: 'note', text: 'Add two photos of one pose to compare them side by side.' }));
      return box;
    }
    const c = state.compare;
    if (!choices.includes(c.pose)) Object.assign(c, { pose: choices.includes(state.pose) ? state.pose : choices[0], a: null, b: null });
    const list = D.poseOrder(state.photos, c.pose);
    const a = list.find(photo => photo.id === c.a) ?? list[0];
    const b = list.find(photo => photo.id === c.b) ?? list.at(-1);
    const series = D.weightTrend(F.weighIns());
    const unit = F.unitNow();
    const dateOf = photo => names[photo.id].replace(/^\w+ photo, /, '');
    const picker = (which, label, chosen) => {
      const id = `photo-compare-${which}`;
      const select = h('select', { id, 'data-compare': which, 'data-focus': `compare-${which}` },
        list.map(photo => h('option', { value: photo.id, text: dateOf(photo), selected: photo.id === chosen.id || null })));
      select.addEventListener('change', () => { c[which] = select.value; draw(); focusKey(`compare-${which}`); });
      return h('label', { class: 'field', for: id }, h('span', { text: label }), select);
    };
    const half = (photo, which) => {
      const kg = D.photoTrendKg(series, photo.day);
      const img = h('img', { src: thumbUrl(photo), alt: names[photo.id], width: String(photo.width), height: String(photo.height), decoding: 'async' });
      // The thumbnail at once, then the full image (sharper at half the screen).
      S.photoImage(photo.id).then(image => { if (image && img.isConnected) img.src = urlOf(image.image); }).catch(() => {});
      return h('figure', { class: 'photo-half', 'data-compare-photo': which },
        h('button', { class: 'photo-thumb', type: 'button', 'data-photo-open': photo.id, 'data-focus': `compare-open-${which}`, onclick: event => openViewer(photo, event.currentTarget) }, img),
        h('figcaption', {}, h('span', { class: 'photo-half-date', text: D.longDay(photo.day) }),
          h('span', { class: 'photo-half-weight', 'data-compare-weight': which, text: D.photoTrendText(kg, unit) })));
    };
    box.append(
      ...(choices.length > 1 ? poseGroup(() => c.pose, pose => { Object.assign(c, { pose, a: null, b: null }); }, 'Pose to compare', 'photo-compare-pose-label', choices, 'data-compare-pose') : []),
      h('div', { class: 'photo-compare-pickers' }, picker('a', 'First photo', a), picker('b', 'Second photo', b)),
      h('div', { class: 'photo-compare-pair' }, half(a, 'a'), half(b, 'b')));
    return box;
  }

  function exportBlock() {
    const parts = [h('h3', { id: 'photo-export-title', text: 'Export and import' }),
      h('p', { class: 'note', text: 'Photos are not in the backup file. Export them as a ZIP file and keep it somewhere other than this phone.' })];
    const actions = h('div', { class: 'progress-actions' });
    if (state.photos.length) {
      actions.append(h('button', { class: 'button', type: 'button', 'data-photo-export': true, 'data-focus': 'export', disabled: state.busy || null,
        text: `Export photos (${D.exportSizeText(D.exportBytes(state.photos)).replace(/^./, c => c.toLowerCase())})`, onclick: prepareExport }));
    }
    actions.append(h('button', { class: 'button', type: 'button', 'data-photo-import': true, 'data-focus': 'import', disabled: state.busy || null, text: 'Import photos',
      onclick: () => importInput.click() }), importInput);
    parts.push(actions);
    const prepared = state.prepared;
    if (prepared) {
      const label = `Save the ZIP file (${D.mbText(prepared.size)})`;
      parts.push(prepared.share
        ? h('button', { class: 'button button-primary big', type: 'button', 'data-photo-save': 'share', 'data-focus': 'save-zip', disabled: state.busy || null, text: label, onclick: shareZip })
        : h('a', { class: 'button button-primary big', href: prepared.url, download: prepared.name, 'data-photo-save': 'link', 'data-focus': 'save-zip', text: label,
          onclick: () => linkTapped(prepared) }));
      if (prepared.asking) {
        parts.push(h('div', { class: 'photo-ask', role: 'group', 'aria-labelledby': 'photo-ask-title', 'data-photo-ask': true },
          h('p', { id: 'photo-ask-title', class: 'progress-line', text: 'Did the ZIP file save?' }),
          h('div', { class: 'progress-actions' },
            h('button', { class: 'button button-primary', type: 'button', 'data-photo-saved': 'yes', 'data-focus': 'saved-yes', text: 'Yes, it saved', onclick: () => markSaved(prepared) }),
            h('button', { class: 'button', type: 'button', 'data-photo-saved': 'no', 'data-focus': 'saved-no', text: 'Not yet', onclick: () => notYet(prepared) }))));
      }
    }
    if (state.revive) {
      const n = state.revive.items.length;
      parts.push(h('button', { class: 'button', type: 'button', 'data-photo-revive': true, 'data-focus': 'revive', disabled: state.busy || null,
        text: n === 1 ? 'Bring back the photo you deleted' : `Bring back the ${D.fmtInt(n)} photos you deleted`, onclick: reviveDeleted }));
    }
    // How it works inside, closed (UX run U2, 2026-12-19); it stays open across redraws.
    parts.push(h('details', { class: 'progress-more', 'data-photos-how': true, open: section.querySelector('[data-photos-how]')?.open || null },
      h('summary', { 'data-focus': 'how', 'aria-label': 'How this works: Photos', text: 'How this works' }),
      h('p', { class: 'note', text: 'Import puts back the photos this phone does not have. Keep the ZIP file as it is, so Import can read it.' }),
      state.photos.length && !D.photoWarn(D.photoBytes(state.photos)) ? h('p', { class: 'note', 'data-photos-storage': true, text: D.photoStorageText(D.photoBytes(state.photos)) }) : null));
    return h('div', { class: 'photo-section photo-export', 'data-photo-export-block': true }, parts);
  }

  // Settings' Photos row opens history.html?view=body#progress-photos (2026-12-19). The card is drawn after the page, so
  // the browser finds nothing to jump to: once the photos are read and the card is on the page, it is brought into view,
  // its heading gets the focus, and the address loses the # so a reload or Back does not jump again.
  let asked = location.hash === '#progress-photos';
  function reveal() {
    if (!asked || !section.isConnected || !section.getClientRects().length) return;
    asked = false;
    history.replaceState(history.state, '', location.pathname + location.search);
    section.scrollIntoView({ block: 'start' });
    section.querySelector('#progress-photos').focus({ preventScroll: true });
  }

  function draw() {
    if (asked && (state.loaded || state.failed)) requestAnimationFrame(reveal);
    const active = section.contains(document.activeElement) ? document.activeElement?.dataset?.focus ?? null : null;
    release();
    statusNode.textContent = state.status;
    progressNode.textContent = state.progress;
    const parts = [h('div', { class: 'progress-head' }, h('h2', { id: 'progress-photos', tabindex: '-1', 'data-focus': 'title', text: 'Photos' }))];
    if (state.failed) {
      parts.push(h('p', { class: 'food-message', 'data-photos-failed': true, text: 'Your photos could not be read in this browser. Reload the page to try again.' }));
      put(section, parts);
      return;
    }
    if (!state.loaded) {
      parts.push(h('p', { class: 'note', text: 'Reading your photos…' }));
      put(section, parts);
      return;
    }
    const total = state.photos.length;
    const onlyCopy = 'Photos taken here are not in your camera roll. Until you export them, this app has the only copy.';
    if (!total) parts.push(h('p', { class: 'note', 'data-photos-intro': true, text: `Add front, side or back photos to see how you change. ${onlyCopy}` }));
    else {
      const left = D.unexportedCount(state.photos);
      if (left) parts.push(h('p', { class: 'progress-line', 'data-photos-unexported': String(left), text: D.unexportedText(left) }));
      // The first time (D114): until a first export, the card says the app holds the only copy.
      if (!state.lastExport) parts.push(h('p', { class: 'note', 'data-photos-only-copy': true, text: onlyCopy }));
      // The size stands beside its warning ("That is a lot ..."); without one it is under How this works.
      const bytes = D.photoBytes(state.photos);
      if (D.photoWarn(bytes)) parts.push(h('p', { class: 'note', 'data-photos-storage': true, text: D.photoStorageText(bytes) }), h('p', { class: 'note is-warning', 'data-photos-warn': true, text: D.photoWarnText }));
    }
    const skipped = S.skippedPhotos();
    if (skipped) parts.push(h('p', { class: 'note', 'data-photos-skipped': true, text: skipped === 1 ? '1 saved photo could not be read, so it is not shown.' : `${D.fmtInt(skipped)} saved photos could not be read, so they are not shown.` }));
    parts.push(addBlock(), statusNode, progressNode);
    if (total) {
      parts.push(h('button', { class: 'button', type: 'button', 'aria-expanded': String(state.open), 'aria-controls': 'photo-panel', 'data-photos-toggle': true, 'data-focus': 'toggle',
        text: state.open ? 'Hide photos' : `Show photos (${D.fmtInt(total)})`, onclick: () => { state.open = !state.open; draw(); focusKey('toggle'); } }));
      const panel = h('div', { id: 'photo-panel', class: 'photo-panel', 'data-photo-panel': true, hidden: !state.open || null });
      if (state.open) {
        const names = D.photoNames(state.photos, today());
        panel.append(compareBlock(names), gridBlock(names));
      }
      parts.push(panel);
    }
    parts.push(exportBlock());
    put(section, parts);
    if (active === 'title') section.querySelector('#progress-photos').focus({ preventScroll: true });
    else if (active) focusKey(active);
  }

  // ---------- the full-size view: a modal dialog, Escape and Close, focus back to the photo that opened it ----------
  const viewer = h('dialog', { class: 'photo-viewer', 'aria-labelledby': 'photo-viewer-title', 'data-photo-viewer': true });
  document.body.append(viewer);
  let viewerUrl = null;
  let returnTo = null;
  function openViewer(photo, opener) {
    const names = D.photoNames(state.photos, today());
    returnTo = opener ? { open: opener.dataset.photoOpen, focus: opener.dataset.focus ?? null, node: opener } : null;
    if (viewerUrl) URL.revokeObjectURL(viewerUrl);
    viewerUrl = URL.createObjectURL(new Blob([photo.thumb], { type: 'image/jpeg' }));
    const img = h('img', { src: viewerUrl, alt: names[photo.id], width: String(photo.width), height: String(photo.height), 'data-viewer-image': true });
    const kg = D.photoTrendKg(D.weightTrend(F.weighIns()), photo.day);
    const note = h('p', { class: 'note', role: 'status', 'data-viewer-note': true });
    // A photo never exported is the only copy: Delete asks once more (review S8).
    let sure = photo.exported === true;
    const deleteButton = h('button', { class: 'button button-danger', type: 'button', 'data-viewer-delete': true, text: 'Delete photo', onclick: () => {
      if (!sure) {
        sure = true;
        deleteButton.textContent = 'Delete the only copy';
        note.textContent = 'This photo is not exported yet, so this is its only copy. Tap Delete the only copy to delete it.';
        deleteButton.focus();
        return;
      }
      remove(photo);
    } });
    put(viewer, h('div', { class: 'photo-viewer-inner' },
      h('div', { class: 'sheet-top' },
        h('div', {}, h('h2', { id: 'photo-viewer-title', text: names[photo.id] }), h('p', { text: `${D.longDay(photo.day)} · ${D.photoTrendText(kg, F.unitNow())}` })),
        h('button', { class: 'button button-quiet', type: 'button', 'data-viewer-close': true, text: 'Close', autofocus: true, onclick: () => viewer.close() })),
      h('div', { class: 'photo-viewer-frame' }, img), note,
      h('div', { class: 'progress-actions' }, deleteButton)));
    viewer.showModal();
    viewer.querySelector('[data-viewer-close]').focus();
    S.photoImage(photo.id).then(image => {
      if (!viewer.open || !img.isConnected) return;
      if (!image) { note.textContent = 'The full-size picture could not be read. This is the small copy.'; return; }
      const url = URL.createObjectURL(new Blob([image.image], { type: 'image/jpeg' }));
      URL.revokeObjectURL(viewerUrl);
      viewerUrl = url;
      img.src = url;
    }).catch(() => { note.textContent = 'The full-size picture could not be read. This is the small copy.'; });
  }
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => {
    const img = viewer.querySelector('img');
    if (img) img.removeAttribute('src');
    if (viewerUrl) { URL.revokeObjectURL(viewerUrl); viewerUrl = null; }
    F.placeToast?.();   // a toast shown in the view moves back to the page
    const back = returnTo;
    returnTo = null;
    if (!back) return;
    const target = back.node?.isConnected ? back.node : (back.focus && section.querySelector(`[data-focus="${back.focus}"]`)) ||
      section.querySelector(`[data-photo-open="${CSS.escape(back.open ?? '')}"]`) || section.querySelector('[data-focus="toggle"]');
    target?.focus();
  });

  // ---------- privacy (D115, extended in review 2026-12-05): closed when the page is hidden or Progress is left ----------
  function hidePhotos() {
    if (viewer.open) { returnTo = null; viewer.close(); }
    if (!state.open) return;
    state.open = false;
    if (state.loaded) draw();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hidePhotos(); });
  window.addEventListener('pagehide', hidePhotos);
  const box = document.querySelector('[data-progress]');
  if (box && 'MutationObserver' in window) new MutationObserver(() => { if (box.hidden) hidePhotos(); }).observe(box, { attributes: true, attributeFilter: ['hidden'] });

  window.foodPhotos = Object.freeze({
    // The card, drawn again with the current weigh-ins and unit (the compare's trend weights).
    node: () => { if (state.loaded && !state.busy) draw(); return section; },
    refresh: load,
  });
  draw();
})();
