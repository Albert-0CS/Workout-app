# Programs (step C): review 2, correctness and saved data

Reviewer 2 of 2, 2026-12-17. Reviewed: the uncommitted changes in the `programs-view` worktree against `086b697`. The phone runs `c262570`. `workout-storage.js` and `program.js` are byte for byte the same in `c262570` and `086b697`, and the two files in `tools/fixtures/old-app/` are byte for byte `c262570`'s.

No app file was edited and nothing was committed. My scripts are in `/private/tmp/claude-501/s/432179624025/scratchpad/r2c/` (the builder's `c-*.cjs` were copied there, not changed). I did not have the builder's written report, so the builder's decisions below are read from the code and its comments.

**Short verdict.** No Must. I could not lose or corrupt a program or a workout with the new code: not with a write failing at any point, a full storage, two documents racing, unreadable data, the old app in between, or 3,000 random swap histories. Six Shoulds, mostly wording at merge, one product rule, and test gaps.

## 1. The writeTogether question

### What the builder said
The phone's version can delete the program when a browser refuses every write.

### Verdict: true as written, and wider than stated. Very unlikely on an iPhone.

**Confirmed with the real `c262570` code** (`x1-writetogether.cjs`: the file from `git show c262570:workout-storage.js`, run against a stand-in storage whose `setItem` always throws while `getItem` and `removeItem` work):

| Action | Keys deleted for good |
| --- | --- |
| Save the program on the program page | `program`, `weight-unit` |
| Edit a finished workout | `workouts`, `answers` |
| Delete a finished workout | `workouts`, `deleted`, `program` |
| The logger saves a draft with the program | `program` |
| Restore a backup with its program | `workouts`, `answers`, `bodyweight`, `deleted`, `program`, `weight-unit` |

So it is not only the program: every finished workout can go. The cause is the roll-back in `writeTogether` (`workout-storage.js` lines 157 to 174 at `086b697`): after a failed write it removes every key it was given, including keys it never wrote, then tries to write the old values back. If those writes are refused too, the keys stay removed. `086b697` behaves exactly as `c262570`. The new code in this worktree loses nothing in the same run.

**It needs a browser that refuses every write.** Two other kinds of failure do no harm in the old code:
- One write fails and the rest work: everything is put back (all five actions).
- A truly full localStorage: everything is put back, because removing first always leaves room for the old values. Checked in real Chrome with the origin filled to its limit (5,236,755 characters of filler, 20 to spare): editing a workout, saving a longer program and restoring 30 workouts were each refused with `QuotaExceededError`, and storage was byte for byte as before, in the old code and the new (`b2-quota-tabs.cjs`).

**How likely on an iPhone: very unlikely.** I read the current WebKit source (`StorageAreaMap.cpp`, `SQLiteStorageArea.cpp`). In Safari, `setItem` throws only when the origin's own localStorage limit (about 5 MB) is passed, and that check is done in memory. That is the "truly full" case, which the old code survives. A failing disk or database does not make `setItem` throw: the page is told the write worked and it is dropped later, so the roll-back never runs. I found no path in current Safari to "every write throws while reads and removes work". What is left is a second tab writing in the same instant while storage is at its limit, and browsers that refuse all storage (old private modes), which have nothing saved to lose. I did not test on a real iPhone or in Safari: this rests on the source and on Chrome.

So it is a latent hazard with a very bad outcome and a very small chance, not a bug the owner is likely to meet.

### Can the fix go alone into the update that ships first (`run2-merge`, `086b697`)? Yes.

- The new `writeTogether` depends on nothing else in step C. Its five callers at `086b697` (`updateWorkout`, `deleteWorkout`, `restoreBackup`, `commit`, `saveProgramAndUnit`) each pass distinct keys, which is all it needs.
- It stays safe under a full storage because of the ordering by size. Without the ordering, a roll-back can fail when one value shrank, another grew into the room and a third write failed. Test 2 below proves that.
- Checked: `086b697` with only this change, whole suite. Everything passes except two failures that are not from this change: `history.html: missing offline dependency progress-body.css` (step A's, failing before too) and the timing test `a year of logging (about 5,000 entries) is worked out quickly`, which failed once while other agents were loading the machine and passes in the worktree run. `service-worker.js` needs `node tools/stamp-offline.cjs` afterwards, as for any app file.
- It changes no saved key, shape or backup.

**Recommendation:** lift it into step A. It is a Should for step A, not a reason to hold the release.

### The smallest diff (apply to `workout-storage.js` at `086b697`)

Saved as `/private/tmp/claude-501/s/432179624025/scratchpad/r2c/writeTogether-lift.diff`.

```diff
@@ -154,20 +154,23 @@
-  // Writes several values, all or nothing. pairs: [[storage key, text or null to remove]]. If any write fails,
-  // everything written is put back as it was, so the old values have room to go back in, and the error is thrown.
+  // Writes several values, all or nothing. pairs: [[storage key, text or null to remove]]. If any write fails, what was
+  // written is put back as it was and the error is thrown. Only keys that were written are touched, and an old value is
+  // never removed on the way (2026-12-17): in a browser that refuses every write, removing first lost it for good.
+  // The values that get smaller go back first, so the larger ones have the room they had.
   function writeTogether(pairs) {
-    const before = pairs.map(([key]) => [key, localStorage.getItem(key)]);
+    const before = [];
     try {
       for (const [key, text] of pairs) {
+        const old = localStorage.getItem(key);
         if (text === null) localStorage.removeItem(key); else localStorage.setItem(key, text);
+        before.push([key, old, (old?.length ?? 0) - (text?.length ?? 0)]);
       }
     } catch (error) {
-      for (const [key] of before) {
-        try { localStorage.removeItem(key); } catch { /* the next step still tries */ }
-      }
-      for (const [key, value] of before) {
-        if (value !== null) try { localStorage.setItem(key, value); } catch { /* nothing more can be done */ }
+      for (const [key, old] of before.sort((a, b) => a[2] - b[2])) {
+        try {
+          if (old === null) localStorage.removeItem(key); else localStorage.setItem(key, old);
+        } catch { /* nothing more can be done */ }
       }
       throw error;
     }
```

One wording slip in the comment, to fix when lifting: "The values that get smaller go back first" should read "The values that got larger go back first" (putting those back frees the room). The code is right.

### The tests it needs (add to `tools/test-backup.cjs`)

Saved as `/private/tmp/claude-501/s/432179624025/scratchpad/r2c/writeTogether-lift-tests.diff`: two tests, and one line in the test's stand-in storage so `control.full` also gets the value being written and a test can measure room.

1. **"a browser that starts refusing every write loses nothing"**: the five actions above, refused from the first write and from the second. Every key must still be saved, and when nothing could be written nothing may have changed.
2. **"a save that fails in a full browser puts the values that got larger back first"**: the logger saves a shorter program, longer answers and a draft that does not fit, with five characters to spare. Everything must be exactly as it was.

Proof that they catch the mistakes (run in a scratch copy of `086b697`):

| Storage code | Result |
| --- | --- |
| `086b697` unchanged | test 1 fails: `saving the program, refused after 0: workout-optimizer:program is still saved` |
| lifted fix | both pass (37 backup tests) |
| lifted fix without the ordering | test 2 fails: `everything is exactly as it was` |
| lifted fix, removing before putting back | fails |

## 2. Findings

### Must
None.

### Should

**S1. Lift the `writeTogether` fix into step A, with its two tests.** Section 1. If it is not lifted, add test 2 in step C anyway: nothing in step C's tests covers the ordering (removing `.sort(...)` or reversing it passes every test today).

**S2. A fixed-weekday program swapped out before today's workout is done comes back with that workout as "missed".** `program.js` lines 566 to 572 (`pause`): for fixed weekdays the time away starts tomorrow, for a rotation it starts today when today's workout is still to do.
- Measured (`x6-swapday.cjs`): swap away on Wed 2026-12-09 with Full Body B due, back on Mon 2026-12-21. Fixed weekdays: pending is `Full Body B 2026-12-09 missed`, then `Full Body A 2026-12-21`. Rotation: pending is `Pull 2026-12-21` only.
- In real Chrome, back the next day, Home says: "Missed workout. Upper B. Planned for Thursday, December 17. Do it or skip it, and today's Lower B opens." The missed workout blocks today's until it is done or skipped.
- The natural moment to swap is the morning of a training day, so most swaps will leave one of these behind. One tap on Skip clears it, and the swap question does warn ("Missed: Upper B, Thursday, December 17."), so this is a product rule, not a defect.
- Fix if the owner agrees: use one rule for both kinds. At line 569 drop the `program.schedule === 'rotation' ?` condition, so `due` is today's slot for either schedule, and update the comment, the test in `tools/test-programs.cjs` that expects the swap day to stay pending, and the two `away:` entries in `tools/mutate.cjs` that quote the line. A swap back on the same day still brings today's workout back, because no closed stretch is recorded then.

**S3. The restore screen does not know about saved programs** (`home-data.js`, not a step C file: a "needs at merge"). Measured with the lines `home-data.js` has today (`x5-restore.cjs`):
- Line 211, the tick box: "Your program in this browser would be replaced." No longer true. With the box ticked the program in use here is saved beside the others (in use `pa`, saved `px:Mine, pb, pc`). Suggested: " Your program in this browser would be saved in Programs, with its place."
- Lines 159 to 166, the result: saved programs added are never mentioned, and a file that adds only programs gets "Nothing new to add. Everything in the file is already here." after 1 program was added. Such a file is real: export from a phone with saved programs and none in use. Fix: add `done.programs ? count(done.programs, 'saved program') : null` to `parts`.
- Lines 182 to 185, the summary before restoring: add a line from `summary.programs` and `summary.newPrograms`, such as "It has 2 other saved programs (1 new)."
- With the box unticked the file's program is now kept as a saved program (`done.programs` counts it). That is a good rule, but the screen should say it.

**S4. "Also use its program" silently replaces a saved copy of that program here.** `workout-storage.js` lines 794 to 802. Measured: B in use, A saved here and renamed "First, edited here"; restore a file whose program in use is A, box ticked. A from the file comes into use, the local saved copy stays hidden in the list under the same id, and at the next swap away it is written over: saved shows `pa:First`, and "First, edited here" is gone. The comment at line 767 says a program here with the same id stays as it is here "except the one in use", which this case contradicts.
- It needs a backup whose program in use is one you later put aside and edited, so it is narrow. The old app replaced the program in use the same way.
- Fix, either: (a) name it in the tick box text when the file's program is saved here ("... “First” saved in this browser would be replaced by the file's copy"), or (b) let here win: when the file's program id is among the saved ones here, swap the local copy in instead of the file's. I prefer (a): it keeps "use the file's program" meaning what it says. Add a test either way.

**S5. Test gaps that let real mistakes through.** I broke the new storage code in 47 ways and ran `tools/test-programs.cjs` and `tools/test-backup.cjs` (`mutants.cjs`): 30 caught, 17 not. Six of the 17 are harmless or cannot be seen in a test (order of the saved list, a list rewritten when nothing changed, a hidden copy written twice, the hidden copy left as it was, `withRoom` on a swap, the storage event). These eleven are real mistakes that pass today:

| Mistake | Test to add |
| --- | --- |
| Restore with the program: the program in use here is put aside without being paused (line 799) | After the restore, swap back days later: no missed workouts from the time between |
| Restore without the program: the file's program is saved without being paused (line 798) | The same, for the file's program |
| Start a new program: the one in use is put aside without being paused (line 914) | The same, through `saveProgramAndUnit` |
| The finished workouts are not passed to `pause` (line 107) | A rotation swapped out after today's workout is done: on return the next workout comes, not the same one again |
| A swap to the program already in use is allowed (line 117) | Swap away and back, edit, then `swapProgram` to its own id: refused, edit kept (I ran this by hand: refused, `program-changed`) |
| Restore writes the program before the list (lines 801 to 802) | The "closed between any two writes" loop the swap test already has, for a restore |
| The date of a swap is the UTC day, not the local one (line 103) | A swap at 00:30 and at 23:30 local time. Every test uses 10:00, which is the same day in both |
| `pause` throwing is not caught (line 107) | A saved program `pause` cannot read is put aside as it is |
| `writeTogether` puts values back in no order, or the reverse order | Test 2 of section 1 |
| A swap or a start is saved without making room first | Optional: a full storage with a coach log |

`program.js` itself is well covered: `node tools/mutate.cjs program` gives "189 of 189 broken versions caught".

**S6. If the update is ever rolled back, a rotation that was swapped away and back is out of step in the old app.** No code change asked; see section 4 and "Decisions worth the owner's attention". Fixed-weekday programs only show extra missed workouts, which one tap clears.

### Could

- **C1. `program-in-use` has no message.** `program-setup.js` lines 594 to 597. Deleting a saved program that another tab has just put in use shows "That could not be saved in this browser. It may be out of space." Add the code to `FAILED` with the "Your programs changed while this page was open" text.
- **C2. Two programs with one name after a restore.** Measured: here "First" and "Second", the file brings other programs called "First" and "Second": the list shows `py:Second, pa:First, pb:Second, pc:Third` beside `px:First`. The boxes differ in schedule, size and last workout, and each can be renamed. `P.uniqueName` on restore would number them.
- **C3. A file's program kept as a saved one is put aside from the day of the restore, not the day the file was made.** Line 798. Measured: file made 2026-12-10, restored 2026-12-17 without the box: swapping to it that day shows 7 missed workouts. Pausing at the file's `exportedAt` date would give none after it. Restoring with the box has always shown that gap.
- **C4. A program with no id.** The app has given every program an id since its first version, so this needs a hand-made file. Measured: it can be put aside and swapped back; it cannot be edited while saved (`storeProgram` refuses with `program-changed`, line 131); and it is in a backup but dropped by a restore (line 680).
- **C5. Unreadable saved programs are written over.** `readShelf` (line 88) reads unreadable text as an empty list, and the next save replaces it. Measured: the key held a cut-off JSON text, a new program was started, the text was overwritten. It could not be read by any version, so nothing readable is lost; keeping the text under a second key would cost little.
- **C6. Unreadable workouts stop a swap with the wrong words.** Measured: `swapProgram` and `saveProgramAndUnit` reject with `SyntaxError: Unexpected end of JSON input`, and the page shows the "may be out of space" message. Nothing is changed.
- **C7. After the old app replaces the program in use, the replaced program comes back from its older copy without being put aside.** Measured: old app replaced B (in use since 2026-12-09); the new app lists `pb:Second` with no open `away`. Swapping to it later counts all the time since as missed. It is the design keeping B from being lost, and it only happens with the old app in between.
- **C8. `nutrition.js` line 374 matches a done workout by day and date without the program id.** A copy of a program has the same day ids, so after a swap to a copy a workout of the first program on the same date reads "Training day: ..., done". A label only; not a step C file.
- **C9. The count before a restore includes repeats.** A file listing one program twice plus its own program in use reports `programs: 4, newPrograms: 2`. Hand-made files only.
- **C10. Comments.** The `writeTogether` comment (section 1) and the restore comment at line 767 (S4).
- **C11, noted only.** In a browser refusing every write, a failed swap also drops the coach log (`withRoom`). That is how `withRoom` has always answered a full browser.

## 3. Saved data: what was tried, with results

**Write failures in the new code** (`x2-failures.cjs`). Swap, swap with a unit change, start a new program, save a new and an edited saved program, delete a saved program, skip on Home, delete a workout with a saved own-schedule program, restore with and without the program. For each: the page closed after each write, one write failing, every write refused from each point on, and a full storage.
- Programs lost in any case: 0. Workouts lost: 0.
- A failure with a working roll-back leaves storage unchanged.
- With every write refused, what was already written stays written (it cannot be undone), and every program is still readable. Example, swap refused at the second write: the list holds both programs and the one in use is still the old one.
- Write order is the list first, then the program (`programs, program`, and `workouts, answers, programs, program, weight-unit, deleted` for a restore), so at each moment every program is in at least one place.

**A full localStorage in real Chrome** (`b2-quota-tabs.cjs`): a swap is refused with `QuotaExceededError`, storage is byte for byte as before, and the page says "That could not be saved in this browser. It may be out of space. Nothing was changed."

**Two documents with the real Locks API and storage events** (`b2b-tabs.cjs`; a frame stands in for a second tab, since a phone app has one):
- Two swaps at once: one swapped, one `program-changed`; in use `pb`, saved `pa, pc`. Nothing lost.
- The list in the first document redraws when the second swaps.
- The swap question open in one, the program deleted in the other, then Yes: "Your programs changed while this page was open. Reload the page to see the latest." The program in use is untouched.
- An unsaved edit in one, a swap away and back in the other, then Save: refused with the same words, and the `away` the other document recorded is kept.

**Unreadable data:** C5 and C6 above. An unreadable program in use is shown as "No program is in use"; using a saved one or starting a new one then writes over it, as setup in the old app would.

## 4. Update and downgrade

Real Chrome, 375 x 812, the old app (`c262570`, from `git archive`) and the new one served from one origin so they share storage (`b1-update.cjs`). The phone's data was made by the old app's own code: an upper/lower program on Mon, Tue, Thu, Fri from 2026-11-30, ten workouts, answers, a weigh-in, the coach on. All 17 checks pass.

**Old data into the new app.**
- Five pages of the new app opened: no key of the phone's data changed. One new key appears, `progress-view`, from the Progress page of the update already in `086b697`, not from step C.
- Today's targets in the logger are the same in the old and the new app (65, 75, 90, 95, 105 lb).
- A swap changes `program` and `programs` only. The copy put aside is the phone's program byte for byte plus `away`.
- A real logger workout started under the second program; a swap is refused while it is unfinished (`unfinished-program-workout`); finished, it carries that program's id and name.
- Back the next day: the program is byte for byte what the phone saved, with no `away` at all, and the open workout's targets are the same as before the swap.
- Back 14 days after the first swap: the program is the phone's byte for byte plus `away: [{ from: 2026-12-19, until: 2026-12-31 }]`. Answers, weigh-ins, the coach switch and the unit are byte for byte as saved. Every workout the phone saved is byte for byte the same, with the one new workout after them.
- Targets after 14 days are lower (60, 70, 90, 85, 95 lb). That is the approved break rule in `progression.js` (14 days since the exercise was last trained: repeat last time), not the swap: the old app gives the same numbers on the same data.

**The old app on data the new one wrote.** The builder's claim holds: the old app accepts the program (`check()` gives no problems) and ignores `away`.

| | New app | Old app, same data |
| --- | --- | --- |
| Fixed weekdays, real Chrome, 12 days away | "Missed workout, 1 of 2" (the two real ones from before) | "Missed workout, 1 of 8": six more, one for each planned day of the time away |
| Fixed weekdays, Node, 12 days away, nothing missed before | 0 missed | 4 missed |
| Rotation, Node, 12 days away | 0 missed, today is Legs | 8 missed, today is Pull |

- **"Skip all N missed" clears it.** In real Chrome the old Home showed "Skip all 8 missed"; after the tap: 0 missed, `away` still saved (the old app writes the program back whole), 8 skips added. The new app then shows "Today's workout, Upper B". The extra skips sit on days the new app plans nothing for, so they change nothing there.
- The old app leaves `programs` alone, and its program page edits the one in use as before.
- **A rotation stays out of step in the old app** (`x3-downgrade.cjs`). After the skips the old app plans `21: Pull, 22: Legs, 23: rest`, the new one `21: Legs, 22: rest, 23: Push`. A Pull workout logged in the old app on the 21st does not fill the new app's Legs slot: back in the new app, today's Legs is still due. Nothing is lost, the workout is in Progress, but the two versions disagree until the rotation is started again. Fixed weekdays agree in both versions on every day after the return.
- **The new app again:** both programs listed, the right one Active, today's workout open.

## 5. Swapping: the schedule maths

`x4-schedule.cjs`: 3,000 random histories against a day-by-day model of my own. Fixed weekdays and rotations, workouts done, skips, days moved to other weekdays (1,444 moves), 46,244 swaps away and 45,363 back, 8,397 away-and-back on one day, starts on 2026-11-30, 2026-12-20 (year end), 2027-02-20, 2028-02-20 (leap day), 2026-03-01 and 2026-10-20 (both clock changes).

No mismatch: nothing is planned in the time away, no missed workout from before is lost, no done workout loses its slot, a moved day keeps its history, a rotation carries on at the workout it was left at, and away, back and away again on one day gives the same program. Dates are worked out from the calendar date alone, so a clock change cannot shift them, and `pause` changes nothing but `away`.

**History, records, coach answers, next targets:** workouts and answers are byte for byte unchanged by swaps (section 4), so everything worked out from them is too. Progress lists both programs under "Show", and each workout stays under the program it was logged with. Targets follow the exercise, not the program, so only time changes them (the break rule above). The coach's "Not now" answers are kept per exercise and are shared by all programs.

## 6. Backups

`x5-restore.cjs`, and the builder's tests.
- A new file (program in use and two saved) onto a fresh phone, box ticked: in use `pa`, saved `pb, pc`. Box unticked: none in use, saved `pa, pb, pc`. The same file again: nothing changes.
- The file's saved program is the one in use here, edited here: here wins, the edit stays.
- A file listing one program twice and its own program again: each comes in once.
- An old file into the new app, and a new file into the old app: both read (builder's tests, and mine). The old app takes the program and the workouts and passes `programs` over.
- **A new file through the old app and out again loses the saved programs:** the old app's own backup has no `programs`. Expected, and worth knowing.
- Name clashes, the silent replace, a file made earlier, a program with no id: C2, S4, C3, C4.

## 7. Rulings on the builder's decisions

| Decision | Ruling |
| --- | --- |
| `workout-optimizer:program` goes on holding the one in use, same shape; the rest in a new key `workout-optimizer:programs` as `{ version: 1, programs: [...] }` | Agree. Matches the brief and rule 3. Checked byte for byte. |
| The list also keeps an older copy of the program in use, hidden while it is in use | Agree. It is why no moment and no old-app replacement loses a program. Cost: C7. |
| The list is written before the program | Agree. Proven at every write. Add the same proof for a restore (S5). |
| Time away is an optional `away` field on the program | Agree. The old app accepts it. The cost on a rollback is measured in section 4. |
| Fixed weekdays are away from tomorrow, a rotation from today if today's workout is to do | Disagree mildly: S2. For the owner. |
| A program never used starts on the day it is first used | Agree. |
| The unit follows only when the two programs differ in it | Agree. |
| Only an unfinished program workout blocks a swap; an empty workout does not | Agree. Matches the brief. |
| A restore adds the file's programs by id and here wins; with the box ticked the program in use is put aside, not replaced | Agree, with S3 (wording) and S4 (the one case where here does not win). |
| With the box unticked the file's program is kept as a saved one | Agree, once the screen says so (S3). |
| A deleted workout renumbers the skips of saved own-schedule programs too | Agree. Tested and caught by a mutant. |
| A skip on Home goes through the lock (`changeProgram`) | Agree. |
| `writeTogether` no longer removes before putting back | Agree, and lift it (section 1). |
| Backup stays version 2 with `programs` optional | Agree. Required by rule 3. |
| A copy gets a new id and keeps its day ids | Agree. One cosmetic side effect outside step C: C8. |

## 8. Decisions worth the owner's attention

1. **Should the fix for the "browser refuses every write" hazard ship in the first update?** I recommend yes. It is 12 lines, proven by two tests, changes no saved data, and closes the only way I found for the app to delete workouts by itself. The chance of meeting the hazard on an iPhone is very small either way.
2. **Swapping on the morning of a training day.** Today a fixed-weekday program comes back with that day's workout as "missed", to do or skip before anything else; a rotation comes back with that workout as today's. Do you want one rule for both, with the time away starting the day you swap if you have not trained yet? I recommend yes.
3. **A rollback after this update.** If the app ever has to go back to the old version, a fixed-weekday program that was swapped away and back shows the days it was away as missed until you tap "Skip all missed". A rotation is also out of step by a few days until it is started again. Nothing is lost in either case. This is the price of keeping the old app able to read everything, and I think it is acceptable.
4. **Restoring "with its program" when you have that program saved here.** The file's copy replaces your saved copy without saying so. Should the screen warn, or should your copy win?
5. **Backups made by the old app do not carry saved programs.** A file that goes new app, old app, new app comes back with only the program in use. After the update, make a fresh backup once you have more than one program.

## 9. What I did not check

- A real iPhone, Safari, or the installed home-screen app. Browser checks were headless Chrome on the Mac. The Safari statements in section 1 are from WebKit's source.
- The service worker and the offline file list (`service-worker.js`, `offline-guides.json`). My server refused the service worker on purpose so the two app versions could not be mixed.
- The screens' design, accessibility and phone layout: reviewer 1's focus.
- The builder's browser scripts (`c-*.cjs`): copied, read for method, not rerun.
- A browser without the Locks API beyond the builder's and the older tests, which run without it.
- A change of time zone while a program is put aside, and a phone clock set backwards, beyond reading the code: a return before the stored date records no time away.
- Programs on your own schedule in the browser: they have no dates and `pause` leaves them alone. Checked in Node only (storage failures, renumbering after a delete).
- The restore screen in the browser. The wording in S3 was worked out from `home-data.js` and the real return values, not seen on screen.
- Very large data (years of workouts) for speed.
- The mutation tool for storage does not exist in the project: my 47 mutants were run by hand from the scratchpad and are not part of `tools/mutate.cjs`.

## 10. Fix check (2026-12-17, after `PROGRAMS_VIEW_FIXES.md`)

Only the changed places were read and tested. **Verdict: every Should of both reviews is closed, nothing was broken, ready to commit.**

### Review 2
| Finding | State | Evidence |
| --- | --- | --- |
| S1 `writeTogether` | Closed | Unchanged code at `workout-storage.js:245`; the two tests are in `tools/test-backup.cjs` (37 pass). |
| S2 swap day | Closed | `program.js:569`. Swap away with today's workout undone, back 12 days later: pending is today's only, for fixed weekdays and for a rotation. 3,000 random histories against my model, updated to the new rule: no mismatch, including 8,397 away-and-back on one day. |
| S3 restore words | Closed | Real file through the page's own file field, both sizes. Question: "It has 1 other saved program (new)", "Your program now, “Full body, 3 days”, is kept under Programs", "If this is off, the file's program is added under Programs". Result names the program, "1 saved program" or "2 saved programs", and the version kept. "would be replaced" is gone. No sideways scroll. |
| S4 edited here | Closed | `workout-storage.js:764-787, 831-837`. 41 of 41 checks: saved here and edited, or in use and edited: the file's version comes into use and the one here is kept as "… (saved here)" under a new id, with its edit, usable (starts the day it is used, nothing missed). A skip alone makes no copy. Box off: the version here is byte for byte unchanged. The same file again adds nothing. A second edit restored again gives "… (saved here) 2". A write failing at each point, or the page closed between writes: both versions always readable; the list is still written before the program. |
| S5 tests | Closed | My 47 broken versions: 41 caught (was 30). `tools/mutate.cjs program`: 189 of 189. |
| C1, C3, C9 | Closed, nothing broken | `program-setup.js:626` has the message. A file's program kept as saved is away from the backup day (nothing after it missed); a future, missing or nonsense file date falls back to today. A file naming a program twice counts it once. |

80 malformed file programs (no days, wrong types, no id, no name), here in use, saved or absent, box on and off: no throw, reading changes nothing, the whole version here always survives.

Update and downgrade in Chrome against `c262570`: 17 of 18. The one failure is my own check, which expected one `away` stretch where the run now makes two; the old app showed 8 missed, "Skip all 8 missed" left 0, and `away` was kept. The new app shows nothing missed after the swap back.

### Review 1's seven Shoulds, at 375 x 812 and 320 x 568 (24 of 24 checks at each size)
Swap refuses an empty day and names it, also with no program in use. Save keeps the scroll, the open exercise and the focus. Opened controls are in view above the tab bar. With the "Not saved" bar showing, no focused control sits under it, and a screen reader is told once. The last day offers "Back to the week". Back after Save for later and after Start never shows a setup step. Week lines are 14 px, nothing is cut, long names wrap, no text under 12 px, no sideways scroll.

The builder's own four browser checks, both sizes: 46, 28, 22 and 11 ok, 0 failed.

### The six storage faults the tests still miss: harmless, confirmed
1. The hidden copy of the program in use stays as it was (still away). It is only read if the old app replaces the program.
2. An edited saved program moves to the top of the list. Order only.
3. The list is rewritten when a deleted workout changed nothing in it. Same content.
4. Editing the program in use also writes a hidden copy of it. Never shown.
5. A change to `programs` alone is not passed to another open tab. Checked in Chrome that the real code does pass it (a program deleted in a second document leaves the first one's list). Every save is checked again under the lock, so a stale list cannot write over anything.
6. My own "also put the failed key back" variant, which changes nothing that can be seen.

### Left as Coulds (none blocks the commit)
- Three small test gaps in the new restore code: the "(saved here)" name is not tested against a clash (it works by hand), nor a file dated in the future (falls back to today), nor the new id against a taken one.
- Save on the last exercise of a long day at 375 x 812: the page gets shorter when the bar goes, so the scroll moves 64 px. The open exercise stays fully in view (106 to 482, tab bar at 742). Mid-page nothing moves.

### Still needed at merge
`tools/verify-project.cjs` here still stops at step A's `progress-body.css`, as the builder lists. Keep one copy of `writeTogether` and its two tests when step A and step C meet.
