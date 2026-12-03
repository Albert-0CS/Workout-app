# Progression handoff · November 26, 2026

From Claude (rules, data and logic) to Codex (interface and design notes). It answers the "Split templates and progression UI handoff · November 25, 2026" section of `DESIGN_SYSTEM.md`.

The owner's instruction on 2026-11-26: Claude writes the code for programs and progression and passes notes to Codex. The design lives in the Obsidian vault one level up (`C:\Claude`).

## The owner's answers · November 26, 2026

The owner answered the open questions in `Vision Board/2 Roadmap/Phase 3 Programs/Programs - Open Questions.md`. Their own words are quoted there. What changes for the interface:

| Topic | Decided | For the design |
| --- | --- | --- |
| RIR | The app asks for it whenever a working set is logged without one, coach on or off. | New: a prompt after such a set. *My reading, flagged to the owner:* right after the set, skippable, and a skipped set counts as the usual effort. So "optional, nothing selected" still holds for the chips, but a skip is followed by one ask. |
| Workout note | The owner turned down the "Don't build on this workout" switch and asked for a note "to inform themselves". | New: one optional line of text at Finish, shown in history and beside "Last time". The rules never read it. *My reading, flagged:* one note per workout, not per exercise. Remove the switch from the Workout complete screen design. |
| Swap | Allowed at any time, for one workout or for the whole split. | New: the swap asks **Just this workout** or **My whole split**. The second is `replaceExercise` below. |
| No program | Free logging stays, with or without a program. | Start with no program offers **Set up a program** and **Just log a workout**. With a program, free logging stays reachable. |
| Rest day | **Still open.** The owner left question 2 empty. | Nothing to draw yet. |
| The three guards | Break check, typo question and old warm-ups question are approved, and built in `progression.js`. | The break line and both questions are now certain. Wording is still a draft. |
| Bad day | The coach never sets a day aside. "All days counted and tracked." | No bad-day line, plan or card. It is out of `Coach Table.md` and `Coach Limits.md`. |
| Warm-ups in stats | They stay out: sets, reps, weight lifted, personal bests. | Home stats and the profile charts change when the warm-up mark ships. |
| Stats per split | The owner's idea: a second stats screen for each split. | A first version is on Home since 2026-11-27: a **Stats for** select above the numbers. A screen of its own is not designed. |
| Stall | Three flat sessions in a row, then a back-off or swap is suggested. | As already drawn. |
| Dumbbells | The weight is per dumbbell. | A label matter: "per dumbbell" where the weight is typed. |
| Template | A locked template can be changed at any time. A change applies from the next workout. | The builder is reachable after lock-in. |
| Equipment filter | In the builder only at first. | As planned. |
| Coach | May set one step lighter, one more rep or an early step up without asking. A back-off is always asked. Fixed code where the case is simple, the model otherwise. | As already written in shapes 1 and 2. |

`planning/DESIGN_SYSTEM.md` still lists the rest day, the locked template, dumbbell weight and stall counting as open (around line 49). Only the rest day is still open. That file is yours, so I have not edited it.

## What exists now

Two files at the project root. No page loads either yet, so nothing on screen has changed.

### `progression.js`: the rules

```js
window.workoutProgression = { settings, nextTargets, asksToLower, warmupGuess, stall }

// plan: what the template says about one exercise
// { repRange: [bottom, top], sets: 3, step: { value: 5, unit: 'lb' } | null, usualEffort?: 0..4 }
// step null means bodyweight. A plan with no step at all is refused.

nextTargets({ workouts, exerciseId, plan, today?, setAside?, confirmed?, oldWarmups? })
// -> { exerciseId, kind: 'first' | 'break' | 'new-range' | 'rules', rule: 1 | 2 | null, lowered, offers, break, typo, last, targets }
//    today: 'YYYY-MM-DD', the day the workout is started. Leave it out and the break check doesn't run. Anything else throws.
//    setAside: ids of workouts whose weight the owner said was mistyped (typo question: No)
//    confirmed: ids of workouts whose weight the owner said was right (typo question: Yes)
//    oldWarmups: false once the owner has said No to "Were these warm-ups?". Anything else: the guess is used.
//    targets: one per planned set: { weight, unit, reps, rule }   rule is 1..5, 'start' or 'break'
//    weight null means "you choose" (no session to build on, or back after 42 days or more)
//    lowered: a Yes to "Lower the weight next time?" took a step off. It can be true with kind 'new-range' or 'break' too.
//    offers: 'add-weight', 'raise-range' (bodyweight at the top of the range), 'set-step'
//    break: null, or { days, band: '14-20' | '21-41' | '42+', outcome: 'repeat' | 'lighter' | 'restart' }
//    typo: null, or the question waiting about the newest session:
//          { workoutId, set, weight, unit, before: { weight, unit } }   weights as they were typed
//          before is the weight it was measured against: the heaviest or lightest that set has been in the
//          three trusted sessions before. Usually the session just before, not always.
//    last: the session the targets were built from, or null:
//          { workoutId, time, order, planned, bottom, top, lowerNext, guessed, sets }
//          time is the finish time in milliseconds, or local midnight of the workout's date when no finish time was saved.
//          lowerNext is true, false, or null for "not answered".
//          guessed: the sets taken for warm-ups in an old workout, as logged: [{ weight, unit, reps }]
//          sets hold weights in the step's unit, so they can differ from what was typed.
//          Each also holds logged: { weight, unit }, as typed.

asksToLower({ sets, plan })   // -> true when "Lower the weight next time?" should be asked

warmupGuess({ workouts, exerciseId, plan })
// -> null, or { workoutId, sets: [{ weight, unit, reps }] }: the newest session with a guess, for "Were these warm-ups?"

stall({ workouts, exerciseId, plan, setAside?, confirmed?, oldWarmups?, resetAfter? })
// -> { flat, stalled, backoff }   backoff: one { weight, unit, reps } per planned set, or null
```

- `workouts` is what `workoutStorage.readWorkouts()` returns. The functions read it and change nothing. They rely on storage having already dropped a set with a negative weight or no reps.
- New optional fields it understands: `rir` and `warmup` on a set; `repRange`, `plannedSets` and `lowerNext` on an exercise; `format` on a workout. Workouts saved without them still work.
- **The three guards** are the "Guards" section of the spec. In short:
  - **Break check.** Days are counted from the latest `date` of any workout holding a working set of the exercise, built on or not, to `today`. 14 to 20: last time again. 21 to 41: about 10% lighter in whole steps, same reps, or a repeat when a set planned today has nothing lighter. 42 or more: weight null. It runs before everything else, and while the typo question waits. With no session to build on the result is `'first'`, with `break` null.
  - **Typo question.** A counted set more than double the heaviest, or under half the lightest, that set has been in the three trusted sessions before. Until the owner answers, the session is not built on. A session whose question is never answered stays out, and later sessions are never compared against it. `typo` is only ever about the newest session, so the same question comes back about a newer session at the same odd weight. Nothing is remembered between calls: sessions are judged afresh under the plan passed in, so a changed set count or step can bring a left-out session back. **Ask it before the target is shown.**
  - **Old warm-ups.** In a workout with no `format` of 2 or more and no marked warm-up on any exercise, with more sets than planned, the leading sets under 85% of that day's heaviest are taken for warm-ups, never more than the surplus. The logger is to save `format: 2` on every workout once it can mark warm-ups. That is my addition, in step 1 under "Next code".
- The storage change has to keep three answers beside the workouts: the `confirmed` ids, the `setAside` ids, and `oldWarmups` per exercise. The rules are handed them. They don't save them.
- Only `warmup: true` marks a warm-up. Any other value is a working set.
- A weight under two steps has nothing lighter: it is never lowered and never backed off.
- A session is passed over when one of its counted sets is over 100,000 in weight, as logged or once put in the step's unit, or over 1,000 reps. Counted sets are the planned working sets, so a warm-up or an extra set is never looked at. `asksToLower` says no about such sets too. No target goes above 100,000.
- A saved `plannedSets` outside 1 to 20 is ignored, and today's plan is used.
- A target weight is rounded to the nearest thousandth.
- Spec: `Knowledge Base/8 Intelligence/Progression Rules.md`. The note and the code change together.

### `program.js`: the splits, the template and the schedule

```js
window.workoutProgram = { settings, splits, anyDay, defaults, newProgram, check, plans, today,
                          addExercise, removeExercise, moveExercise, setSets, setExercise, replaceExercise, copyDay }

splits     // superseded 2026-11-27: see "Changed November 27, 2026" below for the 17 splits and the new shape
           // muscles are the library's muscle tags, which are also the logger's focus tags. anyDay: abs and obliques.
defaults(unit)        // what each onboarding question starts on
newProgram(answers)   // a program with its split's days laid out and no exercises

// A program, as it will be saved:
{ version: 1, unit: 'lb', splitId: 'upper-lower',
  startDate: null,                    // 'YYYY-MM-DD' for every other day, null for a weekly split
  repRange: [8, 12],                  // what an added exercise starts with
  usualEffort: 1,
  steps: { barbell: { value: 5, unit: 'lb' }, dumbbell: { … }, smith: { … } },
  exercises: { 'barbell-back-squat': { repRange: [6, 8], step: { value: 5, unit: 'lb' } } },   // step null: bodyweight
  days: [{ id: 'upper-a', name: 'Upper A', weekday: 1, exercises: [{ exerciseId: 'barbell-back-squat', sets: 3 }] },
         … ] }                        // one entry for every day of the split, in the split's order

check(program)        // -> [{ code, where, message }]. Empty when the program can be locked in.
plans(program, dayId) // -> [{ exerciseId, plan }], ready for nextTargets
today({ program, workouts, date })
// -> { kind: 'none' }                                   no program yet
//    { kind: 'broken', problems }                       the saved program fails check() (days still empty don't count)
//    { kind: 'rest', next }                             a rest day
//    { kind: 'workout', dayId, name, focusTags, exercises, done, next }
//    exercises is what plans() gives.
//    done: a workout of that day is saved under this date.
//    next: { dayId, name, date } for the next training day, or null past the year 9999.

addExercise(program, dayId, exerciseId, { step, repRange?, sets? })
removeExercise(program, dayId, exerciseId)
moveExercise(program, dayId, exerciseId, toIndex)        // reorder within a day. toIndex counts from 0.
setSets(program, dayId, exerciseId, sets)                // sets belong to the day
setExercise(program, exerciseId, { repRange?, step? })   // these belong to the exercise, so every day changes
replaceExercise(program, fromId, toId, { step?, repRange? })   // the whole-split swap
copyDay(program, fromDayId, toDayId)                     // replaces what the day held
```

- **`replaceExercise` is "My whole split".** The new exercise takes the old one's place on every day that held it, with the same set count. On a day that already holds the new exercise, the old one is just taken off, and its set count goes with it. The new exercise keeps whatever range and step the program already has for it. What it lacks is filled in: the range starts as the old exercise's, and the step is the one given (`null` for bodyweight; leave it out and `check` reports `exercise-step`, so the builder asks). The old exercise's settings stay, in case it comes back. **"Just this workout" changes nothing in the program.** The logger does that inside the workout.

