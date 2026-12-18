// The AI coach's one way out (2026-12-17, step E): the saved key, the switch, the month's meter, the record of what was sent,
// and the only request in the app to the model service. No library. One request at a time in all tabs (Web Locks); counted at
// its highest cost before it goes; a timeout, a refusal or a bad answer is never asked again; a busy service or a dropped
// connection is, once or twice. Rules, prices and checks: coach-ai.js. Tests: node tools/test-coach-ai.cjs
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./coach-ai.js') : root.coachAi;
  const K = A.keys;

  const SERVICE = 'https://api.anthropic.com/v1/messages';
  // On this computer's own address every request goes to a stand-in on the same address, so a test can never reach the real
  // service, whatever key it holds (checkKey takes only a made-up one there).
  const LOCAL = '/fake-anthropic/v1/messages';
  const VERSION = '2026-10-21';
  const LOCK = 'workout-optimizer:coach-ai';
  const lockWait = 75000;       // longest wait for another tab's request
  const logMost = 30;
  const logChars = 150000;      // the record of what was sent, all together
  const longestWait = 20000;    // a longer retry-after than this is a "try later"

  // env: what a page has (window's own by default), so the tests can give their own storage, clock, network and locks.
  function makeClient(env) {
    const { storage, locks, fetch, location, secure, now = () => new Date(), online = () => true, pause = ms => new Promise(resolve => setTimeout(resolve, ms)), id = () => crypto.randomUUID() } = env;
    const read = name => { try { return storage.getItem(K[name]); } catch { return null; } };
    const write = (name, value) => storage.setItem(K[name], typeof value === 'string' ? value : JSON.stringify(value));
    const readList = name => { try { const list = JSON.parse(read(name)); return Array.isArray(list) ? list : []; } catch { return []; } };
    const where = { protocol: location.protocol, hostname: location.hostname, secure };
    const supported = Boolean(locks && fetch && typeof AbortController === 'function');

    // ---------- the key and the switch ----------
    const savedKey = () => { const key = read('key'); return key && A.checkKey(key, where).ok ? key : null; };
    function saveKey(raw) {
      const checked = A.checkKey(raw, where);
      if (!checked.ok) return checked;
      try { write('key', checked.key); } catch { return { ok: false, message: 'This phone\'s storage is full, so the key could not be saved.' }; }
      setProblem(null);
      return { ok: true };
    }
    const deleteKey = () => { storage.removeItem(K.key); setProblem(null); };
    const readSettings = () => A.readSettings(read('settings'));
    const saveSettings = changes => { const next = { ...readSettings(), ...changes }; write('settings', next); return next; };
    function setProblem(kind) {
      const { problem } = readSettings();
      if ((problem?.kind ?? null) === kind) return;
      try { saveSettings({ problem: kind ? { kind, at: now().toISOString() } : null }); } catch { /* shown again next time */ }
    }
    // What the pages draw from.
    function state() {
      const key = savedKey();
      const meter = A.readMeter(read('meter'));
      const month = A.monthOf(now());
      return { ...readSettings(), supported, hasKey: Boolean(key), keyText: key ? A.keyLabel(key) : null, month, spent: A.monthIn(meter, month) };
    }

    // ---------- the record of what was sent ----------
    const readLog = () => readList('log');
    function saveLog(record) {
      let list = [record, ...readLog().filter(entry => entry.id !== record.id)].slice(0, logMost);
      while (list.length > 1 && JSON.stringify(list).length > logChars) list = list.slice(0, -1);
      // A full phone loses the record, never the answer, and nothing of the app's own.
      try { write('log', list); } catch { try { storage.removeItem(K.log); } catch { /* nothing to do */ } }
    }

    // ---------- the request ----------
    const header = (reply, name) => { try { return reply.headers.get(name); } catch { return null; } };
    async function once(key, bodyText, timeout, signal) {
      const stop = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; stop.abort(); }, timeout);
      const leave = () => stop.abort();
      signal?.addEventListener('abort', leave);
      try {
        const reply = await fetch(A.isLocal(where) ? LOCAL : SERVICE, { method: 'POST', body: bodyText, signal: stop.signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
          headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': VERSION, 'anthropic-dangerous-direct-browser-access': 'true' } });
        const words = await reply.text();
        let payload = null;
        try { payload = JSON.parse(words); } catch { /* judged by its status */ }
        return { status: reply.status, payload, words, after: Number(header(reply, 'retry-after')) || 0, again: header(reply, 'x-should-retry') };
      } catch {
        return { status: 0, lost: timedOut ? 'timeout' : signal?.aborted ? 'stopped' : 'lost' };
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', leave);
      }
    }

    // Runs one task. prepare(): called once it is this tab's turn; gives { body, read(reply) } or null when the work is no longer
    // needed (another tab did it). tries: how many requests at most. Gives { ok: true, value } or { ok: false, why }.
    async function run(task, prepare, { tries = 2, signal } = {}) {
      const no = why => ({ ok: false, why });
      if (!supported) return no('unsupported');
      if (task !== 'test' && !readSettings().on) return no('off');
      if (!savedKey()) return no('no-key');
      if (!online()) return no('offline');
      const giveUp = new AbortController();
      const timer = setTimeout(() => giveUp.abort(), lockWait);
      signal?.addEventListener('abort', () => giveUp.abort());
      try {
        return await locks.request(LOCK, { signal: giveUp.signal }, async () => { clearTimeout(timer); return turn(task, prepare, tries, signal, no); });
      } catch (error) {
        // Stopped by the owner while queued is 'stopped'; only the wait running out means another tab holds the turn.
        return no(signal?.aborted ? 'stopped' : error?.name === 'AbortError' ? 'waiting' : 'failed');
      } finally { clearTimeout(timer); }
    }
    async function turn(task, prepare, tries, signal, no) {
      const work = await prepare();
      if (!work) return no('not-needed');
      const spec = A.tasks[task];
      const bodyText = JSON.stringify(work.body);
      const key = savedKey();
      // Read again now: the switch or the key may have changed while this tab waited.
      if (!key) return no('no-key');
      if (task !== 'test' && !readSettings().on) return no('off');
      if (A.notAllowed(bodyText, key)) return no('not-allowed');
      const reserve = A.reserveOf(spec.model, new TextEncoder().encode(bodyText).length, work.body.max_tokens);
      for (let attempt = 1; ; attempt++) {
        if (signal?.aborted) return no('stopped');
        const at = now();
        const meter = A.readMeter(read('meter'));
        const stop = A.stopped(meter, task, reserve, at);
        if (stop) return no(stop);
        // Counted first. If it can't be counted, it isn't sent.
        try { write('meter', A.counted(meter, task, reserve, at)); } catch { return no('storage'); }
        const month = A.monthOf(at);
        const record = { id: id(), at: at.toISOString(), task, model: work.body.model, request: bodyText, outcome: 'sent', reply: null, cost: reserve, estimate: true };
        saveLog(record);
        const reply = await once(key, bodyText, spec.timeout, signal);
        const settle = (cost, usage) => { try { write('meter', A.settled(A.readMeter(read('meter')), task, reserve, cost, month, usage)); } catch { /* it stays at its most */ } };
        const finish = (outcome, cost, usage) => {
          if (cost !== null) settle(cost, usage);
          saveLog({ ...record, outcome, reply: reply.words ? reply.words.split(key).join('[key]').slice(0, 20000) : null, cost: cost ?? reserve, estimate: cost === null, ...(usage ? { usage } : {}) });
        };
        let why;
        let retry;
        if (reply.status === 200 && reply.payload) {
          const usage = reply.payload.usage;
          const cost = A.costOf(spec.model, usage);
          const answer = work.read(reply.payload);
          finish(answer.ok ? 'answered' : answer.why, cost, cost === null ? null : usage);
          setProblem(null);
          return answer;
        }
        if (reply.status === 200) { finish('bad-answer', null); return no('bad-answer'); }
        if (reply.lost) {
          // It may have been answered and billed, so it keeps its highest cost and isn't asked again by itself.
          why = reply.lost === 'lost' && !online() ? 'offline' : reply.lost;
          retry = false;
          finish(why, null);
        } else {
          // An error is not billed.
          const failed = A.failure(reply.status, reply.payload);
          why = failed.kind;
          retry = failed.retry && reply.again !== 'false' && reply.after * 1000 <= longestWait;
          finish(why, 0);
          if (A.needsYou[why]) setProblem(why);
        }
        if (!retry || attempt >= tries) return no(why);
        await pause(reply.after ? reply.after * 1000 : Math.min(8000, 1000 * 2 ** (attempt - 1)));
      }
    }
    // The key check: one tiny request with none of your data in it.
    const testKey = () => run('test', () => ({ body: A.body('test'), read: reply => A.readAnswer('test', reply).why === 'refused' ? { ok: false, why: 'refused' } : { ok: true, value: {} } }), { tries: 2 });

    return { state, saveKey, deleteKey, readSettings, saveSettings, run, testKey, readLog, clearLog: () => storage.removeItem(K.log), read, write, readList, supported };
  }

  const api = { makeClient, SERVICE, LOCAL, VERSION, LOCK };
  if (node) module.exports = api;
  else {
    let storage = null;
    try { storage = root.localStorage; } catch { /* no storage: nothing is saved, so nothing is sent */ }
    root.coachAiClient = { ...api, ...makeClient({ storage: storage ?? { getItem: () => null, setItem() { throw new Error('no storage'); }, removeItem() {} }, locks: root.navigator.locks, fetch: root.fetch.bind(root),
      location: root.location, secure: root.isSecureContext, online: () => root.navigator.onLine !== false }) };
  }
})(typeof window === 'object' ? window : globalThis);
