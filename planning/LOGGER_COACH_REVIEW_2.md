# Logger coach (track D2): review 2, correctness and data safety

Reviewer 2 of 2, 2026-12-09 to 2026-12-13. Scope: the Why / Next time logic against `progression.js` and `coach.js`, the `doneSummary` / `setRuns` change, the split of `workout.js` into `workout-sheets.js` / `workout-summary.js` / `workout-why.js`, and draft and saved-workout compatibility with `main` at `c262570`. Work reviewed uncommitted in `C:\Claude\.worktrees\logger-coach` (`git diff main`). No app file was edited.

## Verdict

**Not ready to merge as it stands: one Must.** Offline, the logger does not open at all, because the three new scripts are not in the service worker's saved set. That is a one-line fix in a file another track owns. Saved data is safe: nothing stored changed shape, and drafts and finished workouts move between `main` and this branch in both directions with identical results. The Why and Next time words are right in the ordinary cases (8,000 generated cases agree with the logger) and wrong in a handful of specific ones, listed under Should.

## What was run

| Check | Result |
| --- | --- |
| `node tools/verify-project.cjs` | Pass (all 18 suites, including the 44 new logger coach tests) |
| `s-logger-redesign`, `s-logger-extras`, `s-logger`, `s-start`, `s-edit`, `s-required`, `s-plate`, `s-logger2`, `d2-logger-coach` on port 8320 | All pass |
| `s-workout-redesign` on port 8320 | Its own line says PASS; exit 1 from a font error in its last step, which opens `file:///C:/Claude/Workout app/library.html` (the main checkout, not this branch). Not caused by this track. |
| Draft and saved-workout compatibility, both ways, against a frozen copy of `main` `c262570` (`compat.cjs`) | Pass, 20 of 20 |
| Next time against the next real start, in the browser with the clock moved forward (`nexttime.cjs`, `nexttime2.cjs`) | Same in 5 of 6 runs; differs after a break (S1) |
| Next time and Why against a mirror of `planFields`, in Node (`adversarial.cjs`, `adversarial2.cjs`) | 8,000 generated comparisons equal, coach on and off; the hand-built cases below differ |
| The logger with no signal after one online visit (`offline.cjs`) | **Fails on this branch**, works on `main` (M1) |