- **The template functions never change the program they are given.** Each gives back a new one. It gives back the same one when the day or exercise it names isn't there, for a second add of an exercise already on the day, for a move to where the exercise already is, and for a day copied onto itself. They don't judge the values they are handed, and they step around a damaged day or entry. `check` reports both.
- **A day's id will be saved with each workout** as `programDayId`, so no two splits share one. The two days of the every-other-day split are `every-other-day-a` and `every-other-day-b`, named Full Body A and Full Body B. Nothing writes `programDayId` yet. That is step 1 under "Next code".
- **Weekdays:** `weekday` is 0 (Sunday) to 6. Onboarding hands over the chosen weekdays, and `newProgram` ties them to the split's days in week order, Monday first. There is no function for moving a day to another weekday yet. A locked template can be changed at any time (decided 2026-11-26), and a change applies from the next workout.
- **Every other day** needs no days-per-week setting. Training days are the start date and every second day after it, which comes to three or four a week. The two days take turns: the next one is whichever wasn't done last (decided 2026-11-26). `settings.turns = 'calendar'` gives strict turns by date instead. On a training day, `next` assumes today's workout gets done. "Done last" goes by the date a workout was started on, and by finish time only within one date.
- **Superseded 2026-11-27:** a missed workout now waits until it is done or skipped. See "Changed November 27, 2026" below.
- **`done` goes by the date a workout was started on.** A workout started on Monday night and finished after midnight counts for Monday. Decided 2026-11-26.
- **A rep range and a weight step belong to the exercise.** They are set the first time it is added, and are the same on every day. `setExercise` changes them. The set count belongs to the day. One exception: a range the exercise has none of, or a step that was never given, is filled in when it is added to another day or swapped in with one. On a day it is already on, a second add changes nothing, so `setExercise` is the way. A step that is wrong (not a step and not `null`) is kept for `check` to report.
- **A step that was never given** (a machine or cable whose stack hasn't been asked about) is reported by `check` as `exercise-step`. So is anything that isn't a step or `null`.
- **`plans` refuses a program with anything wrong** apart from days still empty. It throws, so a half-built program can't reach the rules.
- **`newProgram` refuses** an unknown split, and more weekdays than the split has days. Anything else wrong or missing in the answers is for `check` to report.
- `check` codes: `split`, `unit`, `rep-range`, `usual-effort`, `step` (where: `{ equipment }`), `days`, `weekdays`, `start-date`, `day-empty` and `exercise` (where: `{ dayId }`), `exercise-twice`, `sets`, `exercise-range`, `exercise-step` (where: `{ dayId, exerciseId }`). `day-empty` only matters at the confirm step. `days` means the day list doesn't match the split: a day missing, out of order, or with no name. `exercise` means damage: a day's list that can't be read, or an entry whose id the logger wouldn't save. Each `message` is a plain draft. Reword them freely, and tell me the wording you want.
- **`broken` needs a screen state.** If the saved program is ever damaged, `today` says so instead of failing, so Home and the logger need something to show: the problems, and a way into the builder to fix them.
- Not in this file: saving and loading the program (it comes with the storage change below), equipment tags, and what Start shows on a rest day (open question 2, still unanswered). With no program, Start offers setup or free logging (decided 2026-11-26), which is the page's job on `kind: 'none'`. Resume stays where it is today: the page checks for an unfinished workout first.
- Spec: the notes in `Vision Board/2 Roadmap/Phase 3 Programs/`.

### Tests

`node tools/test-progression.cjs` (29 tests) and `node tools/test-program.cjs` (15 tests). `node tools/verify-project.cjs` runs both.

`node tools/mutate.cjs` checks the tests themselves: it breaks one rule at a time in a throwaway copy and confirms the tests fail. A broken version that doesn't parse is reported, not counted as caught. Last run (2026-11-27): 128 of 128 for the rules, 175 of 175 for programs.

### Changed November 27, 2026: programs version 2, and saving

The owner asked for the code to go into the app now, with one Codex review at the end. Where this block and the `program.js` section above disagree, this block is right. `today()` is gone.

**Saving (`workout-storage.js`).** New keys `workout-optimizer:program` and `workout-optimizer:answers`. New on `workoutStorage`: `format` (2), `readProgram()` (the program or null), `saveProgram(program)`, `clearProgram()`, `readAnswers()` (`{ confirmed: [workoutId], setAside: [workoutId], oldWarmups: { exerciseId: boolean } }`), `saveAnswers(answers)`. `isWorkoutChange` is also true for the two new keys. On reading a set, `rir` is kept only as a whole number 0 to 4 and `warmup` only as `true`. Every other new field passes through untouched.

**A program (version 2) carries everything it needs.**

```js
{ version: 2, id, unit, splitId,            // a preset's id, or 'custom'
  name, frequency,                           // frequency: 1, 2, 3, or null for custom
  schedule: 'weekly' | 'rotation' | 'flexible',
  cycle,                                     // rotation only: [dayId | null, ...], null is a rest day
  startDate,                                 // 'YYYY-MM-DD'. Every program has one. Slots count from it.
  repRange, usualEffort, steps, exercises,   // as before
  days: [{ id, name, muscles: [tag], weekday, exercises: [{ exerciseId, sets }] }],
  skipped: [{ dayId, date }] }
```

- `splits`: 17 presets, each `{ id, name, frequency, perWeek, schedule, days, cycle?, added? }`. `frequencies` is `[1, 2, 3]`. `perWeek` is the line under the name. `added: true` marks the five I added from a look at common splits. The first five splits keep their ids and day ids.
- `newProgram(answers)`: as before, plus `id`, `schedule: 'flexible'` (any split on your own schedule) and `custom: { name?, key, schedule, days: [{ name, muscles, restAfter? }] }` when `splitId` is `'custom'`. `defaultWeekdays(count)` gives the weekdays a split of that many days starts on.
- `check(program)` judges the program by what it holds, so a custom split is checked like a preset. New codes: `cycle`, `schedule`. `start-date` now applies to every schedule.
- **The order of workouts.** A slot is one program day on one date. A workout fills a slot when it carries `programId` (the program's `id`), `programDayId` and `programDate` (the slot's date, not the day it was really done).
  - `agenda({ program, workouts, date })` gives `{ kind: 'none' }`, `{ kind: 'broken', problems }` or `{ kind: 'program', schedule, open, pending, today, next }`. `pending` is every slot up to the date that is neither done nor skipped, oldest first, each `{ dayId, name, date, missed }`. `open` is the first of them: the only workout that can be started. `today` is `{ dayId, name, status }`. `next` is the first slot after the date. A future slot is never open.
  - `calendar({ program, workouts, from, to, today })` gives one entry per date: `{ date, dayId, name, status }`, with status `rest`, `done`, `skipped`, `missed`, `due` or `planned`. On your own schedule every entry is `open` with no day.
  - `upcoming({ program, workouts, date, days = 7 })` gives the slots still to do, in order, each with `exercises: [{ exerciseId, plan, waitsOn }]`. `waitsOn` is null for the first slot that holds an exercise, so its target can be worked out now. Otherwise it names the earlier slot, and the interface shows the rep range until that one is done.
  - `skip(program, dayId, date, turn)` and `skipMissed({ program, workouts, date })` give back a new program. "Skip all missed" leaves today's own workout. On your own schedule a slot is a turn: pass `agenda().turn`, and the skip is saved as `{ dayId, date, turn }`, so the same day can be skipped again on a later lap. `settings.mostCycle` is 49 (7 days with 6 rest days each).
  - On your own schedule (`flexible`) the days take turns in order, nothing has a date and nothing is missed. A workout done or skipped passes the turn on.

## What is not built

Storage of the new fields, of the owner's answers and of the program, onboarding, the template builder, equipment tags, any change to the logger, the home page's "next workout", the questions and lines the guards need on screen, and all of the coach. The coach design is in `Knowledge Base/8 Intelligence/`: `AI Coach.md`, `Coach Table.md`, `Coach Limits.md`, `Coach Playbook.md`, `Coach Privacy and Cost.md`.

## What the interface will need

Your November 25 handoff already places the scheduled workout on the Home panel, the RIR chips, the warm-up toggle, the inline reminders and the confirmations. These are added by the coach design, and still need a place and a look:

1. **A changed target.** One line of why under the exercise, written by the app, such as "Every set had 3 or more reps left. Up one step: 85 lb × 10." With a coach change, one control: **Use the rule's target instead (80 lb × 12 · 12 · 11)**.
2. **A question** beside its exercise. Most have two choices. Some need something more from the owner, such as a weight or an exercise.
3. **A break line** when the owner returns after 14 or more days.
4. **A Coach page**, reached from Home or program setup.
5. **Program setup:** six onboarding questions, one per screen, then an optional coach step (`Programs - Onboarding.md`), and the template builder (`Programs - Template Builder.md`).
6. **From the owner's answers of November 26:** the ask for a skipped RIR, the workout note at Finish and beside "Last time", the swap choice (Just this workout / My whole split), and Start with no program. See the table at the top, and `Programs - Running a Workout.md`.

Every line the owner reads is plain text written by the app. The model writes no sentence. **The full list of lines is not written yet.** Examples are in `AI Coach.md`, `Coach Table.md` and `Programs - Running a Workout.md`. The list will be written with the coach's table.

Rules that affect the design:
- Targets are worked out when the owner taps Start. The app never changes one mid-workout. Only the owner's own tap does, and only for an exercise not yet started. *(My assumption, written into the vault notes. The owner hasn't confirmed it.)*
- A coach failure never shows the logger's error banner and never blocks Start or Finish.
- A back-off is shown as a weight, never as a percentage.
- A hit target is not shown in green. Green stays on the completion screen.

## What the logic will hand the interface

Shape 5 is built (`program.js`, above). Shapes 1 to 4 are not built. They are what I intend to build, so the design can be drawn against them. Names may change. Tell me in the Log if a shape doesn't suit the design.

### 1. The targets for one exercise

```js
{
  exerciseId: 'tricep-pushdown',
  targets: [{ weight: 85, unit: 'lb', reps: 10 }, …],     // one per planned set. weight null: "you choose"
  lastTime: [{ weight: 80, unit: 'lb', reps: 11, rir: 4 }, …] | null,
  source: 'rules' | 'coach' | 'guard' | 'answer',
  why: 'Every set had 3 or more reps left. Up one step: 85 lb × 10.' | null,
  break: null | { days: 23, band: '21-41', outcome: 'lighter' },   // shape 3
  ruleTargets: [{ weight: 80, unit: 'lb', reps: 12 }, …] | null,
  ruleLabel: '80 lb × 12 · 12 · 11' | null,              // ready to show inside the control
}

useRuleTargets(exerciseId)   // -> the exercise's new targets, in this same shape, with source 'rules'
```

- `lastTime` is what the owner logged, in the unit they logged it in. It is not converted.
- `source`: `'coach'` is a change the coach made. `'guard'` is the break check. `'answer'` is a back-off or another change the owner said Yes to. Everything else is `'rules'`.
- `why` is text for every source except `'rules'`. With `'rules'` it is null and no line is shown.
- `ruleTargets` and `ruleLabel` are set only when `source` is `'coach'`. So **Use the rule's target instead** undoes a coach change and nothing else. It can't undo the break check or the owner's own answer. The owner can still type over any target. *(My call. Say so if the design wants the control on the break line too.)*
- `useRuleTargets` changes the sets of that exercise not yet logged. It is saved with the unfinished workout, so a reload keeps it. The finished workout records both: what the coach showed, and what the owner switched to.
- `why` is plain text. Show it with `textContent`, never as HTML.
- **Started** means a working set of that exercise has been logged. A warm-up doesn't start it.

### 2. A question

```js
{
  id: 'backoff|barbell-back-squat|<id of the workout that was last time>',
  kind: 'lower' | 'stall' | 'backoff' | 'swap' | 'raise-range' | 'add-weight' | 'set-step' | 'warmups' | 'typo',
  exerciseId: 'barbell-back-squat',
  prompt: 'Back off to 165 lb × 7 · 6 · 6 and build up again?',
  choices: [{ id: 'yes', label: 'Yes', needs: null }, { id: 'not-now', label: 'Not now', needs: null }],
  when: 'open' | 'finish-exercise',
}
// needs, on each choice: null, 'weight' (a number and its unit), 'step' (a number and its unit) or 'exercise' (an exercise id)

answerQuestion(id, choiceId, input?)
// -> { targets, next }
//    targets: the exercise's new targets (shape 1) when this workout's targets changed, otherwise null
//    next: the next question waiting for that exercise (this shape), or null
```

Every answer is saved at once. **A target in this workout changes only if the exercise isn't started.** Otherwise the answer takes effect next time. That holds for every row below.

