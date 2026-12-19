# UX U2 Words: builder notes (2026-12-19)

Branch `ux-words` from a173889. Every before and after: `UX_WORDS_2026-12-19.md`.

## What changed
- One supporting line per card; how it works inside went into a closed "How this works" (a native `<details>`) in the same
  card: backup card (Settings), Goal weight, Body fat, Body fat goal, Photos (Export and import), Program's Coach.
  It stays open when its card is drawn again. No new CSS: it uses the styles of `.form-details`, `.progress-more` and
  `.program-sets-details`.
- `about.html`: the backup is in Settings, not Home.
- Small display changes that came with moving text: the photos' storage line and the body fat trend rule sit under How;
  the goal card shows one date (measured pace, else planned pace). No saved data, key, field or calculation changed.

## Decisions (warnings with changed words, for the owner)
1. Backup card. Before: "Your workouts and nutrition log are saved only in this browser, and a browser can clear them.
   Download a backup now and then, and keep the file somewhere safe." After: "Your workouts and nutrition log are saved
   only in this browser, which can clear them. Keep a backup somewhere safe."
2. Storage line under it: moved into How. Kept state, before: "This device has agreed not to clear your data when it runs
   low on space. A backup is still your only other copy." After: "Your browser has agreed to keep your data when space runs
   low. A backup is still your only other copy." "This device may clear your data if it runs low on space. Keep a backup." keeps its words and
   is in sight under the card's line, which then drops "which can clear them". The "doesn't say" line is under How; the
   card's line then still says the browser can clear the data.
3. Photos and the backup. Before: "Progress photos are not in the backup file. Export them on their own from Progress,
   Body." After: "Progress photos are not in the backup file. Export them from Progress, Body."
4. Restore question. Before: "Progress photos are never in a backup file. Bring them back with Import photos in Progress,
   Body." After: "Progress photos are never in a backup file. Import them in Progress, Body."
   Before: "Restoring adds what this browser doesn't have yet. Nothing here is deleted." After: "Restoring adds what is
   missing here. Nothing here is deleted."
5. Settings' Photos row. Before: "Progress photos are not in the backup file. They are saved on their own, from Progress,
   Body." After: "Not in the backup file. Export them on their own, from Progress, Body."
6. Only copy. Before: "A photo you take here is not saved to your camera roll: until you export it, this app holds the only
   copy." After: "Photos taken here are not in your camera roll. Until you export them, this app has the only copy."
7. Photo export. "Keep the file as it is." moved into How as "Keep the ZIP file as it is, so Import can read it."
   "Photos are not in the backup file" and "keep it somewhere other than this phone" stay in sight.
8. Goal guard. Before: "With your body fat logged, a goal that would take it under the line the app sets targets for is not
   set." After: "A goal that would take your body fat under the line the app sets targets for is not set."
9. Second reading the same day. Before: "a second on the same day takes its place." After: "A second reading on the same
   day replaces the first." (measurements: "A second measurement on the same day replaces the first.")
10. Program's Coach. "Nothing is sent anywhere, unless you turn on the AI coach." stays in sight, word for word. "A
    back-off, a swap or a wider rep range it only asks about." became "It asks before bigger changes." in sight and "It asks
    before a back-off, a swap or a wider rep range." in How.
    The limit: "the coach can only change a target in three ways" became "By itself it can change a target in only three
    ways", in How.
11. About: "Download a backup from Home" became "Download a backup in Settings"; the rest of the privacy list, with the AI
    Coach key and what is sent, is untouched. No coach-ai file was touched.

12. Photo storage above 200 MB: "Photos: 212 MB on this phone." stays on the card, right above "That is a lot for a browser
    to keep ...". Both keep their words; below 200 MB the size is under How.
