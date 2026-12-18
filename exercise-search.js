// Exercise search, shared by the library's search box and the logger's add-exercise picker (added 2026-12-02).
// Pure: text in, true or false out. Every typed word has to be found in one of the exercise's labels (its name, its
// file name, its equipment and its tags), as part of a word or across a hyphen ("pullup" finds Pull-Ups). Gym
// nicknames and short forms ("ohp", "bss", "skull") are read as what they stand for. A nickname that is also a real
// word ("single", "skull", "traps") keeps the word as one of its meanings, so it only adds results. A pure short form
// ("bb", "db") means only what it stands for, so "bb" doesn't find every dumbbell.
(root => {
  // Nickname: what it stands for. Words in the value must all be found. "a|b" means either a or b will do.
  // Keys of two words are matched before single words ("french press" before "press").
  const NICKNAMES = {
    // Equipment
    db: 'dumbbell', dbs: 'dumbbell', dumbell: 'dumbbell', dumbel: 'dumbbell', dumbells: 'dumbbell',
    bb: 'barbell', bw: 'bodyweight', 'hex bar': 'trapbar',
    // An EZ bar is for curls and triceps extensions; the library lists those under the barbell.
    ez: 'curl|tricepsextension|skull', 'ez bar': 'curl|tricepsextension|skull', ezbar: 'curl|tricepsextension|skull',
    // Whole lifts
    // Words run together ("overheadpress") must be found in one label, so they can't be pieced together from tags.
    ohp: 'overheadpress', military: 'overhead', oh: 'overhead', bp: 'benchpress', cgbp: 'closegripbenchpress',
    rdl: 'romaniandeadlift', rdls: 'romaniandeadlift', sldl: 'stiffleggeddeadlift', dl: 'deadlift', dls: 'deadlift', deads: 'deadlift',
    bss: 'bulgariansplitsquat', lp: 'legpress', ghr: 'gluteham', ght: 'gluteham',
    skull: 'skull|lyingtricepsextension', skulls: 'skull|lyingtricepsextension',
    'french press': 'tricepsextension', pressdown: 'pushdown', pressdowns: 'pushdown',
    crossover: 'cablefly', crossovers: 'cablefly', flies: 'fly', flys: 'fly', flyes: 'fly',
    'farmers walk': 'farmercarry', 'farmer walk': 'farmercarry', 'ab wheel': 'rollout', 'leg raise': 'kneeraise',
    // "chin" is inside "machine", so it means the chin-up. "up" would be found in "Upper Back", so these go as one word.
    chin: 'chinup', chins: 'chinup', 'chin up': 'chinup', 'chin ups': 'chinup', 'pull up': 'pullup', 'pull ups': 'pullup',
    'push up': 'pushup', 'push ups': 'pushup', 'step up': 'stepup', 'step ups': 'stepup',
    'lat raise': 'lateralraise', 'lat raises': 'lateralraise', 'side raise': 'lateralraise', 'side raises': 'lateralraise',
    'lat pull': 'latpull|pulldown', 'lat pulls': 'latpull|pulldown', woodchopper: 'woodchop', woodchoppers: 'woodchop', yates: 'underhand row', hyper: 'hyper|backextension',
    hypers: 'hyper|backextension',
    // One side at a time
    single: 'single|one', one: 'one|single', 1: 'one|single', sa: 'single|one', unilateral: 'single|one',
    '1arm': 'onearm|singlearm', onearm: 'onearm|singlearm', singlearm: 'singlearm|onearm', '1leg': 'singleleg', oneleg: 'singleleg',
    rev: 'reverse',
    // Muscles, as the gym says them
    pecs: 'chest|pec', bis: 'biceps', tris: 'triceps', hammies: 'hamstring', hams: 'hamstring',
    traps: 'upperback|trap|shrug', shoulders: 'delts|shoulder', core: 'abs|obliques|trunk',
    'inner thigh': 'adduct', 'outer thigh': 'abduct',
  };
  // Only these short forms are read the same way inside an exercise's own name ("Incline DB Press").
  const NAME_FORMS = { db: 'dumbbell' };

  // Lowercase words of letters and digits, with accents taken off. "Pull-Ups" gives pull, ups.
  const words = text => String(text ?? '').toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '').match(/[a-z0-9]+/g) ?? [];
  // One label as it is searched: its words run together, so a word can match across a hyphen or a space.
  const label = text => words(text).map(word => NAME_FORMS[word] ?? word).join('');

  // The words as typed: split on spaces only, so a hyphenated word stays one run-together word ("t-bar" is "tbar").
  const typedWords = text => String(text ?? '').toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '').split(/\s+/)
    .map(part => (part.match(/[a-z0-9]+/g) ?? []).join('')).filter(Boolean);
  // A nickname, or the same nickname typed as a plural ("leg raises" as "leg raise"). null when there is none.
  const nickname = key => Object.hasOwn(NICKNAMES, key) ? NICKNAMES[key]
    : key.length > 3 && key.endsWith('s') && Object.hasOwn(NICKNAMES, key.slice(0, -1)) ? NICKNAMES[key.slice(0, -1)] : null;

  // The typed words as slots: each slot is a list of choices, and one of them has to be found.
  function widened(text) {
    const typed = typedWords(text).map(word => NAME_FORMS[word] ?? word);
    const slots = [];
    for (let i = 0; i < typed.length; i++) {
      const pair = i + 1 < typed.length ? nickname(typed[i] + ' ' + typed[i + 1]) : null;
      const meaning = pair ?? nickname(typed[i]);
      if (pair !== null) i++;
      if (meaning === null) slots.push([typed[i]]);
      else slots.push(...meaning.split(' ').map(part => part.split('|')));
    }
    return slots;
  }

  // A plural typed for a singular name still matches: "dips" finds Parallel-Bar Dip, "presses" finds a press.
  // Only words over 3 letters: "abs" must not become "ab", which is inside "cable". Muscle names keep their plural:
  // "lats" as "lat" would find Flat Bench Press, Lateral Raise and every plate-loaded machine.
  const KEEP_PLURAL = new Set(['lats', 'arms', 'abs', 'glutes', 'quads', 'calves', 'delts', 'traps', 'pecs', 'hams', 'biceps', 'triceps',
    'forearms', 'obliques', 'adductors', 'abductors', 'hamstrings', 'flexors']);
  const forms = choice => KEEP_PLURAL.has(choice) ? [choice] : [choice, ...(choice.length > 3 && choice.endsWith('s') ? [choice.slice(0, -1)] : []),
    ...(choice.length > 4 && choice.endsWith('es') ? [choice.slice(0, -2)] : [])];
  const found = (slots, labels) => slots.every(slot => slot.some(choice => forms(choice).some(form => labels.some(text => text.includes(form)))));

  // labels: the exercise's labels, each made with label(). An empty search matches everything.
  function matches(text, labels) {
    const list = Array.isArray(labels) ? labels : [];
    return found(widened(text), list);
  }

  // Joint actions an exercise had before each got one (2026-12-17) and no exercise has now. Typing one still finds it.
  const FORMER = {
    'dumbbell-zottman-curl': ['Forearm Supination', 'Forearm Pronation'],
    clamshell: ['Hip External Rotation'],
  };
  // The labels of an exercise: { name, id, equipment, tags: [labels] }. Any of them may be missing.
  const labels = ({ name, id, equipment, tags } = {}) => [name, id, equipment, ...(Array.isArray(tags) ? tags : []), ...(Object.hasOwn(FORMER, id) ? FORMER[id] : [])]
    .filter(text => typeof text === 'string' && text).map(label).filter(Boolean);

  root.exerciseSearch = { words, label, labels, matches, nicknames: NICKNAMES };
})(window);