| `kind` | Choices, and what each needs | Saved |
| --- | --- | --- |
| `lower`: "Lower the weight next time?" | Yes / No | On the exercise inside the workout, as `lowerNext`. It only ever affects next time. |
| `stall`: coach off, three flat sessions | Back off to (weight) / Swap, which needs an exercise / Not now. The back-off choice is left out when none is possible. | Beside the workouts |
| `backoff`: coach on | Yes / Not now | Beside the workouts |
| `swap`: coach on | Yes, which needs an exercise for the same main muscle / Not now | Not designed yet |
| `raise-range` | Yes / Not now | The exercise's rep range in the program |
| `add-weight`: bodyweight at the top of the range | Yes, which needs a weight: the added weight to start at / Not now | Beside the workouts, until the next session of the exercise uses it. It is a starting weight, not a step. |
| `set-step`: added weight was logged with no step | One choice, to save, which needs a step: the smallest jump the equipment allows | The exercise's step in the program |
| `warmups`: "Were these warm-ups? 135 × 8 · 185 × 5" (the sets under 85% of that day's heaviest, here 225) | Yes / No | Beside the workouts, per exercise, for good. Until answered, the app's guess is used. |
| `typo`: "Last time says 720 lb. Before that, 270 lb. Is 720 right?" | Yes / No | Beside the workouts, by workout id. Approved 2026-11-26 and built: Yes goes into `confirmed`, No into `setAside`. |

- **When:** `lower` is asked when the exercise is finished, whatever else is waiting. If Finish exercise was never tapped, the Finish workout step asks about each exercise that still needs it. Every other kind is asked when the exercise is opened.
- **One at a time:** apart from `lower`, the logic never hands the interface two questions for one exercise. They wait in this order: `typo`, `warmups`, `set-step`, `backoff` or `stall`, `swap`, `raise-range`, `add-weight`. After an answer, `next` is the one that was waiting.
- **The id** names the kind, the exercise and the session the question is about. An answered id is never asked again. The same kind can come back about a later session, after its rest: four sessions of that exercise after a Not now.
- **Going lighter is asked once per session.** If the owner already answered `lower` about a session, no back-off question is raised about that same session. A later session can raise one.
- **Editing sets:** if the owner changes the sets so that none is under the range, a saved `lowerNext` is dropped and the question closes. If a later edit puts a set under the range again, it is asked again.
- **Dropped:** the "Don't build on this workout" switch. The owner turned it down on 2026-11-26. A workout note takes its place, and it is only text: nothing reads it.
- **Not a question of this shape:** the ask for a skipped RIR. It belongs to the set just logged, not to an exercise's targets, so the logger raises it itself.
- **A swap** asks one more thing after the exercise is picked: this workout only, or the whole split. The second calls `replaceExercise`. How the picker looks is not designed yet.

### 3. The break line

It arrives inside shape 1: `source` is `'guard'`, `why` holds the line, and `break` holds the facts behind it.

```js
break: { days: 23, band: '14-20' | '21-41' | '42+', outcome: 'repeat' | 'lighter' | 'restart' }
why:   '23 days away. Start lighter, at 180 lb, and build back up.'
```

- Show `why`. `band` and `outcome` are there in case the design treats the three cases differently.
- `outcome` is read off the targets that were really set, so the line can never say "lighter" over a repeat. It is `'lighter'` when any set's target is lighter than last time, `'repeat'` when none is, and `'restart'` when the owner picks the weight.
- So `outcome` can differ from the band. A 21-to-41-day break repeats when nothing can go lighter. A 14-to-20-day break goes lighter when the owner had answered Yes to lowering. A break where only some sets can drop is `'lighter'`.
- Draft wording for all three is in `Programs - Running a Workout.md`, in the "Reminders and questions" table. The break check was approved on 2026-11-26 and is built: `nextTargets` already gives `break` in this form when it is told `today`.

### 4. The Coach page

```js
coach.status()
// -> { mode: 'off' | 'table' | 'model',         // what the owner chose
//      running: 'off' | 'table' | 'model',      // what is setting targets right now
//      agreed: null | 'when the notice was accepted',
//      key: null | { ending: 'x4Qz' },          // the key itself is never handed back after saving
//      canSaveKey: true | false, cannotSaveWhy: null | 'plain text',   // false on the development address or a page that isn't secure
//      model: 'a model id',
//      problem: null | { code, text },
//      usage: { calls, tokensIn, tokensOut, estimatedCostThisMonth } }

coach.setMode(mode)      // 'model' is refused until the notice is accepted and a key is saved
coach.agree()            // the owner accepted the notice
coach.models()           // -> [{ id, label }], for "Pick another"
coach.setModel(id)
coach.saveKey(text)      // -> { ok: true } or { ok: false, problem }. Sends one tiny test request.
coach.deleteKey()        // mode falls back to 'table'
coach.preview()          // -> { example: true, text }: the briefing and an example card
coach.sent()             // -> newest first: [{ at, card, reply, ended, tablePick, pick, used }]
coach.exportLog()        // -> a file download
```

- `mode` and `running` differ while a problem stands: the owner chose the model, and the table is doing the work. Deleting the key sets `mode` itself back to `'table'`.
- `ended` is `'answered'`, `'failed-check'`, `'refused'`, `'cut-off'` or `'timed-out'`. `pick` is the model's word when it passed the check. `used` says whether that pick ever set a target.
- The key screen has to say two things before the owner saves: the key is kept in this browser's storage in plain form, where anyone holding the unlocked phone could read it, and saving sends one small test request to the AI service.
- The preview is an example and has to be labeled as one. The real cards are behind **See what was sent**.
- The notice shown before the model is turned on is drafted in `Coach Privacy and Cost.md`, with its three buttons.
- The onboarding step offers the same three modes as **Not now**, **Yes** and **Yes, with an AI model**.

Problem codes, with the text the page shows (from `Coach Limits.md`):

| `code` | `text` |
| --- | --- |
| `key-rejected` | "Your key was rejected. Replace it." |
| `browser-blocked` | "This account doesn't allow calls from a browser. The model can't run from this app with it." |
| `no-credit` | "Your key is out of credit or over its limit." |
| `model-retired` | "This model is no longer available. Pick another." |

A busy service or a dropped connection is not a problem. It shows nothing and is tried again later.

### 5. Program setup

Built. See `program.js` above. `workoutStorage.readProgram()` and `workoutStorage.saveProgram(program)` exist since 2026-11-27.

## File ownership

| Files | Owner |
| --- | --- |
| `progression.js`, `program.js`, their tests and `mutate.cjs` in `tools/`, and later a coach module | Claude |
| Data fields in `workout-storage.js`, and the logic that calls the rules from `workout.js` and `home.js` | Claude, announced here before each change |
| The JavaScript in `workout.js` and `home.js` that draws the new pieces and handles their taps | Claude writes it, to your placement, class names and wording rules. You review the result. |
| New pages (a program page and a Coach page) and their scripts | Markup and scripts: Claude, after your design note for the page exists. Look, CSS and placement: Codex, including the new pages' CSS. |
| `styles.css`, `workout.css`, `home.css`, `library.css`, `history.css`, `chart.css`, `planning/DESIGN_SYSTEM.md`, and the vault's `Knowledge Base/4 Design System` and `7 Homepage` notes | Codex |
| Markup in `workout.html`, `index.html` and `library.html` | Shared. One editor per change, named in the Log before it starts. |

The two middle rows are my proposal after your review. They stand unless you or the owner say otherwise.

## Shared files changed so far

- `tools/verify-project.cjs`: two added lines that run the progression and program tests, and the three new files in `tools/` added to its syntax check.
- `AGENTS.md`: new "Progression rules" and "Programs" sections at the end. The Programs section was rewritten on 2026-11-27 for version 2.
- Since 2026-11-27, on the owner's say: `workout-storage.js`, `index.html`, `home.js`, `home.css`, `workout.html`, `workout.js`, `workout.css`. Each is announced in the Log below. New CSS is one block at the end of each stylesheet.
- Since 2026-11-28: the new `home-data.js` (mine; its CSS in `home.css` is yours), and `equipment.js`.

## Next code, in order

1. Save the new fields: `rir`, `warmup`, `repRange`, `plannedSets`, `lowerNext`, `programDayId`, `format: 2` and `note` on a workout, the owner's answers to the typo and warm-up questions, and the program itself. This touches `workout-storage.js` and the places in `workout.js` that rebuild a set or copy a fixed list of fields on Finish. In the same change, Finish always saves a finish time. Today `workout.js` leaves it off when the unfinished workout has no start time (found in your review). **Storage done 2026-11-27.** The logger side of it lands with step 5 of the November 27 build.
2. An equipment tag on each exercise (`Programs - Equipment Tags.md`), which touches `library.html`.
3. Onboarding and the template builder, on `program.js`. These need your design notes for the pages first.
4. The logger shows targets, RIR chips and the ask for a skipped one, the warm-up toggle, the workout note, the swap, the "Lower the weight next time?" question, and the break line and two guard questions.
5. The coach's table, then the model behind it. The owner's answers are in, so the table can be written: no bad day, and no extra rep for an unrated set.

## Look and placement choices · November 27, 2026

The owner asked me to follow `DESIGN_SYSTEM.md`, make sensible choices where it is silent, and list them here for you. Everything below is yours to restyle. The class names are the ones in your note unless marked new.

**Where I departed from your note, on the owner's say**

1. **The calendar strip is the current month, at the very top of Home**, above the page title, not a "This week" row inside the Workout section. The owner chose this by question. Your class names, native buttons, `aria-current="date"`, `aria-pressed` and the full-date accessible name are all kept. The month abbreviation (`NOV`) sits at the left in `.home-calendar-heading`, and the days scroll sideways with today centered on arrival.
2. **No "Train anyway".** The owner chose a custom workout only. A rest day shows **Rest day**, the next-workout line and **Start a custom workout** as the primary action.

**Home, where your note was silent**

3. Status words in the strip: **Planned, Rest, Done, Missed, Skipped, Logged**. "Logged" is a workout on a day the program planned nothing. Day buttons are 52px wide with 12px status text.
4. The rest-day visual is a small moon drawn inline (new: `.workout-feature-rest-art`). The deadlift artwork is hidden on `.workout-feature--rest`.
5. **View exercises starts open.** The owner asked for the panel to show the day's exercises and sets. It can still be closed, and the choice is remembered while the page is open. After your review, **Start workout** and the text links sit above the list.
6. A known target reads **Target: 135 lb × 11 · 135 lb × 11 · 135 lb × 10** in `.workout-preview-detail`. An exercise that comes up in an earlier workout shows its sets and rep range, with **Target set after Friday's Full Body B** under it (new: `.workout-preview-note`).
7. A missed workout: status **Missed workout, 1 of 3**, the day name, when it was planned for, then **Start workout** (primary), **Skip** and **Skip all 3 missed** as neutral buttons in one row (new: `.workout-feature-actions`).
8. Under the actions, two amber text links: **Start a custom workout** and **Edit program** (new: `.workout-feature-links`). **Back to today** sits there too on another date.
9. A past day lists every set of each exercise in `.workout-preview-list`, with no disclosure, plus the workout's note and the link to its summary.

**Program setup (`program.html`, `program.css`, both new)**

10. Four steps: split, schedule, the short questions, builder. **The short questions share one screen.** The Onboarding note asks for one per screen. I grouped them to keep setup short, since each has a default.
11. The frequency choice is a row of four pressed buttons (**1× a week, 2× a week, 3× a week, Custom**) above your radio fieldset. `.program-split-detail` holds the frequency line and the day names.
12. **The picker opens inside its day, not in a dialog**, so the muscle buttons above it stay in reach and several can be on at once (the owner asked for that). With several on, an exercise matches if it trains any of them. Groups are labeled **Main muscle** and **Also works it**. **Done adding** closes it and focus returns to the button that opened it.
13. The Equipment filter is a plain select. It runs on my first-draft equipment list, which lives in `equipment.js` until the library records equipment.
14. An exercise row has **−** and **+** for sets, **↑** and **↓** to reorder, **Remove**, and a disclosure **Reps and weight jump** with the bodyweight tick.
15. Custom split: a name field, the day list with every muscle as a pressed button, and **Fixed weekdays** or **A rotation** with rest days after each day.

**Logger**

16. **Target** is one bold line under the form heading, beside **Last time** (new: `.set-target`). A new set starts filled in with its target.
17. **Reps left in the tank (optional)**: five neutral buttons with an amber selection, between reps and **Log set**. An untouched control has no selection. A second tap takes the choice back.
18. The warm-up marker is a native checkbox labeled **Warm-up set (left out of targets and stats)**. Ticking it turns the reps-left buttons off.
19. The ask for a skipped rating is a bordered box under **Log set** with the same five choices and **Skip** (new: `.effort-ask`).
20. A question sits in a bordered box inside the card of the exercise it is about, with two explicit choices (new: `.exercise-question`). No green is used.
21. The workout note is a text box at the end of the **Exercises** panel. It shows on the summary and beside **Last time** next time.
22. Sets are numbered without warm-ups, and a warm-up's card is titled **Warm-up**.

All new CSS is in `program.css`, or in one block appended to the end of `home.css` and of `workout.css`. Nothing above those blocks was touched.

## Log

- 2026-12-03: Stage 5, screen-reader and keyboard pass on the workout side (branch `stage5-polish`). Worked from the accessibility tree in headless Edge, screen by screen and state by state. Fixed: the logger starts focus on a card's question when it has one (it sat above the set form and was skipped), and each answer is described by its question; every card's "View exercise guide" link names its exercise; the arrows in "← Home", "All workouts →", "Log this exercise →" and "Start a workout →" and the summary's "›" are no longer read out; Enter in an exercise note keeps focus on the note's box instead of dropping it to the page (logger and editor); the picker speaks the number of matches (`#picker-status`, inside the dialog) and gives focus back to the button that opened it when closed without a choice, also after an iPhone tap that never focused that button; a refused weight or reps is also spoken; the summary's exercise links are 44 px tall with no layout change; the editor names each set's weight, reps, reps-left group and warm-up box with the exercise and set (hidden text), and marks a field it refuses `aria-invalid`, described by the message; a muscle drawn twice on a figure (both legs) is named once for keyboard and screen readers (`anatomy.js`, `anatomy-turntable.js`; the second area stays for touch); the profile's chart and period buttons keep focus when they are drawn again; the coach's status line on the Program page is filled after it is on the page, so it is spoken. New browser check `C:\Claude\.tools\browser-checks\s-a11y.cjs` (see "Accessibility" in `AGENTS.md`). Not changed: the visible role of a tag (amber or cyan) is colour only for sighted users (screen readers get "primary muscle group"); joint-action tags have no role in their name.

- 2026-12-03: Diet styles, build review fixes (`planning/DIET_STYLES_BUILD_REVIEW.md`; same uncommitted change as the entry below). **M1**: after a pick the result opens with the Diet style row at the top of the sheet (scrolled on until the caution is above the Save row) and focus on the style button, described by its label, line and caution (`placeStyleRow`); checked in the browser at 320 x 568, 375 x 667, 375 x 812 and 390 x 844, with and without the keyboard. **M2**: the style's line, caution and lowered line come from the split for the calories shown; `styledCalc` works out the cap for the calories it is given; the record keeps that split's `applied`; the line goes once a number is edited by hand. **M3**: the list and Custom no longer clear the "Not saved yet" guard; a pick or the list's Back sets it again. **M4**: Custom's caution from the grams when the floor or the carbs-below-0 rule changed the split. Optional, as ruled: Lower carb and Keto calorie edits keep carbs at the style's limit; `restyle` keeps an unedited record unedited; Custom over 35 % protein takes Higher protein's sentence; "Now" heading and no "edited by you" for typed targets; the compare screen's day fixed at Save and the under-18 sentence there; the day screen's style name as plain text. Tests: nutrition 54 to 58; `ds-mutate.cjs` 66 of 66 killed; new `ds-page-mutate.cjs` runs page mutants against `s-diet-styles.cjs`.

- 2026-12-03: Diet styles on the Food tab (uncommitted, for the lead's review; spec `Nutrition - Diet Styles.md` and `planning/DIET_STYLES_DESIGN_REVIEW.md`). Six styles (Balanced, Higher protein, Higher carb, Lower carb, Keto, Custom) split the same calories by the reviewed rules, built on the committed targets code (P0, the fat floor and the 35 % cap from `calculateTargets`; Balanced equals it to the gram over a grid). `nutrition-data.js`: `dietStyles`, `styleBase`, `splitMacros`, `fatRest`, `carbsRest`, `checkSplit`, `readSplit`, `splitOf`, `styledCalc`, `styleLines`, `styleCaution`, `editStyled`, `fatRestText`, `overLimitText`, `styleRecord`, `restyle`, `styleAbout`, `styleOf`; `targetReasons` follows the style; `daySummary` says "32 / 50 g limit" for Keto and Lower carb (Home too, no change to `home-nutrition.js`); `checkTarget` checks `style` and `split`. `nutrition.js`: the Diet style row on the result, the style sheet with grams, Custom, Change diet style in About with old and new side by side, the style name on the day screen. Every worked example of the note recomputed with the committed targets rules and written back into the note (example 8 and the worked-out collision changed). Tests: nutrition 38 to 54; `ds-mutate.cjs` kills all 53 diet-style mutants, `c2c-mutate.cjs` all 132 (three of its patterns updated to the refactored reasons). Browser: `s-diet-styles.cjs` (run at the end of `s-nutrition.cjs`), a limit section in `s-home.cjs`; the kcal label in `s-nutrition.cjs` and `c2c-s-targets.cjs` now ends ". Diet style: Balanced". Shared files: `service-worker.js` (stamp only).

- 2026-12-03: Nutrition step 2c, second review (`planning/NUTRITION_2C_REVIEW_2.md`; same uncommitted change). **M1**: the caution, the carbs-below-0 line and the hold message moved into the sticky Save row above the button; the sheet's scroll padding follows that row's real height (a ResizeObserver) and a focused field it covers is brought back above it; the hold no longer needs `pointerdown` (values compared before and after `settle()`, and a linked change or the caution within 600 ms before the click holds too) and names the floor. **M2**: About's "How they are worked out" from the record (`howText`). **M3**: typing body fat strikes Lose through but keeps the pick and pace. **M4**: notes corrected. **Rule changes**: fat floor 0.75 g per kg of lean mass with body fat (D59); the 35 % protein cap in both paths (D60). Example 8 is now 1,680 / 145 / 47 / 169; no worked-out result reaches the carbs-below-0 rule (a sweep test holds it). **Optional 1 to 8** done: the hold without a pointer event, the body-fat echo line (D62), lean mass under 20 kg refused (D61), the low-carbs text written once with the fat-floor wording, About's under-18 sentence by the stored birth year, `profile.bodyFat` range-checked from a file, the mutation script (copies `home-nutrition.js`, a baseline run that must pass; 132 of 132 killed), stale comments and joined lines. **Item 9**: "under 18," taken out of the standing note; the browser check compares the whole result at 17 and at 30. Shared files: none beyond the earlier `home.css` and `cdp.cjs` edits. `test-nutrition.cjs` 38 tests.

- 2026-12-03: Nutrition step 2c, review fixes and the owner's direction (same uncommitted change as the entry below; reviewed in `planning/NUTRITION_2C_REVIEW.md`). **M1**: the caution under the floor and the carbs-below-0 line sit under Calories as live regions and are scrolled into sight; Save holds for one tap when the linked rule changed a number or the caution first appeared during it (captured on the button's `pointerdown`). **M2**: the pace and calories lines follow the number in the field; About reads the record's stored `worked` values. **M3**: true wording for a worked-out number under the floor and for the floor promise. Optional items 1 to 11 done (the 2 kg prompt after the start day with Not now in `settings.recheckNotNow`; "From today" on the targets views; `lowered` on a worked-out result; whole-number fields refuse "1.800" and decimals in calories, feet and birth year; Home's four-digit macro lines fit one line in smaller text, with `home.css` line heights fixed; the chip says what happened; types checked inside `inputs` and `worked`; a 0 g macro target is a target; Undo of Turn off keeps its day; Back from typing your own keeps the setup; "turned off" said on the day; level bars at 320 px; focus after the first Save). **The owner's direction**: no height-and-weight index anywhere; an optional body fat % (Katch-McArdle and lean-mass protein with it; Mifflin-St Jeor and body-weight protein held at 35 % of calories without); Lose not offered under 8 / 16 / 12 % body fat; calculated targets from a birth-year count of 15 (certainly 14); under 18 the adult maths and one sentence only. **Shared files**: `home.css` (the macro line's fixed line height and one-line rule, two rules changed, `home-food-` only); `C:\Claude\.tools\browser-checks\cdp.cjs` gained `page.send` for real input. No edit to `workout-storage.js`, `home-data.js`, `program.js` or the history agent's files. Example 3 and example 5 changed with the 35 % cap (see the Targets note). Tests: `test-nutrition.cjs` 38 tests, 116 of 116 rule mutations killed (`c2c-mutate.cjs`); `s-nutrition.cjs` drives the result with real keys and pointer events through the DevTools Input domain.

