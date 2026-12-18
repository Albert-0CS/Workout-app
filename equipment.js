// A first draft of each exercise's equipment, from "Programs - Equipment Tags" in the vault. The library doesn't
// record equipment yet, so it is kept here by exercise name. The Program page and the logger both read it: it feeds
// the picker's Equipment filter, and it picks the weight jump an exercise starts with in a program.
(root => {
  const lists = {
    barbell: ['Stiff-Legged Deadlift', 'Romanian Deadlift', 'Barbell Hip Thrust', 'Barbell Back Squat', 'Flat Bench Press', 'Close-Grip Bench Press',
      'Overhead Press', 'Bent-Over Barbell Row', 'T-Bar Row', 'Barbell Shrug', 'Barbell Curls', 'Skullcrushers', 'Barbell Wrist Curl',
      'Conventional Barbell Deadlift', 'Incline Barbell Bench Press',
      "Barbell Front Squat",
      "Barbell Good Morning", "Sumo Deadlift", "Barbell Floor Press",
      "Barbell Glute Bridge", "Barbell Standing Calf Raise",
      "Landmine Squat", "Trap Bar Deadlift", "Barbell Rollout",
      "Barbell Seated Calf Raise", "Half-Kneeling Landmine Press", "Barbell Rear Delt Row",
      "Barbell Wrist Extension", "Reverse Barbell Curl", "Barbell Preacher Curl",
      "Decline Barbell Bench Press", "Barbell Reverse Lunge", "Barbell Walking Lunge", "Barbell Bulgarian Split Squat", "Barbell Step-Up", "Barbell Box Squat",
      "Barbell Hack Squat", "Pendlay Row", "Underhand Barbell Row", "Barbell Upright Row",
      "Seated Barbell Overhead Press", "Barbell Push Press", "Standing Barbell Triceps Extension", "Landmine Rotation",
      "Zercher Squat", "Barbell Lateral Lunge", "Meadows Row", "Barbell Power Clean",
      "Barbell Rack Pull"],
    dumbbell: ['Incline DB Press', 'Incline Dumbbell Press', 'Dumbbell Flyes', 'Lateral Raise', 'Sumo Squat',
      'Dumbbell Bench Press', 'Dumbbell Hammer Curl',
      "One-Arm Dumbbell Row",
      "Dumbbell Side Bend", "Dumbbell Reverse Fly", "Dumbbell Seated Calf Raise", "Dumbbell Overhead Triceps Extension",
      "Dumbbell Goblet Squat", "Dumbbell Bulgarian Split Squat", "Dumbbell Romanian Deadlift", "Seated Dumbbell Shoulder Press", "Dumbbell Curl",
      "Dumbbell Lateral Lunge",
      "Chest-Supported Dumbbell Row", "Dumbbell Pullover", "Dumbbell Triceps Kickback", "Dumbbell Farmer Carry",
      "Dumbbell Wrist Extension", "Incline Dumbbell Fly", "Arnold Press", "Dumbbell Suitcase Carry", "Single-Leg Dumbbell Romanian Deadlift",
      "Dumbbell Bent-Over Row", "Dumbbell Shrug", "Dumbbell Floor Press", "Incline Dumbbell Curl", "Dumbbell Concentration Curl",
      "Dumbbell Preacher Curl", "Dumbbell Zottman Curl", "Dumbbell Lying Triceps Extension", "Dumbbell Reverse Lunge", "Dumbbell Walking Lunge", "Dumbbell Step-Up", "Dumbbell Single-Leg Calf Raise",
      "Dumbbell Hip Thrust", "Dumbbell Front Raise"],
    machine: ['Leg Extension', 'Lying Leg Curl', 'Seated Leg Curl', 'Hip Abduction Machine', 'Hip Adduction Machine',
      'Chest-Supported Machine Row', 'Machine Chest Press', 'Pec Deck Fly', 'Reverse Pec Deck', 'Machine Shoulder Press', 'Machine Preacher Curl',
      'Machine Standing Calf Raise', 'Machine Lateral Raise',
      "Machine Back Extension", "Machine Ab Crunch",
      "Horizontal Leg Press", "Kneeling Machine Leg Curl",
      "Single-Leg Extension",
      "Machine Seated Dip", "Machine Pullover",
      "Machine Glute Kickback",
      "Multi-Hip Machine Hip Flexion", "Machine Rotary Torso",
      "Machine Overhead Triceps Extension",
      "Multi-Hip Machine Abduction",
      "Standing Machine Leg Curl"],
    // Machines you load with plates (decided 2026-11-28). Their jump is the plates you add, counted on both sides.
    plate: ['Leg Press', 'Hack Squat', 'Seated Calf Raise', 'Machine High Row',
      'Machine Incline Chest Press',
      "Machine Hip Thrust",
      "Single-Leg Leg Press",
      "Machine Donkey Calf Raise", "Machine Decline Chest Press",
      "Pendulum Squat", "Machine Belt Squat", "Reverse Hyperextension",
      "Machine Tibialis Raise",
      "Leg Press Calf Raise", "Plate-Loaded Pulldown", "Plate-Loaded Low Row", "Chest-Supported T-Bar Machine Row",
      "Machine Shrug",
      "Plate-Loaded Gripper"],
    cable: ['Lat Pulldown', 'Seated Row', 'Face Pulls', 'Straight-Arm Cable Pulldown', 'Single-Arm Cable Row', 'Standing Cable Fly', 'Single-Arm Cable Lateral Raise',
      'Tricep Pushdowns', 'Triceps Pushdown', 'Overhead Cable Triceps Extension', 'Cable Kickbacks', 'Cable Glute Kickback', 'Cable Crunch', 'Cable Wood Chop', 'Horizontal Cable Wood Chop',
      'Cable Curl', 'Cable Pull-Through', 'Cable Pallof Press', 'Standing Cable Hip Abduction',
      "Cable Wrist Extension", "Standing Cable Hip Adduction",
      "Cable Front Raise",
      "Cable Bayesian Curl",
      "Neutral-Grip Lat Pulldown", "Reverse-Grip Lat Pulldown", "Low-to-High Cable Fly", "Cable Rear Delt Fly", "Rope Hammer Curl",
      "Cable Chest Press", "Single-Arm Cable Chest Press", "Half-Kneeling Single-Arm Lat Pulldown", "Wide-Grip Seated Cable Row", "Cable Rear Delt Row", "Cable Upright Row", "Cable Shrug",
      "Reverse Cable Curl", "Single-Arm Cable Triceps Pushdown", "Cable Triceps Kickback", "Standing Cable Knee Extension", "Cable Belt Squat", "Cable Reverse Crunch",
      "Standing Cable Hip Flexion", "Cable Ankle Dorsiflexion", "Cable Standing Calf Raise", "Standing Cable Leg Curl", "Cross-Body Cable Triceps Extension", "Cable Side Bend",
      "High-to-Low Cable Fly", "Cable Y Raise", "Overhead Cable Curl", "Cable Wrist Curl"],
    smith: ['Smith Machine Split Squat',
      "Smith Machine Hip Thrust",
      "Smith Machine Squat",
      "Smith Machine Calf Raise", "Smith Machine Incline Press",
      "Smith Machine Romanian Deadlift"],
    bodyweight: ['Pull-Ups', 'Calf Raises',
      'Push-Up', 'Nordic Hamstring Curl',
      "Side-Lying Hip Abduction", "Chin-Up", "Wall Tibialis Raise",
      "Bodyweight Glute Bridge", "Parallel-Bar Dip", "Front Plank", "Inverted Row", "Prone Trunk Extension",
      "Clamshell", "Pike Push-Up",
      "Glute-Ham Raise",
      "Copenhagen Plank", "Hanging Knee Raise", "Cossack Squat", "Side Plank",
      "Bodyweight Squat", "Bodyweight Reverse Lunge", "Sliding Leg Curl", "Reverse Crunch"],
  };
  const labels = { barbell: 'Barbell', dumbbell: 'Dumbbell', machine: 'Machine', plate: 'Plate-loaded', cable: 'Cable', smith: 'Smith machine', bodyweight: 'Bodyweight' };
  const plain = text => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const byName = new Map(Object.entries(lists).flatMap(([kind, names]) => names.map(name => [plain(name), kind])));

  // The kind of equipment an exercise uses, from its name. null when the list doesn't have it.
  const of = name => byName.get(plain(name)) ?? null;

  // The one-tap answers for how much the weight goes up by. A weight stack: its usual pin jumps. A plate-loaded
  // machine: one pair of plates, both sides together (2.5s, 5s, 10s, 25s and 45s a side in lb; 1.25s to 20s in kg).
  const stackJumps = unit => unit === 'kg' ? [2.5, 5, 10] : [5, 10, 15];
  const plateJumps = unit => unit === 'kg' ? [2.5, 5, 10, 20, 40] : [5, 10, 20, 50, 90];
  const jumpsFor = (kind, unit) => kind === 'plate' ? plateJumps(unit) : stackJumps(unit);
  // The question that goes with those answers.
  const jumpQuestion = kind => kind === 'plate' ? 'How much do you add each time? Count both sides.' : 'How much does the weight go up by on this machine?';
  // A machine, a plate-loaded machine, a cable, or an exercise the list doesn't know: its jump can't be taken from
  // your setup answers, so you are asked.
  const hasStack = kind => !['barbell', 'dumbbell', 'smith', 'bodyweight'].includes(kind);

  // The weight jump an exercise starts with in a program, as { step, guessed }. A barbell, dumbbell or Smith
  // machine exercise takes your setup answer, and bodyweight has none (null). A plate-loaded machine starts on a pair
  // of 5s (10 lb, or 5 kg: a pair of 2.5s), and anything else on the smallest usual stack jump. guessed says so,
  // because only you know your machine.
  function startingStep(program, name) {
    const kind = of(name);
    if (kind === 'bodyweight') return { step: null, guessed: false };
    if (!hasStack(kind) && program.steps?.[kind]) return { step: { ...program.steps[kind] }, guessed: false };
    return { step: { value: jumpsFor(kind, program.unit)[kind === 'plate' ? 1 : 0], unit: program.unit }, guessed: true };
  }

  // What the logger's − and + move the weight by when the exercise has no jump of its own in your program, as in a
  // free workout (added 2026-12-02). A barbell, dumbbell or Smith machine exercise takes your setup answer when it is
  // in the unit shown. A plate-loaded machine moves by a pair of the smallest usual plates (10 lb or 5 kg), as it
  // starts in a program. Anything else, or an exercise the list doesn't know, moves by 5 lb or 2.5 kg, as before.
  // program: the saved program, or null.
  function freeJump(name, unit, program) {
    const kind = of(name);
    const own = program?.steps?.[kind];
    if (['barbell', 'dumbbell', 'smith'].includes(kind) && own?.unit === unit && Number.isFinite(own.value) && own.value > 0) return own.value;
    return kind === 'plate' ? plateJumps(unit)[1] : stackJumps(unit)[0];
  }

  // What the logger's − and + move the weight by. step: the exercise's own jump (from its plan or your program), or
  // null/undefined. known: it has a plan, or your program has it. An exercise's own jump in the unit shown always
  // wins. A known exercise shown in the other unit moves 5 lb or 2.5 kg, as it always has; only an exercise
  // your program doesn't have (a free workout) takes freeJump.
  function loggerJump({ step, known, name, unit, program }) {
    if (step && step.unit === unit && Number.isFinite(step.value) && step.value > 0) return step.value;
    const jump = known ? NaN : freeJump(name, unit, program);
    return Number.isFinite(jump) && jump > 0 ? jump : unit === 'kg' ? 2.5 : 5;
  }

  root.workoutEquipment = { labels, of, hasStack, stackJumps, plateJumps, jumpsFor, jumpQuestion, startingStep, freeJump, loggerJump };
})(window);
