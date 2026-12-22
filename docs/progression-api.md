# Progression and program API

The shapes and calls of `progression.js` and `program.js`, taken from the handoff of 2026-11-26 and 27. Where this and the code disagree, the code is right. Rules: `progression.md` and `programs.md`.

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
- Spec: `10-Projects/workout-app/specs/coach/Progression Rules.md` in the vault. The note and the code change together.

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
- Spec: the notes in `10-Projects/workout-app/specs/programs/` in the vault.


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