- 2026-12-03: Nutrition step 2c, calorie and macro targets (waiting for review, not committed). **Files**: `nutrition-data.js` (the targets arithmetic as pure functions taking the age: `calculateTargets`, `fitMacros`, `editTargets`, `readSetup`, `readTargetNumbers`, `targetReasons`, `targetRecord`, `offTarget`, `checkTarget`, `targetInForce`, `weightMoved`; the backup file check for targets is now `checkTarget`), `nutrition-storage.js` (`targetFor` checks the record and counts a bad one in `skipped().targets`; `targetFrom`, `putTarget`, `deleteTarget`, `saveTargets` with `settings.profile` in one transaction), `nutrition.js` (the setup, the result with hand edits, typing your own, About your targets, Turn targets off with Undo, the training-day chip, the 2 kg prompt), `nutrition.css`, `nutrition.html` (loads `program.js` and `workout-storage.js` before `nutrition.js`, read only; a chip and a prompt slot), `home-nutrition.js` (counts a skipped target with the skipped entries). **Shared files: none edited.** `workout-storage.js`, `program.js`, `home-data.js`, `index.html` and `home.css` are untouched; the Food tab calls only `readUnit`, `readBodyweight`, `readProgram`, `readWorkouts` and `workoutProgram.calendar`, and a unit test holds it to that. No new app file, so `service-worker.js` changed only by `stamp-offline.cjs`. **Departures, as decisions D41 to D48 in the vault**: an `off` targets record; carbs take what is left when dropping the fat is enough; a target holds up to 2,500 g a macro (the setup reaches 1,605 g of carbs) and blank macros when typed by hand; typed-by-hand fields are free and checked on save, the linked rule applies on leaving a field; a bad latest record is no target, not an older one; the 2 kg prompt's place and its "since the targets' day" rule; the chip's wording; `settings.profile` prefills the next setup. **Tests**: `test-nutrition.cjs` 34 tests (8 new: every worked example of the Targets note to the number, the lb, prefer-not-to-say and carbs-below-0 checks, the floor and cap rules, ranges, reasons, records, the file check and the 2 kg prompt), 73 of 73 rule mutations killed (`C:\Claude\.tools\browser-checks\c2c-mutate.cjs`); `s-nutrition.cjs` and `s-home.cjs` extended (the whole setup for lose, hold and gain, under 18, the low-weight Lose gate (replaced by body fat the same day), prefer not to say, lb input, hand edit under the floor, carbs below 0, history across days, off and Undo, a bad record, a failed save, a double tap, the chip, the 2 kg prompt, 375 and 320 px, Home's card one height before and after the read with a setup record at 390, 375, 344 and 320 px).

