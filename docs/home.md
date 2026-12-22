# Home, food card, starting a workout, first run, Settings

`index.html` is the homepage (`home.css`, `home.js`), the first screen users see.
Keep it welcoming and beginner-friendly, with useful detail for experienced lifters.
Since 2026-12-09 it is today only, with no graphs (they are on Progress).
In order: the title **Today** (an h1 with the date beside it), the first-open **welcome**, the month calendar strip, **Workout** (the next-workout card, which leads and holds the one filled button), the **Nutrition today** preview, the **Last workout** preview, Exercise history, then **Your data** with the About link.
**The welcome** shows before the first paint on every visit until Got it (`workout-optimizer:welcome`, device-only), never in the installed app or the sample preview; it gives only this device's own way to install, and with data already saved it is titled Install the app.
**Last workout** is one card that opens `history.html?view=workout`: name, day, and the top lift with the change since last time ("+2.5 lb vs last time"; a new best outranks the heaviest set and is labelled New best); its words are pure in `home.js` (`node tools/test-home-previews.cjs`).
The strip's buttons, scrolling and keys are `calendar-strip.js` (`window.calendarStrip`: `render`, `show`, `keys`, `drag`), shared with the Nutrition day screen; `home.js` works out each day's label and dot, and the `.home-calendar-*` styles are in `styles.css`.
It has no scrollbar (the owner's direction, 2026-12-04, D81): a finger swipes it, a mouse drags it (a drag never picks a day, a short press does) and an up-and-down wheel moves it sideways.
Home draws again when it comes back into view on a new day.
If an older saved `index.html` meets newer scripts as an update lands, `home.js` reloads once (a sessionStorage flag, never a loop).
Home has no Exercise library box (the library is the Library tab) and no Coach box (the coach switch is in program setup and on the Program page).

**Nutrition today** ("Nutrition, Tuesday", today's own day name, while another day is picked in the strip; `home-nutrition.js`, its markup in `index.html`, its styles in `home.css` with a `home-food-` prefix; `nutrition.css` is not loaded on Home) is a compact preview since 2026-12-09: today's calories with a ring, and protein, carbs and fat, worded by `nutritionData.daySummary` and read through `nutritionStorage`, which it closes after reading.
The whole card opens `nutrition.html` (its title link covers the card); **Add food**, a quiet button above that link, opens `nutrition.html?add=1`, which opens the add sheet once and drops `?add=1` from the address.
It always shows on the real Home and is hidden in `?preview=sample`.
Before targets it shows "kcal eaten" and grams; with targets, what is left or over, over in the muted colour and striped, never red.
The structure is fixed and, with no copy of today's numbers (below), the numbers start as dashes, so nothing below moves when they land; the row under the calories holds "left / over" or the card's note, never both.
**Water and steps** are one compact row at its foot, with bars instead of circles: **+500 ml** (**+16 oz** with lb) adds today's water through `nutritionStorage.addWater` (one transaction) and fires `nutrition-data-changed`, so `home-data.js` reads the backup's food part again; `nutrition.html?water=1` and `?steps=1` open those sheets once.
If the food log cannot be read it says "Nutrition log is not available in this browser." and goes back to dashes.
A record that fails its check is left out and counted.
It reads again on a back/forward return, on becoming visible and on a new day.
Browser checks `s-home.cjs` and `h-home-previews.cjs`.

**Food numbers at once (Release 2, 2026-12-21).**
Home's food card and the Nutrition day screen paint today's numbers in their first frame from a small copy in localStorage, then read IndexedDB as before and correct in place: text changes, never position, and a bar moves only when its number changed, from the copy's value.
`food-glance.js` (`window.foodGlance`: `build`, one view of the day for both screens; `pack`, `check`, `read`, `write`, `clear`, `setHold`) holds it in **`workout-optimizer.food-shown`**.
The key has a **dot, not a colon**: `first-run.js` (here and in `ec47b60`) counts every `workout-optimizer:` key as saved data, so a colon key would hide the welcome from a new person, and the backup's size line counts only colon keys.
It is device state of about 1.3 KB (`v: 1`): the day, the weight unit, and the words, labels and fills shown for calories, protein, carbs and fat, water and steps, the diet style's name, the net-carbs and note lines, whether Set your targets shows, the last water add, and `hold` (the room the 2 kg re-check prompt took, and the window width it was measured at).
It never holds food names, meals, entries, ids, times, body weight, body fat, the profile or photos (`pack` copies its own fields only), is never in a backup (both export paths build the file field by field) and is never sent (`food-glance.js` makes no network call).
It is shown only when its day is today and its unit matches.
A copy of another day is never shown and is kept only until Home's first write of the new day, which carries over its `hold`.
A copy in another unit, or one `check` refuses (it takes exactly the packed keys, within their limits), is removed.
It is also removed before a restore (`home-data.js`, which names the key itself because Settings has no `food-glance.js`), when the food database is made from nothing (a first visit or a wipe: `nutrition-storage.js` `upgrade` from version 0), when a read fails, and first of all when the browser is full: `workoutStorage`'s `makeRoom` drops this copy, then the AI coach's record of what it sent, then half the rules coach's log, then the rest of it.
It is written only after a full read of today, and only when the words differ.
Nutrition uses it only when it opens on today.
The date row, strip, training chip, totals, water, steps and last weigh-in show at once, marked `data-early` and `aria-busy`; the meals, the strip's dots and the re-check prompt come with the read.
A tap on the day screen, the dock or ⋯ before the read is held and made after it (the last one only; `?add=1` and `?water=1` go first and drop it; leaving the page drops it, so Back never opens a sheet unasked).
Home's water buttons are not held, as they write themselves.
If Home's read never answers, after 5 s the card stops waiting (`data-early` goes) and keeps the copy's numbers, with no message; a late read still draws.
`food-glance.js` stays a plain early `defer`, after `nutrition-data.js` and before `home-nutrition.js` / `nutrition.js` (`tools/test-food-glance.cjs` fails otherwise).
If it is missing, the page reloads once a visit (sessionStorage `workout-optimizer:food-glance-reload`, its own mark because `home.js` clears its mark on every good page); on a second miss Nutrition says "The app was updated.
Reload to continue." and Home shows its dashes.
A database cleared while localStorage stays can show the old numbers for one frame, until the read clears the copy.
The phone's version `ec47b60` never names the key and reads its own data as before.
Browser check `g2-food-at-once.cjs`.

**Starting a workout** (2026-12-08) has one path, `start-flow.js` (`window.startFlow`; `decide` and `dayHref` are pure, `node tools/test-start-flow.cjs`), shared by Home's buttons and the tab bar's round **+**: a workout in progress is resumed (`workout.html`);
a program workout open now (today's, a missed one, or the next on your own schedule) gets a small sheet, "Start today's workout: Push A" (or "Start your missed workout: ...", "Start your next workout: ...") first and "Start an empty workout" second;
otherwise the logger opens straight on an empty workout named "Workout" (`workout.html?quick=1`) with Add exercise open;
the logger has no setup step, so a bare `workout.html` and a profile's `?exercise=` start straight too, and an empty workout is held in memory until its first exercise (Home shows no Resume card for it until then).
Home's card shows the program workout with **Start workout** (its first primary button, which the browser checks click) and **Start an empty workout** as a text link; with no program, a broken one or a rest day its button is **Start a new workout**.
Show **Resume workout** with the workout name, start date and logged set count when a draft exists, with the picture of the exercise it is on, which flows into the logger and back.
Picking another day slides the workout card's content sideways (`pageMotion.slide`).
Show friendly empty states until the first workout is logged.
Use the labeled `?preview=sample` mode for sample numbers.

**First run (2026-12-19).**
On a phone with nothing saved, `first-run.js` / `first-run.css` turn Home's welcome into three steps that can each be skipped: goal, program, food targets.
Anything saved, or a read that fails or is slow, counts as data and hides it.
The targets setup asks one question a screen: `target-steps.js` (pure) holds the order of the screens, `nutrition.js` draws them, and the fields, checks and maths stay in `nutrition-data.js`.
The goal picked in the first run is not asked again there (`goalGiven`), unless the answers rule it out.
Tests: `tools/test-first-run.cjs`.

**Reasons to come back (2026-12-19).**
`home-week.js` draws the line under Home's date ("3 of 4 workouts this week · 5-week streak") and the **Last week** card (Monday and Tuesday only, then it ends by itself), from saved data, saving nothing.
The week and streak maths is `weeklySets.weekCount`, `weekStreak` and `restWeeks` in `weekly-sets.js`, shared with Progress and the AI coach: change it there only.
The card opens `history.html?view=...&week=<Monday>` (`progressData.weekOffset`).
**Repeat workout** (Last workout, a finished summary) goes through `startFlow.repeat` to `workout.html?repeat=<id>`; a workout in progress is never replaced, and a repeat has no program day.
Tests: `tools/test-home-week.cjs`.

**Settings (2026-12-19).**
`settings.html` (`settings.js`, `settings.css`) has the weight unit, the on-device coach switch, the backup card (`home-data.js`) and links to where the other settings live.
It saves through the same `workout-storage.js` calls as the logger and the Program page; it has no keys of its own.

**Recent stats** left Home for Progress, Workout on 2026-12-09 (below).
`?preview=sample` still shows labelled sample workouts on Home.