Scripts are in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-d2b\`. `tools/fixtures/old-app/` holds only the old nutrition files, so the old logger was taken from `git archive main`.

## Must

### M1. With no signal the logger refuses to open

- **Where:** `service-worker.js:48-74` (`shellFiles`) has no `workout-why.js`, `workout-sheets.js` or `workout-summary.js`; `workout.html:25-27` loads them; `workout.js:2574` stops when any is missing.
- **What happens:** the worker answers only files in `shellFiles` from its saved set; any other script goes to the network. In a gym with no signal the three scripts fail to load and the page shows "This page is out of date. Reload it to get the latest version. (logger-files)". Reload cannot fix it. A workout in progress cannot be continued and none can be started until the phone has a signal. Measured: after one online visit, offline, this branch shows that message; `main` opens the logger. The saved set on the branch holds 67 files and none of the three.
- **Second effect:** the three files are outside the version stamp, so a later change to one of them would not make phones fetch a new set, and old and new files could mix.
- **Fix (at merge, in D3's file):** add the three names to `shellFiles`, then `node tools/stamp-offline.cjs`. The builder could not make this edit under rule 2; it must be on the merge list.
- **Also worth adding (D3 or D1):** a test in `tools/test-offline.cjs` that every local script and stylesheet a saved page loads is in `shellFiles`. `verify-project.cjs` passed with this bug in place.

## Should

### S1. Next time is wrong once two weeks have passed

- **Where:** `workout-why.js:162` and `:165` call `nextTargets` and `advise` with no `today`; `workout.js:2063`.
- **What happens:** the break check never runs, so a summary opened 14 days or more after the workout still promises progress. Measured in the browser, summary reopened 21 days later, day started the same moment: Next time said "140 lb × 8, 8, 8, the weight goes up"; the logger asked 120 lb × 12, 12, 12 ("Back after 21 days"). No start date can make the card true from day 14 on.
- **Fix:** pass `today: localDate()` from `summaryData` to both calls. On the day of the workout nothing changes (0 days); later the card says "Back after N days" as the logger will. Add a test at 15 and 43 days.

### S2. The fallback still marks a session "Today's target builds on this one"

- **Where:** `workout.js:1616` passes `builtOn: result?.last?.workoutId` whatever `explainTarget` decided; `workout-why.js:102-105`.
- **What happens:** when the re-run does not match the draft's targets, the pop-up correctly says "Today's target was set when this workout started", and then marks the re-run's session as the one built on. That session is by definition not the one. Case: bench has a set in, then "No, a typo" on another exercise sets that workout aside. Bench's target (11, 11, 11) came from the set-aside workout; the pop-up marks the older workout (9, 9, 9), which would give 10, 10, 10. Same after "Fix it now".
- **Fix:** mark a session only when `explain.source` is `rules`, `coach` or `back-off`; never for `started`. For a break with outcome `restart` do not mark one either, since you pick the weight.

### S3. A break of 14 to 20 days after "Yes, lower it" is explained wrongly

- **Where:** `workout-why.js:48-50`.
- **What happens:** `progression.js` reports outcome `lighter` whenever a weight went down, including one step down after a Yes inside the 14-to-20-day band. The words then read "Back after 15 days, three weeks or more away. About 10% lighter than last time". 15 days is not three weeks, and 100 lb to 95 lb is one step, not 10%. The old one-line note has the same "About 10% lighter" slip on `main`; the new sentence adds the false "three weeks".
- **Fix:** choose the words from `result.break.band` and `result.lowered`: band `14-20` or `lowered` true gives "Back after N days. One step lighter, as you asked, with the same reps." Keep the 10% line for band `21-41` with `lowered` false. When the rep range also changed, say the reps start at the bottom instead of "same reps" / "Last time is repeated".

### S4. Next time says "Not in your program now" after a new program is set up

- **Where:** `workout-why.js:136`.
- **What happens:** program setup gives every new program a new id (`program-setup.js:384`). Open the last workout's summary after that and every exercise reads "Not in your program now, so there is no target", including the ones the new program has. The logger will give them a target from the same history. Measured: card says no target; the logger asks 135 lb × 11, 11, 10.
- **Fix:** when the program id or day no longer matches, look the exercise up in the current program (any day that plans it) and work the target out with that day's sets; say "Not in your program now" only when no day plans it.

### S5. Next time gives a target for an exercise this day will not ask for

- **Where:** `workout-why.js:139-141` (falls back to `entry.plannedSets` when the day does not plan the exercise).
- **Two cases, both measured:** (a) an exercise removed from the day keeps its entry in `program.exercises`, so the card still says "100 lb × 8, 8, 8"; the day will not ask it. (b) an exercise swapped in "just this workout" that another day plans: the card says "225 lb × 10, 10" (the two sets left of the swapped-out exercise); the other day asks 225 lb × 10, 10, 8, 8.
- **Fix:** as S4: take the sets from a day that plans the exercise, else show no target ("Not in this day of your program now").

### S6. Why and Next time are silent about a waiting typo question

- **Where:** `workout-why.js:106` and `:173` ignore `result.typo`.
- **What happens:** with 315 logged where 135 was, the rules build on the session before and ask "Is 315 right?". Next time (shown under a workout that says 315 × 8, 8, 8) reads "135 lb × 11, 11, 10. Add a rep: one more rep than last time", with no word that today's sets are not the ones built on. It matches the logger only until the question is answered. The Why pop-up has the same gap, softened by the "builds on this one" mark.
- **Fix:** when `result.typo` is set, add one line: "Your newest session is not built on yet: the logger first asks whether 315 lb was right."

### S7. The change from last time treats more help as progress on assisted exercises

- **Where:** `workout.js:1199-1202` and `:2022`; `logger-extras.js:326`.
- **What happens:** on Assisted Pull-Up the weight logged is the help. Going from 40 lb to 50 lb of help shows a green "+10 lb on your top set since last time". Ruling A3 of 2026-12-03 (`records.js:17-19`) already says more help is not progress, and bests leave these exercises out.
- **Fix:** return no change line when `workoutRecords.assisted(exerciseId)` is true, in both places.

### S8. "Bodyweight" is said for any 0 weight

- **Where:** `logger-extras.js:304`, `workout-why.js:14` and `:193`, `workout.js:2068`.
- **What happens:** a plate-loaded machine counts plates only, so an empty Leg Press sled is 0 lb. The Done chip, the summary line, the share card and the target ("Today's target: Bodyweight × 9") then call it bodyweight. `main` already has the right test in `targetWeightText` (`workout.js:1205`: bodyweight only when the plan has no step).
- **Fix:** say "Bodyweight" only for a bodyweight exercise (plan step `null`, or the equipment tag when there is no plan); otherwise keep "0 lb". The screen-reader text of a chip still says "0 lb × 12" (`setLabel`) while the chip shows "Bodyweight × 12": make both the same.

### S9. The tone can go silent for good after the phone was locked, and may stop music

- **Where:** `logger-extras.js:108` and `:123` resume only when the state is `suspended`.
- **What happens:** Safari on an iPhone puts an audio context in the state `interrupted` after a lock, a call or another app taking sound. Neither `unlock()` nor `play()` resumes that state, and `play()` still returns true. Locking the phone between sets is normal, so the tone can stop working until the page is reloaded.
- **Fix:** resume whenever `context.state !== 'running'`.
- **Not verifiable here:** whether creating the audio on the first tick pauses or ducks music from another app on the owner's iPhone. Where `navigator.audioSession` exists (Safari 16.4 and later), set `navigator.audioSession.type = 'ambient'` before creating the context, so the tone mixes with music and obeys the silent switch. Test on the phone with music playing before the sound stays on by default.

### S10. The share card can drop exercises without saying so

- **Where:** `workout-summary.js:110-133`; `workout-why.js:196-206` (`more` counts rows past six, not rows that did not fit).
- **What happens:** by the layout's own numbers, six rows fit only with no new best. With one best five fit; with two, four. A six-exercise workout with two bests draws four exercises and no "and N more"; seven exercises draw four and say "and 1 more".
- **Fix:** count the rows actually drawn and print "and N more" from that.

## Could

- **C1.** `workout-why.js:100`: the coach's Why text says "Use the rule's target instead is in the ⋯ menu" after a working set is logged, when the menu no longer offers it (`workout.js:1627`). Say it only before the first working set.
- **C2.** `workout-why.js:107-108`: after a re-plan where the coach now agrees with the rule, the extra line reads "The coach suggested 100 lb × 9, 9, 9; you chose the rule's target" under the same target. Add it only when `item.coach.changed`.
- **C3.** `workout-why.js:75`: "as you had no reps left" is also said for an unrated set when the program's usual effort is 0. Say "counted as no reps left" for an unrated set.
- **C4.** `workout-why.js:125`: the sessions table shows every working set, while the rules count only the planned ones and leave out guessed old warm-ups ("100 lb × 10, 9, 8, 12, 12" beside lines about three sets). Show the counted sets, or add "first 3 sets count".
- **C5.** `workout.js:2061` and `workout-why.js:119`: "newest" and the table's order go by date, then finish time; `progression.js` goes by finish time alone. A draft started on the 3rd and finished on the 9th, with another workout on the 5th: the 5th's summary shows Next time built on the other workout, and the table lists the built-on session second. Use the rules' order (`finishTime`) in both.
- **C6.** `logger-extras.js:326-331`: units mixed across days give noise such as "+0.1 lb on your top set" (225 lb after 102 kg). Treat a difference under half the smaller plate (say 1 lb or 0.5 kg) as the same weight.
- **C7.** `logger-extras.js:294`: 0 kg followed by 0 lb gives two chips, "Bodyweight × 12 · Bodyweight × 10". Treat no weight as one run in either unit, as `progression.js` `sameWeight` does.
- **C8.** `workout-why.js:188` and `:203`: the card's "lifted" figure is always in lb, also for someone who logs in kg (shown only when the workout has no time).
- **C9.** `workout-sheets.js:270`: with no earlier session the heading reads "Last 0 sessions". Use "Last sessions".
- **C10.** `workout.js:1616`: `recentSessions` is outside the `try`. Put it inside, so the pop-up still opens on a damaged record.
- **C11.** `workout.js:2374`: a set logged with the Enter key does not unlock the sound; only a tap on the tick does. Unlock on the form's submit too.

## What was checked and found right

- **Why: same inputs as at the start.** `whyFor` uses the plan, coach result and back-off frozen in the draft, the draft's own start date for the break check, the widened history after a raised range, and the page's finished workouts (the open workout is never among them). The unit setting plays no part. Swapped-in exercises carry their own plan. At an ordinary start the fallback never fired in 8,000 generated cases, and the coach's words appeared exactly when the coach set the target. The only input read afresh is the answers, which is what makes S2 possible.
- **Next time equals the next start** in the ordinary case: coach off, coach on with a changed target (140 lb × 8, 8, 8, "up one step early"), a Yes or No to lowering, a changed rep range, a changed set count, and a typed 315 (same target as the logger, see S6).
- **Runs:** kg and lb at the same number stay separate, warm-ups are left out of the line and kept as their own muted chips, a weight that returns is its own run, drop sets read in order, and a set edited in a pop-up redraws the line, the chips and the change.
- **The split of `workout.js`:** read line by line against `main`. Every handler, focus move, save and draft write stayed in `workout.js`; the moved code only draws. No behaviour was lost. Added behaviour, all intended: the Why button and pop-up, the change line, a 10 ms buzz on log, rating and Finish exercise, the sound switch.
- **Stored data:** no new field in the draft or the saved workout. In-progress drafts and finished workouts made by `main` and by the branch are identical once ids and times are set aside. A `main` draft resumed and finished by the branch, and a branch draft resumed and finished by `main`, both save the same workout as `main` alone. Opening Why or a summary writes nothing. Why and Next time never write the coach log.
- **Sound and its key:** `workout-optimizer:rest-sound` is the only new key. It is not in the backup, `main` ignores it and leaves it in place, and every audio call is wrapped so it cannot stop a set being logged.
- **Share card memory:** the canvas is emptied after the picture is made; the picture's address is released when a new card is made and 60 seconds after the window closes; a slow picture that arrives after closing is dropped.

## Rulings on open decisions

1. **Three new scripts outside the saved set:** not acceptable. Fix at merge (M1).
2. **Next time only on the newest workout:** keep. Use the rules' order to decide "newest" (C5).
3. **Fallback when the re-run does not match:** keep it; it is the right safe answer. Remove the session mark in that case (S2).
4. **Next time and the calendar:** pass today's date (S1). A promise the logger will not keep is worse than a card that changes as days pass.
5. **Sound on by default:** allowed only after the phone test with music playing, with the ambient setting and the resume fix (S9). If music is interrupted, default to off.
6. **"Bodyweight" for 0:** only for bodyweight exercises (S8).
7. **Change from last time on assisted exercises:** leave it out, as bests do (S7).
8. **The 10 ms buzz:** fine. It does nothing on an iPhone and cannot block a save.

## Decisions worth the owner's attention

1. **The logger must open with no signal.** This branch breaks that until the three files join the saved set (M1). Confirm at the merge by opening the logger in airplane mode.
2. **Sound at the end of a rest is on for everyone by default.** Try it on your iPhone with music playing and with the phone locked between sets (S9). If it pauses or lowers the music, it should start off.
3. **What Next time should promise.** It can only be exact for the next two weeks and for the same program. Fixes S1, S4, S5 and S6 make it say so; the alternative is to hide the card whenever it cannot be exact.
4. **Assisted exercises** still have no way to record help as help. Until they do, any "progress" line on them should stay off (S7).