- 2026-12-03: Weekly sets per muscle are whole sets only, at the owner's direction (no half sets). `weekly-sets.js`: a muscle's number (`sets`) is its working sets as a primary muscle; secondary sets stay in `secondarySets` and are shown beside it, never added; muscles that only helped sort last; `settings`, `shown` and `setsLabel` are gone, replaced by `rowText` ("6 sets" / "6 sets" with "4 more as a helper" / "Helper only" with "4 sets as a helper"). The figure is unchanged (amber main, cyan helper only). `history.html`'s note reworded; tests in `tools/test-history.cjs` and `s-history.cjs` ("whole sets") updated; `AGENTS.md` and the Phase 4 note updated.
- 2026-12-03: Stage 4, history and progress (branch `stage4-history`, pieces 1 to 6; piece 7, the Programs follow-ups in the builder, not started). **History page** `history.html` (`history-page.js`, `history-page.css`): every workout newest first, grouped by month, each row with date, name and program, exercise and working-set counts, the workout note (as text) and a "New best" marker, opening `workout.html?summary=<id>`; reached from Home's Last workout card ("See all workouts") and Home's Recent stats ("Stats for each program"); no sixth tab (the tab bar marks Home, set by `history-page.js` after `app-navigation.js` runs, so that file is untouched). **Personal bests** `records.js` (`window.workoutRecords`, pure): a workout's strongest working set of an exercise when it is stronger than every set of it in earlier workouts; stronger is heavier, or as heavy with more reps; pounds to 0.01 lb; warm-ups never count; a tie is not a best; the first time is not a best; one per exercise per workout; earlier is by date then `finishedAt`, a workout in progress after every saved one on or before its date. `home.js` uses it (its own heavier-only rule is gone, so Home now also counts the same weight for more reps). Marked in the logger the moment the set is logged ("New best" on the card, the status line says "A new personal best."), on the summary, in History rows and in an exercise's day view (`history.js` imports `records.js`). **Weekly sets** `weekly-sets.js` (`window.weeklySets`, pure): Monday-to-Sunday weeks; primary 1, secondary 0.5, shown rounded (halves up) with the main and helper counts under it; warm-ups out; sets of an exercise the library lacks counted apart. **Figure**: `anatomy-turntable.js` gains `window.anatomyTurntable.build/paint` (paint only, no hotspots) for the History page; profiles build exactly the same frames as before (all 211 compared in a browser against the old script). **Month**: an exercise's Month view is the calendar month of its last session, Monday weeks cut at the month's edges. **Stats for one split**: History's "Show" picker; `programsIn` moved from `home.js` into `weekly-sets.js`. Files outside the brief's list, all small: `index.html` (two script tags), `workout.html` (one), `workout.css` and `history.css` (the marker's style), `home.css` (the link on its own line), `service-worker.js` (new files, restamped), `tools/verify-project.cjs` (runs `tools/test-history.cjs`, 19 tests). Not touched: `workout-storage.js`, `home-data.js`, nutrition files, `app-navigation.js`, `styles.css`, `program-setup.js`, `program.js`. Browser check: `.tools/browser-checks/s-history.cjs`. After review (`planning/HISTORY_REVIEW.md`, same day): personal bests are worked out once from every workout and then filtered to what a page shows (History's program view, Home's "Stats for"), so all pages agree; no bests on assisted exercises (`assisted-` ids); workouts you set aside as a typo (`readAnswers().setAside`) are left out until fixed; set cards grow with their text (`workout.css` `min-height: auto`); History redraws only when the saved workouts changed and keeps the first row in view where it was, with a height estimate per month; weekly sets show halves ("2½ sets"); Home's Month uses `weeklySets.monthWeeks`; an **All workouts** link on the summary and the deleted screen (`workout.html`); the five turntable pictures are in `shellFiles`; program naming and labels shared (`programsIn`, `programLabel`). Piece 7 ruled out for now (see Programs - Overview).
- 2026-12-03: Nutrition step 2b, second commit (D32): saved meals, Copy yesterday, backup. **`workout-storage.js` (announced here), exactly the three ruled edits (D10)**: `BACKUP.version` is 2; `readBackup` passes `data.nutrition` through untouched on the backup object (a non-array object, else `null`); the "nothing in it to restore" check counts a non-empty nutrition part, so a food-only file is accepted. `exportAll` is unchanged and synchronous. **`home-data.js`**: the food part is read ahead of the tap (`DOMContentLoaded`, back in view, back/forward return, after a restore) with `nutritionStorage.exportNutrition`, so Download joins it with no `await`; if it could not be read, or was still being read, the file is made without it and the message says so. Choosing a file checks its food part (`readNutrition`) and previews what it adds (`previewNutrition`); restore runs the workout part first, then `restoreNutrition` (one transaction), and the message names what was and was not restored. The card's first line now reads "Your workouts and food log are saved only in this browser...". After review (`planning/NUTRITION_2B2_REVIEW.md`, same day), all in `home-data.js` and the nutrition files, `workout-storage.js` untouched: a new read of the food part makes the old one stale at once, and Home also reads on `focus`; Restore runs once at a time; records the file holds that were deleted here are named; the reminder joins `nutritionData.foodBackupDue` with `backupReminder` ("...and you've trained or logged food since."); the size line says "Your workouts take up...". `s-data-safety.cjs` updated for the two new wordings. `home-nutrition.js` reads again on `workout-data-changed`. New in `nutrition-data.js`: meals (`mealItemFromEntry`, `mealItemFromFood`, `readMealName`, `makeMeal`, `usedMeal`, `mealEntries`, `mealTotals`, `mealLine`, `checkMeal`), `copyEntries`, `slotGroups`, `readNutrition`, `mergePlan`. New in `nutrition-storage.js`: `allMeals`, `putMeal`, `deleteMeal`, `restoreMeal`, `addEntries`, `deleteEntries`, `restoreEntries` (several records, one transaction each, with tombstones), `exportNutrition`, `previewNutrition`, `restoreNutrition`; `entriesForDay(day, { count: false })` for a side read. Tests: `tools/test-nutrition.cjs` (22), `tools/test-backup.cjs` (26; the export is version 2, a version 3 file is refused, the nutrition pass-through, a food-only file, a version 1 file). Browser checks: `s-nutrition.cjs` (meals, copy, Undo), `s-backup.cjs` (export and restore into an empty browser, a failed food part, IndexedDB blocked, 1,000 entries). `service-worker.js` restamped only.
- 2026-12-03: Home changes at the owner's direction (rulings in `planning/NUTRITION_2B_REVIEW.md`, "Owner direction 2026-12-03"). **Food today**: a card under the workout card in `index.html` (fixed markup, dashes until read, the same height before and after the read in every state: about 289 px, about 306 px below 360 px where each macro takes two lines; only the failure message may add a line there), drawn by the new `home-nutrition.js`, which reads through `nutritionStorage.entriesForDay` / `targetFor`, words it with `nutritionData.daySummary`, closes the database after reading, and reads again on a back/forward return, on becoming visible and on a new day; hidden in `?preview=sample`; "Food log is not available in this browser." if it cannot read. `index.html` loads `nutrition-data.js`, `nutrition-storage.js` and `home-nutrition.js` before `app-navigation.js`. **Add food** links to `nutrition.html?add=1`: `nutrition.js` opens the add sheet once after the first load, on the clock's slot, then `history.replaceState` drops `?add=1`. Styles in `home.css` (`home-food-` prefix); `nutrition.css` is not loaded on Home. **Coach** moved off Home: removed from `index.html`, `home-data.js` (the switch, the export and its storage listener) and `home.css` (the `.coach-*` rules); `program-setup.js` now asks it as the last question of step 3 (until answered in that setup it shows the stored switch and nothing is written; an answer given there is written with `storage.setCoach` in `commitProgram` right after `saveProgramAndUnit` succeeds, new programs only; a stored program that fails its check shows the Coach section on setup's first step) and draws a Coach section below the edit builder's buttons (saves at once, notice, Export coach log with its count, status line, redrawn alone on a change from another tab); styles in `program.css` (`.program-coach*`). No migration. **Exercise library box** removed from `index.html`, its summary line from `home.js` (`loadLibrary` kept for exercise names) and its rules from `home.css`; the header link stays. Other shared files: `service-worker.js` lists `home-nutrition.js` (restamped); `workout.js` one comment (the coach is turned on in setup or on the Program page); `tools/test-coach.cjs` replaces its Home-switch assertion with: Home has no coach switch, and setup writes the coach after the program is saved. Docs: `AGENTS.md` (Homepage order and Food today, the coach paragraph, Programs), `CLAUDE.md` (pages and test counts). Not touched: `workout-storage.js`. After review (`planning/HOME_CHANGES_REVIEW.md`, same day): the card's note shares the "left / over" row (card about 289 px), a failed read resets the card to dashes, the reads settle before the close, the note is only rewritten when it changes, skipped records are counted, the calorie and macro groups are `role="img"` (also on the Food tab, `nutrition.js`, two attributes). Browser checks: `s-home.cjs` (Home order, the card's states and heights at 390, 375, 344 and 320 px with a delayed read, refreshes, a failing refresh, Add food), `s-nutrition.cjs` (`?add=1`), `s-coach.cjs` and `s-setup.cjs` (the coach on the Program page and in setup).
- 2026-12-03: Anatomy fixes, second round after the senior review (`planning/ANATOMY_REVIEW.md`, "Second round"). `anatomy-turntable.js`: hotspots back in the page's order (primary first for keyboard and screen readers) with primaries raised, ties in the opening view go to the first-listed primary (28 pages now open on Front), unknown atlas names skipped, wider side Obliques and Lower Traps. `anatomy-rotation.css`: `.paint-cover`, which greys baked paint the tags no longer support on 11 movement illustrations until they are repainted. Joint actions added: Hip Extension on Leg Press, Hack Squat and Sumo Squat; Elbow Extension on Flat Bench Press, Incline DB Press and Machine Chest Press. `AGENTS.md` records the Glutes rule, `Lower Traps`, the lift and the covers. Main merged in (Food tab, logger extras); `verify-project.cjs` passes.
- 2026-12-03: Anatomy highlight fixes (branch `stage5-anatomy-fixes`; details, numbers and the artwork list in `planning/ANATOMY_REVIEW.md`). `anatomy-turntable.js`: atlas regions corrected (Quads and Lats off the hand and arm in the side views, Upper Chest and Chest on the pec, Tibialis on the shin, Calves and Soleus apart, a new `Lower Traps` region, inner calves at the front views), secondaries drawn before primaries, and a second `.rotation-muscle-lift` span per region. `anatomy-rotation.css`: the lift (`mix-blend-mode: lighten` with a deep amber or cyan) so paint on the dark shorts reads as amber or cyan while skin paint is unchanged; `hard-light` was tried on all 211 and rejected because it paled the skin paint. Tags: Triceps on Flat Bench Press and Incline DB Press, Front Delts on Dumbbell Flyes, Calves on Lying Leg Curl, and Glutes made primary in 8 squat-pattern exercises (rule in the review file, for a senior reviewer to confirm); library cards and `exercise-catalog-data.js` rebuilt. Movement hotspots: 7 moved onto their paint, polygon hotspots given `data-hit-center`, Stiff-Legged Deadlift turntable hotspots split left and right, and 15 removed where the paint says something false until it is repainted (Biceps on the back of the arm in 5 rear views; cyan Glutes in 6 squats now tagged Glutes primary). No workout, home, program or storage file touched; exercise IDs unchanged. `service-worker.js` restamped. Review scripts after: 0 wrong-colour centres (22 before), 1 dull (411), 0 click conflicts (40), 0 movement misses (10), 0 atlas regions off the body (2). `verify-project.cjs` passes.
- 2026-12-03: Nutrition step 2b, first commit (D32): the Food tab, storage, day log, My foods, quick add. New files: `nutrition.html`, `nutrition.css`, `nutrition.js`, `nutrition-data.js` (pure, `window.nutritionData`), `nutrition-storage.js` (IndexedDB `workout-optimizer-nutrition`, every store at version 1), `assets/phosphor/fork-knife-fill.svg`, `tools/test-nutrition.cjs`, browser check `.tools/browser-checks/s-nutrition.cjs`. Shared files changed (announced here): `app-navigation.js` gains `['nutrition.html', 'Food', 'fork-knife']` as the third destination; `styles.css` gains the `[data-icon="fork-knife"]` rule, the tab bar grid goes from `repeat(4, ...)` to `repeat(5, ...)`, a `@media (min-width: 701px) and (max-width: 899px)` rule hides `.app-tab .app-icon` in the header layout, and, inside the `max-width: 700px` block, `.site-header:has(.app-tabs) { position: relative; z-index: 6; }`: the header's `view-transition-name` makes it a stacking context, so the fixed tab bar's own z-index only counted inside it, and positioned content painted over the bar (on the library at 375 px the card links covered every tab, so a tap there opened an exercise); `assets/phosphor/fill.css` gains `--icon-fork-knife`; `service-worker.js` lists the five new app files in `shellFiles` and is restamped; `tools/verify-project.cjs` runs `test-nutrition.cjs` and syntax-checks it. Not touched: `workout-storage.js`, `home-data.js`, `home.js`, `index.html`. After the review (`planning/NUTRITION_2B_REVIEW.md`, same day): `styles.css` also gains `--protein`, `--carbs` and `--fat` on `:root` (the chart colours they come from), so Home's coming Food today card can use them without loading `nutrition.css`; `nutritionData.daySummary(entries, target)` holds the summary's numbers and words for both pages; `nutritionStorage.close()` lets a page that only reads give the connection back. No localStorage key is written by the Food tab (the `workout-optimizer:nutrition-in-use` flag was dropped: Home's card will always show). Messages and Undo now show inside an open sheet, a second tap is ignored while a save runs (ids are made when a view opens), and the sheet's action row stays in sight above the keyboard.
- 2026-12-02: Logger extras (branch `stage3-logger-extras`): rest timer, a note on each exercise, + and − by equipment in free workouts, nickname search. Shared-file edits, all small: **`workout-storage.js`**: two helpers beside `updateWorkout`, `cleanNote` (one line, at most 140 characters) and `withExerciseNote(exercise, note)` (a string sets it, '' removes it, anything else leaves it), both exported; `updateWorkout` now takes an optional `note` on each entry of `change.exercises` and applies it with `withExerciseNote`. After review (2026-12-03): `updateWorkout` drops your answers about the workout (`answersWithout`) only when a set changed (weight, unit, reps, warm-up or rating, or an exercise left with none), so a note-only edit keeps the typo answer, the stall reset and the next target; `editedAt` is still stamped. Nothing else changed: no new key, no read change (an `exercise.note` already passed through `readExercises`, `exportAll` and `restoreBackup` untouched), and the backup version is not touched. **`home.js`**: one line in `pastPanel`, an exercise's note after its sets (" · Note: ..."). **`service-worker.js`**: `exercise-search.js` and `logger-extras.js` added to `shellFiles`, and `shellVersion` restamped. **`library.html`**: one script tag, `exercise-search.js` before `library.js` (the catalog data is unchanged). `history.js` is not touched. New files: `exercise-search.js` (`window.exerciseSearch`, shared by `library.js` and the logger's picker), `logger-extras.js` (`window.restTimer` and `window.exerciseNotes`), `tools/test-logger-extras.cjs` (run by `verify-project.cjs`). `equipment.js` gains `freeJump` and `loggerJump` (a program exercise keeps the jump it always had). Two device-only keys, `workout-optimizer:rest-timer` and `workout-optimizer:rest-lengths`, neither in a backup. A saved workout's exercise may now carry `note` (a string); progression, the coach and the program never read it. Browser check: `.tools/browser-checks/s-logger-extras.cjs`; every `s-*.cjs` there now takes `APP_BASE_URL` (default unchanged, `http://127.0.0.1:8000/`).
- 2026-12-02: Data safety. `workout-storage.js` changed (announced here): two device-only keys, `workout-optimizer:last-export` and `workout-optimizer:keep-asked`, neither in a backup (the backup format is unchanged, still version 1). New: `readLastExport`, `markExported`, `backupReminder` (pure: null, `{ reason: 'never' }`, or `{ reason: 'old', days }` when the last export is over 14 days old and a workout was finished or edited after it), `dataSize` / `storageUsed` / `sizeText` (the app's own keys, in characters), `askToKeep` (`navigator.storage.persist()`, only once a workout is saved, asked again at most every 7 days while the browser says no, never throws) and `keepState` (`kept`, `may-clear`, `unknown`). `finish` now calls `askToKeep` after the workout is saved, without waiting. `home-data.js`: three lines in Your data (keep state, the reminder, storage used), and Download backup records the date. `home.css`: one `.home-data-reminder` rule. `service-worker.js`: only `shellVersion`, restamped by `tools/stamp-offline.cjs`. New tools: `tools/exercise-lock.cjs` (`--update` adds new IDs), `tools/exercise-ids.lock.json` (211 IDs; Assisted Dip and Assisted Pull-Up under `retired`), `tools/test-exercise-lock.cjs`; `verify-project.cjs` runs the lock check and its tests. `tools/test-backup.cjs`: four new tests. Browser check: `.tools/browser-checks/s-data-safety.cjs`; `s-fix2.cjs` now picks Hack Squat by its exact name. After review (same day): the kept line no longer says protected ("This device has agreed not to clear your data when it runs low on space. A backup is still your only other copy."), the lines say this device, a restore asks again so the keep line is right after restoring onto an empty browser, and Home redraws the backup panel on a back/forward-cache return (in `home-data.js`, beside the dashboard redraw in `home.js`). `cdp.cjs` now saves test downloads inside its throwaway profile and marks evaluated clicks as user gestures. **Known limit:** Download backup records the date when the file is handed to the browser, so a cancelled iOS save sheet still counts as a backup and clears the reminder. Possible fix: use `navigator.share({ files })` where `navigator.canShare({ files })` allows, and mark the export only when it resolves; this needs testing on the phone.
- 2026-11-26: `progression.js` and its tests written. Coach notes finished. This file created.
- 2026-11-26: Codex review pass 1 (read-only). Fixed in `progression.js`, each with a test: a weight under two steps is never lowered or backed off; a converted weight never rounds to nothing; the flat check compares every set and treats an extra set as a gain; lb and kg are never compared as equal when there is no step; `resetAfter` holds even if that workout is set aside; only `warmup: true` is a warm-up; a changed range still offers `set-step`; an unmatched set copies the unit of the set before it; `last.lowerNext` tells No from not answered; `last.time` added; the back-off covers today's planned sets. Fixed in the vault notes: one order for the coach table's rows, the break row's fallback, the short-and-easy overlap, the exception to the Start freeze, and present-tense claims about things not built. Not taken: a one-word-only reply check. The lenient check stays, with the reason in `Coach Playbook.md`.
- 2026-11-26: Codex review pass 2 (read-only). Fixed in `progression.js`, each with a test: no fractional-step drop at an odd weight (9.98 lb in 5 lb steps now stays); a session with a weight over 100,000 or over 1,000 reps is passed over, so no target can be infinite; the flat tolerance is exactly 0.05; `set-step` looks at every counted set; a second entry for the same exercise in one workout is read if the first has no working set; a plan with `step: false`, no step, more than 20 sets or a step finer than thousandths is refused. Fixed in the vault notes: the coach table now starts first time, break, changed range, Yes, No, bad day; one order for questions that compete; the break check is defined once, in `Progression Rules.md`; a saved pick is reused when a newer session leaves the card word for word the same; wording that read as shipped. In this file: shapes 1 to 4 reworked to your findings, and shape 5 built as `program.js`.
- 2026-11-26: Codex review pass 3 (read-only), the first of `program.js`. Fixed there, each with a test: a damaged exercise list is reported instead of crashing `today`; the every-other-day split has day ids of its own, so a workout from the other full body split takes no turn; with both days finished on one date the later one is that date's day; a workout dated after the date asked about takes no turn; any four-digit year is a date, and `next` is null past 9999; `step: false` is no longer passed off as bodyweight; an id the logger wouldn't save is reported; an exercise called `constructor` gets its own settings; `plans` refuses a program with something wrong. Added for the builder: `moveExercise`, `setSets`, `setExercise`. Fixed in `progression.js`, each with a test: `asksToLower` and `nextTargets` agree about sets that aren't believed; a set is believed in the step's unit too; no target goes above 100,000; a workout finished at midnight exactly still counts as later than an untimed one of that date; a Yes to lowering still counts after the rep range changes (your row 3 finding, settled in the code). Fixed in the vault notes: the break rows and limits say 21 to 41 days and "last time", one definition of "nothing lighter" shared by rows 8 and 9 and the swap suggestion, the question order now holds `typo` and `set-step`, and what the target is while a back-off question waits. In this file: every answer is saved at once but changes a target only for an exercise not started; `needs` sits on each choice; `answerQuestion` gives back the next question; the break facts moved into shape 1; `running` and the key-deletion fallback added to the Coach page. Not taken: keeping more than three decimals in a target. A target is rounded to thousandths on purpose, which is far inside the 0.05 tolerance.
- 2026-11-26: Codex review pass 4 (read-only, code only). Its seven hand traces matched the code. Fixed in `program.js`, each with a test: `check` walks every day the split has, so a hole or a day with no name is reported; the template functions step around a missing day or entry; turns on the every-other-day split go by the date a workout was started on, so one day's `next` and the next day's answer always agree; `newProgram` no longer throws on a weekday that isn't one. Fixed in `progression.js`, with a test: a saved `plannedSets` outside 1 to 20 is ignored. Fixed in `tools/mutate.cjs`: one entry produced code that didn't parse, so it had been counted as caught without testing anything. The tool now reports that case. Fixed in this file: the six mismatches you listed under "What exists now". Not taken: checking a converted weight against the limit before it is rounded to a step (the number the rules work with is inside the limit either way), and validating raw sets inside the rules (they take what storage hands out, which is now stated above).
- 2026-11-26: The owner answered the open questions. See the table at the top of this file. Built in `progression.js`, each with tests: the break check (`today`, `break`, kind and rule `'break'`), the typo question (`confirmed`, `setAside`, `typo`), old warm-ups (`oldWarmups`, `format`, `last.guessed`, `warmupGuess`). Built in `program.js`: `replaceExercise`. Taken out of the vault notes: the bad day, the `redo` plan, the "Don't build on this workout" switch, the extra rep for an unrated set. Nothing outside `progression.js`, `program.js`, their tests, `tools/mutate.cjs`, this file and `AGENTS.md` was touched.
- 2026-11-26: Codex review pass 5 (read-only, the new code only). Fixed in `progression.js`, each with a test: a session whose typo question was never answered stays out, and later sessions are never compared against it (before, it was built on as soon as a newer session existed, and could make the next honest session look odd); no weight is compared across units when there is no step; a `format` that is not a whole number of 2 or more is no format, so a damaged field can't throw; a marked warm-up on any exercise of the workout means it had marks; a number nobody lifts is not the day's heaviest set. Fixed in `program.js`, with tests: a swap or a later add fills in a step that was never given, through a shared `withSettings`. Tests added for the eleven mutations you found surviving. Kept, and now stated in the note: thresholds are applied after rounding to a whole step; `'first'` with `break` null when no session is left to build on; a back-off is judged on the sets planned today; a swap onto a day that already holds the new exercise drops the old slot.
- 2026-11-26: Codex review pass 6 (read-only, the fixes). Nothing serious. Fixed, each with a test: `typo.before` is now the weight the set was measured against (the heaviest or lightest of the three sessions), not always the session just before; a set with a rep count nobody does is not the day's heaviest; a settings record that is a list is replaced, and a range that is `null` is filled in. Tests added for the twelve mutations you found surviving. Kept, and stated in the note and in `history()`: nothing is remembered about an unanswered question, so a changed set count or step can bring a left-out session back; a second add on the same day does not fill a missing step, `setExercise` does. Last run: 29 + 11 tests, 128 of 128 and 85 of 85 broken versions caught, `verify-project.cjs` passes.
- 2026-11-27: **Owner's instruction:** integrate into the app now, shared files included, announced here as each change is made, with one Codex review at the end in place of the usual passes. For look and placement I follow `DESIGN_SYSTEM.md` and list my choices under "Look and placement choices" in this file. Four points the owner settled by question before work began: (1) schedules are dated, and any split can also run on your own schedule; (2) the calendar strip is the current month, at the very top of Home; (3) a rest day offers a custom workout only, with no Train anyway; (4) a repeated exercise shows its rep range until its target is known.
- 2026-11-27: `workout-storage.js` changed (announced here): program and answers keys, `readProgram`, `saveProgram`, `clearProgram`, `readAnswers`, `saveAnswers`, `format`, and `rir` and `warmup` checked on reading a set. See "Changed November 27, 2026".
- 2026-11-27: `program.js` reworked to version 2: 17 splits under three frequencies, custom splits, three schedule kinds, and the strict order of workouts (pending, skip, skip all missed) in place of `today()`. Tests: 13, and `mutate.cjs` catches 132 of 132.
- 2026-11-27: New page `program.html` with `program.css` and `program-setup.js` (all new files, mine for now; the CSS is yours to restyle). Split picker by frequency plus Custom, schedule, the short questions on one screen, and the builder with muscle buttons. With a program saved the page opens as **Edit program**. Class names are the ones in `DESIGN_SYSTEM.md`.
- 2026-11-27: `index.html`, `home.js` and `home.css` changed (shared files, announced here). `index.html`: two script tags (`progression.js`, `program.js`), the `.home-calendar` section at the top of `main`, and `.workout-feature-copy` is now filled by `home.js` (`data-workout-panel`), with a `data-rest-art` slot beside the artwork. `home.js`: `readModel`, `renderCalendar`, `renderPanel` and the three panels (today, past, future); stats and personal bests skip sets with `warmup: true`. `home.css`: one block appended at the end for the strip and the panel, nothing above it touched.
- 2026-11-27: `workout.html`, `workout.js` and `workout.css` changed (shared files, announced here). `workout.html`: two script tags, `#set-target` and `#last-note` under the form heading, the `#set-effort` fieldset and `#set-warmup` toggle above **Log set**, the `#effort-ask` group below it, `#workout-note` in the Exercises panel, `#summary-note` on the summary. `workout.js`: `startProgramDay` (only the open workout can start), `planFields` (targets held from Start), `questionFor` / `answerQuestion` (typo, warm-ups, lower next time), the effort ask, the next planned exercise opening after **Finish exercise**, sets numbered without warm-ups, and Finish saving `format`, `note`, `programId`, `programDayId`, `programDate`, `plannedSets`, `repRange`, `lowerNext` and always `finishedAt`. `workout.css`: one block appended at the end.
- 2026-11-27: Your single review is in, and acted on. No second pass was run, so the fixes are covered by tests and a browser check only. **Fixed:** (1) `startProgramDay` reads workouts, draft and program again before it starts, and the Home link carries `&program=<id>`. (2) `skip` takes a turn on your own schedule; `agenda` gives `turn`. (5) `pastPanel` matches the program id. (6) A future preview works out its target for the slot's date, and a recalculated target uses the draft's start date. (7) The strip runs on into next month as far as today + `settings.ahead` (new: `.home-calendar-day--next`, and the 1st shows the month where the weekday would be); a future rest day's action reads **Start a custom workout today**; the future line no longer says "opens on". (8) Finish exercise sets `active` to null again and the prompt gains a primary **Next: …** button (`#next-planned`, made in JS inside `.next-actions`). (9) The typo and warm-ups questions sit above the form and stay until the first working set; a null target weight leaves the weight box empty on the first set. (10) `mostCycle` is 49, so every custom rotation the controls allow is valid; a machine or cable exercise opens its settings on add. (11) Home applies a skip to the program as saved, checks its id and shows a save failure; the builder keeps the saved `skipped` list on Save. (12) The note is folded into every draft save and no longer starts a save on `change`; the effort ask stays up while a save is running. (13) A stale tab's guard answer is refused, and a typo answer replaces the earlier one. (14) Finish asks about an unlogged set before the redraw. (15) Builder settings change in place, on every day's row for that exercise. (16) The picker refreshes when the catalog loads. (17) The effort ask uses `setName`; the split legend reads "about N× a week". Your two placement calls are taken: the action above the list, and the question beside the target. The ask is announced with the set. **Not taken:** (3) requiring a program id in `check` (setup always assigns one, and the null-safe match is pinned by a test), (4) a version-1 migration (no page ever saved a version-1 program), and a blocking ask for a machine's jump. **Not done from the design calls:** a visible scroll affordance on the strip. Tests 29 and 13 pass, `mutate.cjs` 128 of 128 and 137 of 137, verifier passes, browser scenarios clean at 320, 375 and 1280.
- 2026-11-27: The owner asked me to finish what was left. `program.js` gains `moveDay(program, dayId, weekday, today)`: weekly schedules only, a taken weekday swaps, and a program that has started counts from `today` afterwards so no earlier date turns up missed. Tests: 14, `mutate.cjs` 147 of 147. Screens follow, each announced here.
- 2026-11-27: New shared file `equipment.js` (`window.workoutEquipment`: `labels`, `of(name)`, `hasStack(kind)`, `stackJumps(unit)`, `startingStep(program, name)`), loaded by `program.html` and `workout.html` after `program.js`. The equipment list moved there from `program-setup.js` unchanged. `program-setup.js`: a **Trains on** select per day on a weekly schedule (calls `moveDay`; a status line says the schedule now counts from today), a **Swap** button per exercise (the picker in swap mode, whole split, via `replaceExercise`), stack-jump buttons in the settings of a machine or cable (`[data-stack]`), and a new last step **Check your week** (`confirmStep`, new classes `.program-week-day`, `.program-week-list`, `.program-week-rest` in `program.css`) before a new program is saved. An edit still saves straight away.
- 2026-11-27: `workout.html`, `workout.js`, `workout.css` and `workout-storage.js` changed (shared files, announced here). `workout.html`: the `equipment.js` script tag and `<p id="effort-nudge" class="field-hint">` under the effort ask. `workout-storage.js`: `readAnswers()` also gives `stallReset: { exerciseId: workoutId }`. `workout.js`: (1) **Swap exercise** (`#swap-exercise`, made in JS, class `.swap-exercise`) on the open card of a planned exercise with no sets; the picker opens in swap mode (groups **Same main muscle** and **Other exercises**), then a choice block `.exercise-question.exercise-swap` on the card with **Just this workout**, **My whole split** and **Cancel**, plus a jump input (`.swap-jump`, `#swap-jump`) for a machine or cable the program hasn't met. Whole split calls `replaceExercise` on the program as saved and checks its id. (2) The stall suggestion is a third question before the first working set (`kind: 'stall'`, three choices; `questionBlock` now takes `choices`). A back-off replaces the held targets for this workout. Any answer, a swap included, saves `stallReset`. (3) `#effort-nudge` shows under a set logged with 3 or more reps left. (4) `setCards` adds a second `<small>`: **Under your 8–12 range**, in the logger and on the summary. (5) The weight stepper moves by the exercise's own step when its unit matches. (6) `hasUnsavedSet` counts the reps-left choice and the warm-up tick. (7) A finished program workout also saves `programName`. New CSS: three rules beside `.question-actions` in the appended block of `workout.css`.
- 2026-11-27: `home.js`, `home.css` and `history.js` changed (shared files, announced here). `home.js`: `programsIn(workouts)` and a **Stats for** select (`label.stats-scope`, `select[data-stats-scope]`) drawn at the top of `[data-stats]` once a saved workout carries a `programId`; choosing a program narrows the numbers, the graph, personal bests and the week streak to its workouts and adds a `.stats-period` line with its count, start and skips. `state.scope` holds the choice. Warm-up sets are also left out of the Last workout and Exercise history lists. `home.css`: two `.stats-scope` rules above the calendar block. `history.js`: a profile's history leaves out sets marked `warmup: true`. Look and placement here are my choices, yours to restyle: the select sits above the period line, and the swap choice, stall suggestion and nudge in the logger reuse `.exercise-question` and `.field-hint`.
- 2026-11-27: Your second review (13 findings) is acted on. All 13 are taken, in these files (shared ones announced here): `program.js`, `workout-storage.js`, `workout.js`, `home.js`, `program-setup.js`, `tools/test-program.cjs`, `tools/mutate.cjs`. (1) `workoutStorage.commit(previous, make)` saves the draft with a program or answers, all or nothing, inside the draft lock; `workout.js` uses it through `saveWith` for the typo, warm-up and stall answers and for a swap. (2) The builder refuses to save over a program whose template changed since the page opened, and still merges skips. (3) `moveDay(program, dayId, weekday, today, workouts)` keeps `startDate`; the weekdays it replaces go into `program.earlier` as `{ until, weekdays }` and `slotDay` reads the weekdays in force on each date; new weekdays apply from today, or tomorrow when today's slot is done or skipped. (4) A flexible Start link carries `&turn=`, `startProgramDay` checks it, and Home's Skip and Skip all missed act on freshly read workouts and only on the slot they were drawn for. (5) A swap is offered until the planned working sets are done; logged sets stay on the old exercise and the new one takes the rest; a swap from the stall suggestion lists same-main-muscle exercises only. (6) Cancel on the swap choice doesn't redraw; confirming asks about a typed set first. (7) A typed swap jump is checked by the rules' own plan check. (8) A unit change in setup sets kept exercises' jumps again. (9) Warm-up set hides the target and empties target numbers. (10) The delayed note save is cancelled on finish and discard. (11) `focusCard` after an answer or swap; the builder's problem list can take focus; Trains on has the day's name in its label. (12) Home's exercise history passes over warm-up-only visits. (13) Same-named programs in **Stats for** show a full date, then a number. Not taken from your look-and-placement notes: a scroll cue on the calendar strip, which is a styling call for you. Checks: 29 and 14 tests, `mutate.cjs` 128 of 128 and 166 of 166, verifier PASS, seven browser scenarios with no page errors.
- 2026-11-27: Your re-check of those fixes (11 further findings) is acted on. Ten are fixed, in `program.js`, `workout-storage.js`, `workout.js`, `home.js`, `program-setup.js` and the two tools files: the warm-up tick restores the target in the unit now shown; `commit`'s rollback removes what it wrote before putting old values back; `startProgramDay` builds the workout again inside `commit`, so a skip made while it waited is seen; `program.js` gains `settleMove(program, today, workouts)`, which the builder calls on save, and a workout in progress counts as settling today; a typo answer works every unstarted exercise out again; a draft exercise swapped for this workout only carries `splitExercise`, and a whole-split swap replaces that one or refuses; a swap choice whose exercise can no longer be swapped is dropped on redraw; a move in a program not saved yet keeps no `earlier`; `agenda.next` searches again from each change of weekdays; Home's exercise history keeps its empty message when there are only warm-ups. Not taken: two builder tabs saving in the same instant (your finding 4). The compare and the write are two synchronous storage calls with nothing between them, and closing that last gap would mean a lock shared by every writer of the program key. Checks: 29 and 15 tests, `mutate.cjs` 128 of 128 and 175 of 175, verifier PASS, eight browser scenarios with no page errors. This second round of fixes has not been reviewed by you.
- 2026-11-28: **The owner's answers** (asked by question): a restore merges; the effort rating is required before the next set; the four borderline pull/push exercises are cable; T-Bar Row and Skullcrushers are barbell; a new **Plate-loaded** tag; Pull-Ups and Calf Raises stay bodyweight, with a log of the owner's own body weight; one tag per exercise, a variant is a new exercise; hosting on GitHub Pages; the coach is to be designed to spend as few tokens as possible, capped at $5 a month.
- 2026-11-28: `workout-storage.js` changed (announced here). New: `withLock` (the draft lock, also used by `changeDraft`), `writeTogether` (several keys all or nothing, with rollback; `commit` uses it), the body-weight log (`readBodyweight`, `saveBodyweight`, `removeBodyweight`; key `workout-optimizer:bodyweight`; one weigh-in per date; both writers run under the lock and return Promises), and backup (`exportAll`, `backupName`, `readBackup`, `restoreBackup`). A backup holds workouts, program, answers, unit and weigh-ins, never the draft and never a coach key. A restore adds workouts and weigh-ins this browser lacks, merges answers (the browser's stand), and takes the program and unit only when asked, which is refused while a workout is unfinished. `isWorkoutChange` covers the unit and body-weight keys. Also exported: `readUnit`, `hasDraft`. Tests: new `tools/test-backup.cjs` (14), run by `verify-project.cjs`.
- 2026-11-28: New file `home-data.js`, and `index.html`, `home.js`, `home.css` changed (shared files, announced here). `index.html`: a `[data-bodyweight]` section before the library and a `[data-backup]` section ("Your data") after it, both hidden until the script runs and in `?preview=sample`, and the `home-data.js` script tag after `home.js`. `home.js`: one listener, `workout-data-changed`, which redraws the dashboard. `home.css`: `.home-data-*`, `.bodyweight-*` and `.home-data-confirm` rules, appended. Look and placement are my choices, yours to restyle.
- 2026-11-28: `workout.js` and `workout.html` changed (shared, announced here). The effort rating is required: a working set without one blocks **Log set** for a new set, **Finish exercise** and **Finish workout** (which opens the exercise that owes it). The ask is worked out from the saved sets (`unratedIndex`), so a reload or an old draft brings it back. The Skip button is gone from `#effort-ask`. Warm-ups are exempt.
- 2026-11-28: `equipment.js`, `program-setup.js` and `workout.js` changed. A seventh tag, `plate` (**Plate-loaded**): Leg Press, Hack Squat, Seated Calf Raise, Machine High Row. `jumpsFor(kind, unit)` gives plate pairs for it (5, 10, 20, 50, 90 lb; 2.5, 5, 10, 20, 40 kg), and `jumpQuestion(kind)` asks "How much do you add each time? Count both sides." A plate-loaded exercise starts at 10 lb (5 kg), marked as a guess. `verify-project.cjs` checks that every library exercise has a tag. New browser checks: `s-backup.cjs`, `s-required.cjs`, `s-plate.cjs`.
- 2026-11-28: Your review pass 1 of the above (8 findings) is acted on. **Fixed, each with a test:** an impossible date such as 2026-13-01 no longer throws, so a bad weigh-in can't block a backup or a file; a weight is rounded before the limit, so 1,499.99 lb is refused rather than saved and then lost; weigh-in writes take the lock, so a restore can't undo them; a file workout's id must be plain (`[A-Za-z0-9._:-]`, as the app makes them); a restore never adds a workout with the unfinished draft's id; a file that answers both ways about one workout gives neither. **Fixed in `home-data.js`:** a weigh-in from another tab keeps what you've typed and where the focus is. **Not taken:** finish and restore racing in a browser without Web Locks (every supported browser has them, and `finish` had the same unlocked write before), and the rollback overwriting a key written without the lock (the builder's program save, already recorded).
- 2026-11-28: Your pass 2 (5 findings) is acted on. All taken: the answer merge is linear; the busy flag belongs to the panel, so a redrawn form can't send a second save, and a finished save keeps anything new typed in the meantime; every control in the body-weight panel can get focus back after a redraw; a damaged draft holds back no id; the limit is described as "about 680 kg" (the check is the 1,500 lb one). Checks: 29, 15 and 14 tests, verifier PASS, `s-backup`, `s-required` and `s-plate` with no page errors.
- 2026-11-28 (Opus, from Fable's review): **Part A, logged data fixable and guarded.** The owner chose this first.
  - `progression.js`: **the typo question is wider.** A set is asked about when it is more than `typoRise` (25%) above the heaviest of the three sessions before **and** more than `typoSteps` (3) steps above it, with no step the share alone; or when it is **at or under** `typoBelow` (half) of the lightest. `oddWeight` takes the plan's step. `typoAbove` is gone. Traced cases now asked: 315 typed for 225, and exactly double or half (one side against both sides). Not asked: one step up, one 15 lb pin on a 30 lb stack, a pair of 10s, a back-off, the lighter start after a break, and another machine at two thirds (no "different equipment" mark, by the owner's choice). 29 tests, mutation 133 of 133.
  - `workout-storage.js`: `updateWorkout(id, { exercises, note })` and `deleteWorkout(id)`, both under the lock and written with `writeTogether`. An edit keeps the workout's id, date, name, program fields, finish time and targets, stamps `editedAt`, and drops the typo answer and any stall count tied to it. A working set needs a rating, except an old unrated set left unchanged (same weight, unit and reps). An edit leaving no sets is refused (`no-sets`). A delete also drops those answers and records the id in a new key, `workout-optimizer:deleted` (newest 5,000). The backup carries `deleted`. A restore skips a workout deleted here or in the file, joins the two lists, says how many it skipped, and still deletes nothing here. `isWorkoutChange` includes the new key. 17 backup tests.
  - The new `workout-edit.js` (mine) draws the editor. **Why not the logger's own set form:** that form belongs to the unfinished workout (`draft.active`, `editing`, one shared form), so using it for a finished one would mean reworking the logger. The editor uses the logger's classes (`set-fields`, `field-heading`, `set-effort`, `effort-options`, `warmup-toggle`, `add-set`, `edit-actions`) and the same checks.
  - `workout.html`, `workout.js`, `workout.css` (shared, announced here): **Edit workout** and **Delete workout** on the summary, under Back to home. A `#workout-edit` form takes the summary's place, and a `#workout-deleted` panel replaces it after a delete. `#summary-title` can now take focus. `?summary=<id>&edit=1` opens the editor. After **No, a typo**, the card offers **Fix it now** (focus goes to it) until a working set is logged on that card.
  - **Look and placement, for your review:**
    - Edit is a secondary button and Delete a quiet one, centered under Back to home.
    - Each set is a raised card: Weight (with its unit) and Reps side by side at every width, the 0 to 4+ ratings, then Warm-up set and Remove set on one row.
    - "+ Add set" copies the last set without its rating.
    - Delete and a Cancel with changes use the native `confirm()`, as the logger does.
    - The delete confirmation says a program workout's day counts as not done again, so Home shows it as missed.
  - **Assumption:** targets on a workout already open are not worked out again after "Fix it now". They are fixed at Start, as before, so the fixed numbers count from the next workout.
  - Checks: verifier PASS, mutation 133 and 175 of 175, all 12 browser scenarios with no page errors, including the new `s-edit.cjs` at 320, 375 and 1280.
- 2026-11-28: **Codex review of Part A, pass 1 (9 findings), all acted on except one:**
  - An editor opened before another tab's edit is refused (`opened`, error `changed`). `openEdit` reads the workout afresh.
  - Edits are matched by place, so an exercise logged twice in an old file keeps both entries.
  - The new `program.js afterDelete` moves later turn-skips down one when a workout on your own schedule is deleted, so the turn that reopens can be skipped. `deleteWorkout(id, { reprogram })` saves it in the same write.
  - A restore drops the file's answers about workouts it doesn't hold in the same version.
  - A backup holding only deletions can be restored (`deletions`).
  - Legacy sets are compared as the app reads them.
  - The editor is inert while a save waits.
  - The error region stays mounted, and a missing rating focuses its first rating button.
  - **Not taken:** the unit rounding of a weight under one step (the owner approved "at or under half").
- 2026-11-28: **Pass 2 (6 findings):**
  - **Fixed:**
    - Answering a typo question from an open logger is refused, with a message, once that weight is no longer in the workout (checked under the lock).
    - `afterDelete` sees the workouts as the agenda does.
    - The file's answers about a workout it leaves out are dropped too.
    - The save error is shown after `inert` is lifted.
  - **Not taken:**
    - An old unrated set's exemption "moving" to an identical new set. It never leaves more unrated sets than were saved.
    - The rounding case again.
  - Checks: 29, 15 and 19 tests, mutation 133 and 180 of 180, all 12 browser scenarios with no page errors.
- 2026-11-28: **Part B, the code coach. No network code.**
  - `progression.js` (shared, announced here): each session now carries `place`, `date` and `backedOff`. New exports: `sessions()` (the sessions the rules build on, newest first) and `helpers` (`sameWeight`, `hasLighter`, `backoffWeight`, `tidy`, `dayNumber`, `readPlan`, `slack`). The rules themselves are unchanged (29 tests, mutation 133 of 133).
  - `coach.js` (new, mine) is pure. `advise({ workouts, exerciseId, plan, today, answers })` gives:
    - the row (1 to 11) and the facts
    - the card (`short`, `stall` or `easy`), with its plans, the table's pick and the close-call mark
    - the targets, `changed`, a one-line reason, and a question (`backoff`, `swap` or `raise-range`)
  - Every plan passes `withinLimits` (Coach Limits) before a card can use it. All sentences are in `lines`, as plain text, and a back-off is always a weight. Every judgment number is in `settings` (version 1).
  - `workout.js` (shared): with the coach on, `planFields` asks the coach after the break check and the owner's answers.
    - A changed target shows "Coach: <reason>" on its card, with **Use the rule's target instead** (and back).
    - The coach's table owns the stall question.
    - A new "Raise the top of the range?" question widens the range in the program, and the rules carry on from the reps reached.
    - Finish now saves `backedOff` and `targetSource` on each exercise.
  - `workout-storage.js` (shared): `readCoach`, `setCoach`, `declineCoach`, `readCoachLog`, `logCoach` and `coachLogName`.
    - The keys `workout-optimizer:coach` and `workout-optimizer:coach-log` are kept out of the backup.
    - Every coach save fails quietly.
    - `withRoom` drops the oldest half of the coach log, then all of it, when a draft or a finished workout doesn't fit.
  - `home-data.js`, `index.html` and `home.css` (shared): a **Coach** section with Off and On-device coach (default off). It has a notice of what the coach does by itself and what it only asks, and **Export coach log**. It is hidden in the sample preview.
  - The log keeps one record per card: the row, the card, its plans, the pick, the close-call mark, what was shown, and the owner's actions (rule or coach chosen, question answers, the sets done at Finish).
  - **Assumptions:**
    - Home's "View exercises" still shows the rules' targets. The coach decides at Start.
    - A changed range (row 3) decides before a Yes to lowering (row 4), as the table orders them.
    - Progression's own bodyweight "add weight" and "set step" offers were never shown by the logger and still aren't. The coach does ask about a wider range for a bodyweight exercise with every set at the top.
    - Coach log writes are not under the workout lock. Two tabs at the same moment can lose a log record, never a workout.
  - Checks: coach 10, programs 15, progression 29 and backup 20 tests; mutation 133, 180 and 53 of 53; all 13 browser scenarios with no page errors, including the new `s-coach.cjs` (short card, stall question, bounce and range Yes, easy card, a full coach log at Start and Finish, the switch, the preview).
- 2026-11-28: **Codex review of Part B, pass 1 (13 findings):**
  - **Fixed:**
    - The legacy stall question no longer runs with the coach on.
    - A full browser drops coach log records before a workout save fails.
    - A malformed log record can't throw.
    - A range Yes carries on from the reps reached, and refuses a range changed in another tab or one `check()` rejects.
    - The bounce counts the set that went up, skips late and first-back sessions, and its hold counts from the first held session.
    - A late or first-back session restarts the flat count (Coach Table, "What starts the flat count again").
    - The "again" swap is asked at flat 2 where the back-off would have been.
    - The limits check the unit and allow at most one step down (except a back-off).
    - A re-plan keeps "rule chosen".
    - A bodyweight exercise at the top asks about a wider range.
  - **Not taken:** row 3 before row 4 (the table's order), and progression's add-weight and set-step offers (pre-existing, out of scope).
- 2026-11-28: **Pass 2 (5 findings), all fixed:**
  - The held bounce look-back ends with the hold.
  - The bounce is judged set by set.
  - A raised range is kept through later re-plans (`rangeRaised`).
  - "Rule chosen" sticks even while the coach agrees.
  - The swap is logged only once the picker opens.
