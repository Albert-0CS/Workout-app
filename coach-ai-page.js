// The Coach page (2026-12-17, step E): the notice, the key, chat, the week, the cards, spending and what was sent.
// Every word from the model or the log is set as text (textContent), never as HTML.
(() => {
  'use strict';
  const { coachAi: A, coachAiClient: client, coachAiTasks: tasks, weeklySets: W, workoutStorage: storage } = window;
  const $ = selector => document.querySelector(selector);
  const body = $('[data-coach-body]');
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (name === 'class') node.className = value;
      else if (name === 'onclick') node.addEventListener('click', value);
      else node.setAttribute(name, value === true ? '' : value);
    }
    node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const button = (label, onclick, kind = '') => el('button', { class: `button ${kind}`.trim(), type: 'button', onclick }, label);
  const day = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const clock = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const outside = (href, label) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);

  let toastTimer = 0;
  function toast(message) {
    const box = $('[data-coach-toast]');
    clearTimeout(toastTimer);
    box.textContent = message;
    box.removeAttribute('data-empty');
    toastTimer = setTimeout(() => { box.textContent = ''; box.setAttribute('data-empty', ''); }, 5000);
  }

  const views = ['chat', 'week', 'settings'];
  const asked = new URLSearchParams(location.search).get('view');
  let view = views.includes(asked) ? asked : 'chat';
  let pending = null;       // the chat message on its way: { text, stop }
  let chatError = null;
  let typed = '';
  let making = null;        // the week being made: { stop }
  let weekError = null;
  let replacing = false;
  let keyIssue = '';        // why the saved key was refused, shown at the field (review 1 S10)
  let background = null;    // the page's own work: { stop }, stopped when a message is sent (review 1 S6)
  let writing = false;      // the overview is being written in the background (review 1 S8)
  let snap = null;          // the log as start() read it, for the week's own numbers

  // ---------- what is sent, word for word ----------
  function requestParts(request) {
    const parts = [];
    const add = (label, text) => parts.push(el('p', { class: 'coach-part' }, label), el('pre', { tabindex: 0, 'aria-label': label }, text));
    for (const part of request.system ?? []) add('The instructions', part.text);
    (request.messages ?? []).forEach(message => (message.content ?? []).forEach(part => add(message.role === 'assistant' ? 'An earlier answer' : 'Sent', part.text)));
    const { system, messages, ...rest } = request;
    add('The settings', JSON.stringify(rest, null, 1));
    return parts;
  }
  const fold = (summary, ...inside) => el('details', { class: 'coach-fold' }, el('summary', {}, summary), el('div', { class: 'coach-fold-body' }, ...inside));
  function previewFold() {
    const inside = el('div', { class: 'coach-fold-body' }, el('p', { class: 'coach-muted' }, 'Reading your log…'));
    const details = el('details', { class: 'coach-fold' }, el('summary', {}, 'See exactly what will be sent'), inside);
    details.addEventListener('toggle', async () => {
      if (!details.open) return;
      try {
        const list = await tasks.preview();
        inside.replaceChildren(el('p', { class: 'coach-muted' }, 'Made from your log as it is now. Opening this sends nothing.'),
          ...list.map(({ task, body: request, none }) => fold(A.tasks[task].label, ...(request ? requestParts(request) : [el('p', { class: 'coach-muted' }, none)]))));
      } catch { inside.replaceChildren(el('p', {}, 'Your log could not be read just now. Close this and open it again.')); }
    });
    return details;
  }

  // ---------- the notice and the key ----------
  const fact = (title, ...text) => el('div', { class: 'coach-fact' }, el('h3', {}, title), el('p', {}, ...text));
  function notice() {
    return el('section', { class: 'coach-card', 'aria-labelledby': 'coach-notice' },
      el('h2', { id: 'coach-notice' }, 'Before you turn it on'),
      fact('What it does', 'Writes a weekly overview and a short welcome on training days, settles close calls on your targets, and answers questions. It can suggest a change to your program. Nothing changes until you tap Yes.'),
      fact('What is sent', 'To Anthropic, the company that runs the model: exercise names, each set\'s weight, reps and effort, dates, your program, and the names you gave your program, its days and your workouts, word for word, so keep anything private out of them. Also your calorie and protein targets, your averages for calories, protein, body weight and steps, and what you type in chat. As with any website, Anthropic\'s server also sees your phone\'s internet address and this app\'s web address.'),
      fact('Never sent', 'Photos, notes, the names of foods and body measurements. Your key goes only to Anthropic, to pay for the request.'),
      fact('How long they keep it', 'Anthropic deletes it within 30 days. What its safety checks flag can stay up to 2 years, and their safety scores up to 7. By default it isn\'t used to train models. ',
        outside('https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data', 'Read their terms'), '.'),
      fact('What it costs', 'Your own Anthropic credit pays: an estimated 5 cents a month, plus about 1 cent for each chat message. The app stops before $5.'),
      fact('What it is not', 'A doctor. It doesn\'t answer questions about pain, injury or illness.'),
      previewFold(),
      el('div', { class: 'coach-actions' }, button('Turn on', turnOn, 'button-primary'), el('a', { class: 'button', href: 'index.html' }, 'Not now')));
  }
  function turnOn() {
    try { client.saveSettings({ on: true, agreedAt: new Date().toISOString() }); } catch { toast('This phone\'s storage is full, so that could not be saved.'); return; }
    draw();
    ($('#coach-key') ?? $('.coach-views .button'))?.focus();
  }
  function keyForm() {
    // A text field masked by CSS (-webkit-text-security, coach-ai.css), not a password field (security pass, 2026-12-18):
    // Safari and Chrome ignore autocomplete="off" on a password field and may offer to save the key to iCloud Keychain
    // or Google Password Manager when the form goes away. Marked so password managers leave it alone too. Show unmasks it.
    const input = el('input', { id: 'coach-key', class: 'coach-key-input', type: 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true, 'data-form-type': 'other',
      'aria-describedby': 'coach-key-note coach-key-error', 'aria-invalid': keyIssue ? 'true' : null });
    const reveal = el('button', { class: 'button coach-key-show', type: 'button', 'aria-pressed': 'false', 'aria-controls': 'coach-key' }, 'Show');
    reveal.addEventListener('click', () => {
      const shown = input.classList.toggle('is-shown');
      reveal.setAttribute('aria-pressed', String(shown));
      reveal.textContent = shown ? 'Hide' : 'Show';
    });
    const error = el('p', { class: 'coach-error', id: 'coach-key-error', role: 'alert' }, keyIssue);
    const save = el('button', { class: 'button button-primary', type: 'submit' }, 'Save key');
    const back = replacing && !keyIssue ? button('Cancel', () => { replacing = false; draw(); $('[data-key-replace]')?.focus(); }) : button('Turn off', turnOff);
    const form = el('form', { class: 'coach-form' }, el('label', { for: 'coach-key' }, 'API key'), el('div', { class: 'coach-key-row' }, input, reveal), error, el('div', { class: 'coach-actions' }, save, back));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const saved = client.saveKey(input.value);
      if (!saved.ok) { error.textContent = saved.message; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      input.value = '';
      save.disabled = true;
      save.textContent = 'Checking…';
      const tested = await client.testKey();
      // A key the service refuses is never called saved: the form stays, with the reason at the field.
      if (['key', 'permission', 'blocked'].includes(tested.why)) {
        keyIssue = A.failureText[tested.why];
        replacing = true;
        draw();
        $('#coach-key')?.focus();
        return;
      }
      keyIssue = '';
      replacing = false;
      draw();
      toast(tested.ok ? 'Key saved. It works.' : tested.why === 'credit' ? 'Key saved, but it has no credit yet.' : `Key saved. It couldn't be checked just now: ${(A.failureText[tested.why] ?? '').toLowerCase()}`);
      $('.coach-views .button[aria-pressed="true"]')?.focus();
    });
    const step = (...text) => el('li', {}, ...text);
    return el('section', { class: 'coach-card', 'aria-labelledby': 'coach-key-title' }, el('h2', { id: 'coach-key-title' }, replacing ? 'Replace your key' : 'Add your key'),
      el('p', { id: 'coach-key-note' }, 'A key is a long password that lets this app use your own Anthropic credit. It is kept in this browser on this phone, never in a backup. Any other site published at albert-0cs.github.io could read it too, and so could anyone holding this phone unlocked. So give it a $5 spend limit and an expiry date, as below.'),
      el('ol', { class: 'coach-steps' },
        step('Make an account at the ', outside('https://platform.claude.com', 'Claude Console'), ' and buy $5 of credit under ', outside('https://platform.claude.com/spending/billing', 'Billing'), '.'),
        step('Make a ', outside('https://platform.claude.com/settings/workspaces', 'workspace'), ' for this app and set its monthly ', outside('https://platform.claude.com/spending/spend-limits', 'spend limit'), ' to $5. Then a key that gets out can cost at most $5 a month.'),
        step('Create a ', outside('https://platform.claude.com/keys/api-keys', 'key'), ' in that workspace, with an expiry date. Copy it and paste it here.')),
      el('p', { class: 'coach-muted' }, 'Saving sends one tiny check with none of your data.'), form);
  }
  // Off, with a key or a chat still kept: they can be removed without turning the coach on (review 1 S11).
  function keptCard(state) {
    const chat = tasks.readChat().length;
    if (!state.hasKey && !chat) return null;
    return el('section', { class: 'coach-card', 'aria-labelledby': 'coach-kept' }, el('h2', { id: 'coach-kept' }, 'Still on this phone'),
      state.hasKey ? el('p', {}, `Your key (${state.keyText.replace(/^Key saved \(|\)$/g, '')}) is still on this phone.`) : null,
      chat ? el('p', {}, `${chat} chat ${chat === 1 ? 'message' : 'messages'}.`) : null,
      el('div', { class: 'coach-actions' },
        state.hasKey && twice('Delete key', 'Tap again to delete', () => { client.deleteKey(); draw(); toast('Key deleted from this phone.'); $('#main-content').focus({ preventScroll: true }); }),
        chat && twice('Clear chat', 'Tap again to clear', () => { tasks.clearChat(); resetChat(); draw(); toast('Chat cleared.'); $('#main-content').focus({ preventScroll: true }); })));
  }
  function turnOff() {
    client.saveSettings({ on: false });
    background?.stop.abort();
    keyIssue = '';
    replacing = false;
    draw();
    window.scrollTo(0, 0);
    toast('The AI coach is off. Nothing is sent.');
    $('#main-content').focus({ preventScroll: true });
  }

  // ---------- change cards ----------
  const cardStates = { done: 'Done. It starts with your next workout.', undone: 'Undone. Your program is as it was.', declined: 'Left as it was.', stale: 'Out of date: your program changed. Nothing was done.' };
  function changeCard(id) {
    const card = tasks.readCards().find(other => other.id === id);
    if (!card) return null;
    const titleId = `card-${card.id}`;
    const act = async (run, focus, event) => {
      // One tap does one thing: the card's buttons are off until it is answered (review 2 M2).
      event?.currentTarget?.closest('.coach-change')?.querySelectorAll('button').forEach(node => { node.disabled = true; });
      const result = await run();
      if (result.busy) return;
      draw();
      toast(result.message);
      (document.getElementById(titleId)?.closest('.coach-change')?.querySelector(focus) ?? document.getElementById(titleId))?.focus();
    };
    const side = (label, text) => el('div', {}, el('p', { class: 'coach-muted' }, label), ...text.split('\n').map(line => el('p', { class: 'coach-value' }, line)));
    return el('article', { class: 'coach-change', 'aria-labelledby': titleId, 'data-state': card.state },
      el('h3', { id: titleId, tabindex: -1 }, card.title), el('p', { class: 'coach-muted' }, card.where),
      el('div', { class: 'coach-sides' }, side('Now', card.before), el('span', { class: 'coach-arrow', 'aria-hidden': 'true' }, '→'), side('After', card.after)),
      card.note && el('p', {}, card.note),
      card.state === 'open'
        ? el('div', { class: 'coach-actions' }, button('Yes, change it', event => act(() => tasks.answerCard(id, true), '[data-undo]', event), 'button-primary'), button('No', event => act(() => tasks.answerCard(id, false), null, event)))
        : el('div', { class: 'coach-actions' }, el('p', { class: 'coach-state' }, cardStates[card.state]), card.state === 'done' && card.undo && (() => { const undo = button('Undo', event => act(() => tasks.undoCard(id), null, event)); undo.dataset.undo = ''; return undo; })()));
  }

  // ---------- chat ----------
  // The chat's nodes live as long as the view: the log is one element that only grows, so a screen reader speaks each new
  // message, and the box keeps focus while a message is out (review 1 S5).
  const starters = ['How did my last workout go?', 'Which lifts are stuck?', 'Am I eating enough protein?'];
  let chat = null;
  const resetChat = () => { chat = null; };
  function bubble(entry) {
    return el('li', { class: `coach-message coach-message-${entry.from}`, 'data-id': entry.id ?? '' }, el('p', { class: 'coach-sr' }, entry.from === 'you' ? 'You' : 'Coach'), el('p', { class: 'coach-words' }, entry.text),
      entry.from === 'coach' && entry.local && el('p', { class: 'coach-muted' }, 'A fixed answer from the app.'),
      entry.removed && el('p', { class: 'coach-muted' }, 'A line was left out: it named a number the app has not checked, a web address or your key, or a health matter the coach doesn\'t answer.'),
      entry.refused && el('p', { class: 'coach-muted' }, 'It suggested a change that doesn\'t fit your program, so it isn\'t offered.'),
      entry.cardId && el('div', { class: 'coach-card-slot', 'data-card': entry.cardId }, changeCard(entry.cardId)));
  }
  async function send(text) {
    if (pending || !text.trim()) return;
    background?.stop.abort();   // the owner's message goes first
    const stop = new AbortController();
    pending = { text: text.trim(), stop };
    chatError = null;
    typed = '';
    if (chat) chat.box.value = '';
    draw();
    toEnd();
    const result = await tasks.ask(text, { signal: stop.signal }).catch(() => ({ ok: false, why: 'failed' }));
    pending = null;
    if (!result.ok) { typed = typed || text; chatError = result.why === 'offline' ? 'No signal. Your message is still here.' : A.failureText[result.why] ?? A.failureText.failed; }
    if (chat && !result.ok && !chat.box.value) chat.box.value = typed;
    draw();
    if (view === 'chat') toEnd();
  }
  const toEnd = () => chat?.log.lastElementChild?.scrollIntoView({ block: 'center' });
  function buildChat() {
    const box = el('textarea', { id: 'coach-say', rows: 1, maxlength: A.settings.messageMost, enterkeyhint: 'send', placeholder: 'Ask about your training or food' });
    box.value = typed;
    const grow = () => { box.style.height = 'auto'; box.style.height = `${Math.min(140, box.scrollHeight + 2)}px`; };
    box.addEventListener('input', () => { typed = box.value; grow(); });
    box.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); send(box.value); } });
    const sendButton = el('button', { class: 'button button-primary', type: 'submit' }, 'Send');
    const stopButton = button('Stop', () => pending?.stop.abort());
    const form = el('form', { class: 'coach-say' }, el('label', { class: 'coach-sr', for: 'coach-say' }, 'Your message'), box, sendButton, stopButton);
    form.addEventListener('submit', event => { event.preventDefault(); send(box.value); });
    const empty = el('section', { class: 'coach-empty' }, el('h2', {}, 'Ask about your log'), el('p', {}, 'It sees your program, your next targets, your last workouts and your averages. It can suggest a change, and you decide.'),
      el('div', { class: 'coach-starters' }, ...starters.map(text => button(text, () => send(text)))));
    const log = el('ol', { class: 'coach-log', role: 'log', 'aria-label': 'Chat', 'aria-live': 'polite' });
    const error = el('p', { class: 'coach-error', role: 'alert' });
    const off = el('section', { class: 'coach-card' }, el('h2', {}, 'Chat is off'), el('p', {}, 'You switched chat off, so nothing you type here is sent.'),
      el('div', { class: 'coach-actions' }, button('Open Settings', () => { view = 'settings'; draw(); $('#coach-tasks')?.focus(); })));
    off.querySelector('h2').tabIndex = -1;
    chat = { ended: el('div', { class: 'coach-ended' }), empty, log, error, form, box, sendButton, stopButton, off, grow, root: [] };
    chat.root = [chat.ended, off, empty, log, error, form];
    queueMicrotask(grow);
  }
  // Brings the kept nodes up to date: new messages are added at the end, a changed card is redrawn in its place.
  function drawChat() {
    if (!chat) buildChat();
    if (!chat.root.every(node => node.parentNode === body)) body.replaceChildren(...chat.root);
    const on = client.readSettings().tasks.chat;
    const list = tasks.readChat();
    chat.ended.replaceChildren(...tasks.readCards().filter(card => card.from === 'app' && card.state === 'open').map(card => changeCard(card.id)));
    chat.off.hidden = on;
    chat.form.hidden = !on;
    chat.empty.hidden = !on || Boolean(list.length || pending);
    const have = new Map([...chat.log.children].map(node => [node.dataset.id, node]));
    const ids = new Set(list.map(entry => entry.id));
    for (const [id, node] of have) if (id && id !== 'pending-you' && id !== 'pending-coach' && !ids.has(id)) node.remove();   // chat cleared
    const waitingYou = have.get('pending-you');
    for (const entry of list) {
      const node = have.get(entry.id);
      if (!node) {
        if (waitingYou && waitingYou.isConnected && entry.from === 'you' && waitingYou.querySelector('.coach-words').textContent === entry.text) { waitingYou.dataset.id = entry.id; continue; }
        chat.log.append(bubble(entry));
      } else if (entry.cardId) {
        const slot = node.querySelector(`[data-card="${entry.cardId}"]`);
        const card = tasks.readCards().find(other => other.id === entry.cardId);
        if (slot && card && slot.firstElementChild?.dataset.state !== card.state) slot.replaceChildren(changeCard(entry.cardId));
      }
    }
    const thinking = chat.log.querySelector('[data-id="pending-coach"]');
    if (pending && !chat.log.querySelector('[data-id="pending-you"]') && !thinking) {
      chat.log.append(bubble({ from: 'you', text: pending.text, id: 'pending-you' }));
      const wait = el('li', { class: 'coach-message coach-message-coach', 'data-id': 'pending-coach', 'aria-hidden': 'true' }, el('p', { class: 'coach-words coach-muted' }, 'Reading your log…'));
      chat.log.append(wait);
    }
    if (!pending) { thinking?.remove(); chat.log.querySelector('[data-id="pending-you"]')?.remove(); }
    chat.log.setAttribute('aria-busy', String(Boolean(pending)));
    chat.error.textContent = chatError ?? '';
    chat.sendButton.hidden = Boolean(pending);
    chat.stopButton.hidden = !pending;
  }

  // ---------- the week ----------
  async function makeWeek() {
    if (making) return;
    background?.stop.abort();
    making = { stop: new AbortController() };
    weekError = null;
    draw();
    const result = await tasks.gather().then(snap => tasks.overview(snap, { byHand: true, signal: making.stop.signal })).catch(() => ({ ok: false, why: 'failed' }));
    making = null;
    if (!result.ok && result.why !== 'stopped') weekError = result.why === 'no-week' ? 'No workout was logged in the last full week, so there is nothing to look back on yet.' : A.failureText[result.why] ?? A.failureText.failed;
    draw();
    if (view === 'week') $('.coach-week h2')?.focus();
  }
  const bullets = (title, items) => items.length ? [el('h3', {}, title), el('ul', {}, ...items.map(item => el('li', {}, item)))] : [];
  function weekCard(week, first) {
    return el('section', { class: 'coach-card coach-week' }, el('p', { class: 'coach-muted' }, `${day(week.monday)} to ${day(W.addDays(week.monday, 6))} · ${week.facts}`),
      el('h2', { tabindex: first ? -1 : null }, week.headline || 'Your week'), ...bullets('Went well', week.good ?? []), ...bullets('Keep an eye on', week.watch ?? []),
      ...(week.next ? [el('h3', {}, 'Next week'), el('p', {}, week.next)] : []),
      week.removed ? el('p', { class: 'coach-muted' }, 'A line was left out: it named a number the app has not checked, a web address or your key.') : null, week.cardId && changeCard(week.cardId));
  }
  function weekView() {
    const weeks = [...tasks.readMade().weeks].reverse();
    const monday = W.addDays(W.weekStart(tasks.today()), -7);
    const missing = weeks[0]?.monday !== monday;
    const hasWeek = storage.readWorkouts().some(workout => workout.date >= monday && workout.date < W.addDays(monday, 7));
    // The app's own numbers for the week stay, written or not (review 1 S8).
    let own = '';
    try { own = snap ? window.coachAiData.overview({ ...snap, workouts: storage.readWorkouts() }, monday)?.week ?? '' : ''; } catch { own = ''; }
    const busy = making || writing;
    const top = !missing ? null : el('section', { class: 'coach-card coach-week' },
      own && el('p', { class: 'coach-muted' }, `${day(monday)} to ${day(W.addDays(monday, 6))} · ${own}`),
      el('h2', { tabindex: -1 }, hasWeek ? 'Last week' : 'Your weekly overview'),
      el('p', { role: 'status' }, busy ? 'Writing your overview… This can take up to a minute.' : hasWeek ? 'Last week\'s overview isn\'t written yet.' : 'It is written after a week with at least one workout, Monday to Sunday.'),
      weekError && el('p', { class: 'coach-error', role: 'alert' }, weekError),
      hasWeek && el('div', { class: 'coach-actions' }, making ? button('Stop', () => making?.stop.abort()) : writing ? null : button(weekError ? 'Try again' : 'Write it now', makeWeek, 'button-primary')));
    // The app's own card at the end of a lighter week shows here too (review 1 S12).
    const ended = tasks.readCards().filter(card => card.from === 'app' && card.state === 'open').map(card => changeCard(card.id));
    return [...ended, top, ...weeks.map((week, i) => weekCard(week, !missing && i === 0))];
  }

  // ---------- settings ----------
  const taskWords = { welcome: ['Welcome on training days', 'One or two lines on Home'], close: ['Close calls', 'Settles targets the coach\'s table marks as borderline'], overview: ['Weekly overview', 'Once, after the week ends. Off stops only the automatic one: Write it now still works'], chat: ['Chat', 'Only when you send a message'] };
  function spending(state) {
    const { spent, chat, requests, byTask } = state.spent;
    const cap = A.centsToNano(A.settings.capCents);
    const bar = el('progress', { class: 'coach-meter', max: 100, value: Math.min(100, spent / cap * 100), 'aria-label': `${A.money(spent)} of $5.00 used this month` });
    const rows = Object.entries(byTask).filter(([, cost]) => cost > 0).map(([task, cost]) => el('div', {}, el('dt', {}, A.tasks[task].label), el('dd', {}, A.money(cost))));
    return el('section', { class: 'coach-card', 'aria-labelledby': 'coach-spent' }, el('h2', { id: 'coach-spent' }, 'This month'),
      el('p', { class: 'coach-big' }, A.money(spent), el('span', {}, ' of $5.00')), bar,
      el('p', { class: 'coach-muted' }, `${requests} ${requests === 1 ? 'request' : 'requests'}. The app stops before $5. Chat stops at $4 (${A.money(chat)} so far), so the overview always has room.`),
      rows.length ? el('dl', { class: 'coach-rows' }, ...rows) : null,
      el('p', { class: 'coach-muted' }, 'An estimate from the counts in each reply. A request whose reply is lost counts at its highest cost. Your Console shows the bill.'));
  }
  function sentList() {
    const list = client.readLog();
    const inside = list.map(record => {
      let request = null;
      try { request = JSON.parse(record.request); } catch { /* shown as it is */ }
      const how = record.outcome === 'answered' ? 'answered' : record.outcome === 'sent' ? 'no answer seen' : (A.failureText[record.outcome] ?? record.outcome).replace(/\.$/, '').toLowerCase();
      return fold(`${A.tasks[record.task]?.label ?? record.task}, ${clock(record.at)}`, el('p', { class: 'coach-muted' }, `${how} · ${record.estimate ? 'at most ' : ''}${A.money(record.cost)}`),
        ...(request ? requestParts(request) : [el('pre', { tabindex: 0 }, String(record.request))]), el('p', { class: 'coach-part' }, 'The reply'), el('pre', { tabindex: 0, 'aria-label': 'The reply' }, record.reply ?? 'None.'));
    });
    return el('section', { class: 'coach-card', 'aria-labelledby': 'coach-sent' }, el('h2', { id: 'coach-sent' }, 'See what was sent'),
      el('p', { class: 'coach-muted' }, list.length ? 'The last requests and replies, word for word. Kept on this phone only.' : 'Nothing has been sent yet. Each request will be listed here, word for word.'), ...inside,
      previewFold(), list.length ? el('div', { class: 'coach-actions' }, button('Clear this list', () => { client.clearLog(); draw(); toast('List cleared.'); $('#main-content').focus({ preventScroll: true }); })) : null);
  }
  function twice(label, sure, run, data) {
    let armed = false;
    const node = button(label, () => { if (armed) { run(); return; } armed = true; node.textContent = sure; setTimeout(() => { armed = false; node.textContent = label; }, 5000); });
    if (data) node.dataset[data] = '';
    return node;
  }
  function settingsView(state) {
    const switches = A.taskSwitches.map(task => {
      const input = el('input', { type: 'checkbox', id: `coach-task-${task}`, 'aria-describedby': `coach-task-note-${task}` });
      input.checked = state.tasks[task];
      input.addEventListener('change', () => { client.saveSettings({ tasks: { ...client.readSettings().tasks, [task]: input.checked } }); toast(`${taskWords[task][0]}: ${input.checked ? 'on' : 'off'}.`); });
      return el('div', { class: 'coach-switch' }, el('label', { for: input.id }, el('span', {}, taskWords[task][0])), el('p', { class: 'coach-muted', id: `coach-task-note-${task}` }, taskWords[task][1],
        task === 'close' && !storage.readCoach().on ? '. Needs the on-device coach, in Programs or Settings, which is off.' : ''), input);
    });
    const replace = button('Replace', () => { replacing = true; draw(); $('#coach-key')?.focus(); });
    replace.dataset.keyReplace = '';
    return [spending(state),
      el('section', { class: 'coach-card', 'aria-labelledby': 'coach-tasks' }, el('h2', { id: 'coach-tasks' }, 'What it does'), ...switches),
      replacing ? keyForm() : el('section', { class: 'coach-card', 'aria-labelledby': 'coach-key-row' }, el('h2', { id: 'coach-key-row' }, 'Your key'), el('p', {}, state.keyText),
        el('p', { class: 'coach-muted' }, 'Kept in this browser on this phone, never in a backup. Any other site published at albert-0cs.github.io could read it, and so could anyone holding this phone unlocked. If you lose the phone, delete the key in the Console.'),
        el('div', { class: 'coach-actions' }, replace, twice('Delete key', 'Tap again to delete', () => { client.deleteKey(); view = 'chat'; draw(); toast('Key deleted from this phone.'); $('#coach-key')?.focus(); }))),
      sentList(),
      el('section', { class: 'coach-card', 'aria-labelledby': 'coach-off' }, el('h2', { id: 'coach-off' }, 'Turn it off'), el('p', { class: 'coach-muted' }, 'Nothing more is sent. Your key, chat and overviews stay on this phone until you clear them.'),
        el('div', { class: 'coach-actions' }, button('Turn off', turnOff), twice('Clear chat', 'Tap again to clear', () => { tasks.clearChat(); resetChat(); draw(); toast('Chat cleared.'); $('#main-content').focus({ preventScroll: true }); })))];
  }

  // ---------- drawing ----------
  function problem(state) {
    const box = $('[data-coach-problem]');
    const kind = state.on && state.hasKey && state.problem?.kind;
    box.hidden = !kind;
    if (!kind) { box.replaceChildren(); return; }
    const check = button('Check again', async event => {
      event.currentTarget.disabled = true;
      const tested = await client.testKey();
      draw();
      toast(tested.ok ? 'It works again.' : A.failureText[tested.why] ?? 'It still doesn\'t work.');
      $('[data-check-again]')?.focus();
    });
    check.dataset.checkAgain = '';
    const replace = ['key', 'permission', 'blocked'].includes(kind) && button('Replace key', () => { replacing = true; keyIssue = ''; view = 'settings'; draw(); $('#coach-key')?.focus(); });
    const words = kind === 'credit' ? [A.needsYou.credit, ' ', outside('https://platform.claude.com/spending/billing', 'Add credit'), ', then tap Check again.'] : [A.needsYou[kind]];
    box.replaceChildren(el('p', {}, ...words), el('div', { class: 'coach-actions' }, replace, check));
  }
  // A change of what the coach shows: what stays glides, new cards open, old ones close (pageMotion, app-navigation.js).
  function draw() {
    if (window.pageMotion && body.childElementCount && view !== 'chat') pageMotion.shift(body, drawView, { items: ':scope > *, .coach-card > *' });
    else drawView();
  }
  function drawView() {
    const state = client.state();
    problem(state);
    const open = state.supported && state.on && state.hasKey;
    $('[data-coach-views]').hidden = !open;
    for (const node of document.querySelectorAll('[data-coach-view]')) node.setAttribute('aria-pressed', String(node.dataset.coachView === view));
    body.dataset.view = open && !keyIssue ? view : 'setup';
    if (open && !keyIssue && view === 'chat') { drawChat(); return; }
    const parts = !state.supported ? [el('section', { class: 'coach-card' }, el('h2', {}, 'This browser is too old'), el('p', {}, A.failureText.unsupported))]
      : !state.on ? [notice(), keptCard(state)] : !state.hasKey || keyIssue ? [keyForm()] : view === 'week' ? weekView() : view === 'settings' ? (replacing ? [keyForm()] : settingsView(state)) : [];
    body.replaceChildren(...parts.filter(Boolean));
    if (open && view === 'week') tasks.seeWeeks();
  }
  for (const node of document.querySelectorAll('[data-coach-view]')) node.addEventListener('click', () => {
    if (view === node.dataset.coachView) return;
    const order = [...document.querySelectorAll('[data-coach-view]')].map(each => each.dataset.coachView);
    const forward = order.indexOf(node.dataset.coachView) > order.indexOf(view);
    view = node.dataset.coachView;
    if (!keyIssue) replacing = false;
    history.replaceState(null, '', view === 'chat' ? 'coach.html' : `coach.html?view=${view}`);
    if (window.pageMotion) pageMotion.slide(body, drawView, forward, { frame: null }); else drawView();
  });

  async function start() {
    draw();
    const state = client.state();
    if (!state.on || !state.hasKey) return;
    background = { stop: new AbortController() };
    try {
      snap = await tasks.gather();
      if (tasks.endLighterWeek()) draw();
      const monday = window.coachAiData.lastWeek(snap);
      writing = Boolean(monday && tasks.ready('overview') && !tasks.readMade().weeks.some(week => week.monday === monday));
      if (view === 'week') draw();
      await tasks.background(snap, { signal: background.stop.signal });
    } catch { /* the page works without it */ }
    background = null;
    if (writing) { writing = false; if (view === 'week') draw(); }
  }
  // Another tab: its key, switch, chat or spending. A field being typed in is left alone.
  window.addEventListener('storage', event => {
    if (![null, ...Object.values(A.keys)].includes(event.key) || event.key === A.keys.log || event.key === A.keys.meter || pending || making) return;
    if (document.activeElement?.matches('input, textarea') && client.state().hasKey) return;
    draw();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) draw(); });
  start();
})();