13. Low body fat: "You can hold or gain." became "You can maintain or gain." (the targets setup's refusal).

## Needs at merge
- The merge patch (legend, muscle list note, Nutrition statistics, Sets per muscle) is applied by the lead.
- `service-worker.js` is restamped here; restamp again after the merge.
- U3b, optional: "How this works" has a chevron in Settings only; the Progress and Program summaries have none, like the
  other disclosures there.
- Not shortened, because they come from `nutrition-data.js` (no owner in this run): the weight card's 28-day wait text and
  the goal and date sentences.

## Checks
- Check files changed in `browser-checks-ux-words`: s-backup, s-data-safety, s-fat-goal, s-history-nutrition, s-photos,
  s-progress, s-setup, s-coach (words, or read from the closed How). New: `ux-words.cjs` (375 and 320: How closed, 44 px,
  opens, stays open on a redraw, warnings in sight, no sideways scroll, About names Settings).
- The old copies `p-progress`, `p-fat-goal`, `p-photos` and `p-progress-page` read the old words: not changed, not run.
- s-photos was served with OLD_ROOT = 2dcf8ed.
- The patch was tried on a scratch copy: test-history, test-muscle-stimulus and test-progress-page passed there.
  No browser check was run with it applied.
- One verify-project run failed at test-offline.cjs:393, a timing limit ("answered in 222 ms"), while other builders' checks
  ran on this Mac; the next run passed.
- Results. On the final files: verify-project PASS; ux-words, s-data-safety, s-backup, s-photos, h-home-previews PASS.
  PASS before the last edit (backup card only: How moved below the status line): s-setup, s-fat-goal, s-coach,
  s-history-nutrition, s-a11y. PASS before that and the rewording of two lines (no target; rep range): s-progress,
  s-backup-reminder, s-builder-sets, s-history, ux-structure, s-home.
- Not tested: a phone, VoiceOver, 430 and 1280 px for the new disclosures, s-nutrition, e-ai-coach.

## Fix round (2026-12-19)
Finding -> file:line.
- M1 -> nutrition-photos.js:548-550 (size right above its warning), :507 (under How only without a warning).
- S1 and the reviewer's Decision 2 -> home-data.js:248 (the card's words), :255-269 (the "may clear" line goes in sight under the
  card and the card drops "which can clear them"), :335. "Kept" and "doesn't say" stay under How; with "doesn't say" the
  card still says the browser can clear the data. Before any workout is saved the "may clear" line is not shown, as
  before, and the card says it.
- S2 -> program-setup.js:87 and :296. S3 -> program-setup.js:297. S4 -> home-data.js:212.
- C1 -> nutrition-progress.js:554. C4 -> home-data.js:329. C5 -> home-data.js:339. C6 -> program-setup.js:295.
  C7 -> program-setup.js:502.
- C2 -> nutrition-progress.js:387. Only "A date shows once there is enough data for a weekly change." goes under How. The
  other words in that place say what to do ("Weigh in to see a date.", "Log your body fat to see a date. ...") and stay
  in sight.
- C8 -> nutrition-progress.js:84-86, nutrition-photos.js:505, history.html:122 (spoken names only).
- "hold or gain" -> "maintain or gain": nutrition-data.js:1395 and its test, tools/test-nutrition.cjs:753.
- Later list: C3, C10, C11. C9 is U3b's.

"Hold" for the goal elsewhere (none in U2's files): nutrition.js:417 and :2270 ("You can hold or gain."), nutrition.js:2182
(goalNames: "Hold"), nutrition-data.js:1454 ("Your target is that, to hold your weight.") and :1466 ("for holding"). With the
first two changed, s-nutrition.cjs:1015 and :1247 and s-progress.cjs:260 need the new words.

Check files changed in this round: cdp.cjs (the 60 s limit, copied), ux-words, s-data-safety, s-setup, s-photos,
s-nutrition (lines 1020 and 1511). Already changed by the lead: s-builder-sets, stim-figure.

Fix round results (stamp 550dee6214, merge patch applied). PASS: verify-project; ux-words, s-data-safety, s-setup, s-photos,
s-backup, s-fat-goal, s-progress, s-coach, s-builder-sets, stim-figure, s-history-nutrition, s-a11y, s-nutrition.
Two failed once and passed on a rerun with nothing changed: verify-project at test-offline.cjs:393 (answered in 289 ms; the
same timing limit as before) and s-nutrition at "About controls are 44 px" ("Done 62x44": the check compares the height
before rounding).
Not run again: s-home, h-home-previews, s-history, s-backup-reminder, ux-structure. The warning above 200 MB was checked
with the limit faked, not with 200 MB of photos. Not tested: a phone, VoiceOver.
