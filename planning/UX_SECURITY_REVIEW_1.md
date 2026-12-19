# UX release, data security pass, reviewer 1: data on the device (2026-12-19)

Commit under review: acf5127 (merged UX release). Compared with the released 8002f23, which had its own full pass today
(`SECURITY_PASS_REVIEW_1.md`, `_2.md`, `SECURITY_PASS_FIXES.md`). Scope: only what changed,
`git diff 8002f23 acf5127 -- '*.js' '*.html' '*.css' ':!planning' ':!tools'` (44 files). Read only: no app file edited,
nothing committed. Data leaving the device is reviewer 2's (`UX_SECURITY_REVIEW_2.md`).

Every test payload in this file is inside a code span on purpose.

## Verdict

**No Must. One Should of my own, one more that reviewer 2 also has, four Coulds.**

- The promise holds for everything that is kept: no `localStorage` key, no field of a saved record, the backup format
  (version 2) and the IndexedDB version (1, nine stores) are as released. `workout-storage.js` and `nutrition-storage.js`
  are not in the diff at all. One thing is new in `sessionStorage`: the key `workout-optimizer:first-run` (C1).
- Opening any page writes exactly what the released version writes (checked page by page in a browser, old against new).
- No typed, restored or address text becomes HTML on the new surfaces, and no page reported a policy violation.
- The Should: Settings runs the restore without `program.js`, which Home had. A program that a restore puts aside is
  then not paused, and comes back later with every day in between as a missed workout. Reproduced, old against new.

## Findings

### Must

None.

### Should

**S1. Restore in Settings runs without `program.js`, so a program a restore puts aside is not paused.**
On Home (8002f23) the backup card ran with `program.js` loaded (`index.html:19` there). `settings.html:14-19` loads
`workout-storage.js`, `nutrition-data.js`, `nutrition-storage.js`, `home-data.js`, `settings.js` and no `program.js`.
`workout-storage.js` reaches `window.workoutProgram` with `?.` and a fallback at `:73` and `:87`
(`restoreWorkoutVariations`), `:106` (`paused`), `:869` (`uniqueName`) and `:877` (`duplicate`, in a try), so nothing
throws and the status line reads the same. It quietly does less.

- Reproduced (`t-restore.cjs`, headless Chrome, the same file restored with "Also use its program"):

  | | Home, 8002f23 | Settings, acf5127 |
  |---|---|---|
  | `typeof window.workoutProgram` | `object` | `undefined` |
  | Program A, put aside | `away: [{ from: "2026-12-20" }]` | no `away` |
  | "Program B (saved here)" copy | `startDate` today, `skipped: []`, paused | `startDate` 2026-12-07, the original's `skipped` entry kept, not paused |

- Failure: Settings, Restore from file, "Also use its program", with another program in use. `restoreBackup`
  (`workout-storage.js:925-927`) shelves the one in use through `paused(current, now)`, which returns it unchanged. The
  same for the file's program when it is only added under Programs (`:925`). When that program is put back in use
  three weeks later, `resume` finds no open `away`. Worked out with `program.js` for a Mon/Thu program put aside on
  Dec 19 and back on Jan 11: paused on Home, 1 workout pending (that day's); not paused in Settings, **7 pending, all
  marked missed**, from Dec 21 on. Nothing is lost, but the plan is wrong and has to be skipped back by hand.
  The "(saved here)" copy carries the original's skipped days and start date instead of starting clean, and its name
  is not checked against the other programs.
- Smaller, same cause: `readProgram` and `readSavedPrograms` skip `restoreWorkoutVariations` on Settings, so a program
  from before `varyWorkouts` goes into a backup made there in its old form, and `ownVersion` (`:864-870`) compares an
  old-form program here with a new-form one in a file as "edited", making a "(saved here)" copy nobody asked for.
- Fix: `<script src="program.js" defer></script>` in `settings.html` before `home-data.js`. It reads no storage and
  needs no other file (`program.js:3`). Tried in the page only (`t-fix.cjs`): with it loaded, the shelved program gets
  `away: [{ from: "2026-12-20" }]`, as on Home. Then restamp, and add to `s-backup.cjs` that a program put aside by a
  restore on `settings.html` has `away`.

**S2. Settings' AI Coach row says "Off until you turn it on" whatever the switch says** (`settings.js:66-68`).
Reviewer 2 has this as their S1 with the full case; I saw the same from this side: with `coach-ai` on and a made-up
key in place, the row's words do not change. It belongs on this list too because it is the one line in Settings about
whether data leaves the phone. Their fix stands (say On or Off from the switch, never reading the key itself, or use
words that claim no state). Checked alongside: the key's text is never in the Settings page or Home's markup, and never
in a backup made from Settings.

### Could

**C1. One new `sessionStorage` key: `workout-optimizer:first-run`** (`first-run.js:95`, written at `:126`, removed at
`:191`). Value: `{ step, goal, program, done }`, nothing typed. It lasts for the tab, is never read by the backup, and
`hasSavedKeys` looks at `localStorage` only, so it never counts as data. It is honest in the file's own header
(`first-run.js:5`), but "no storage key changed, sessionStorage included" is not literally true. Fix: say so in the
release note; no code change.

**C2. The targets setup's reload loses what was asked, and uses up Home's one reload** (`nutrition.js:180` and
`:2306-2314`). With an older `nutrition.html` and the new script (the moment an update lands), `?targets=1` is taken off
the address at `:180` before `showTargetSetup` finds `targetSteps` missing and reloads. Reproduced with the old page
served under the new scripts: after the reload the sheet does not open, `then=program` is gone too (the first run ends
on Nutrition with nothing open), and the mark `workout-optimizer:home-markup-reload` stays set until Home clears it
(`home.js:146`), so Home's own guard would not reload in that visit. No data is touched. Fix: check `targetSteps`
before the address is rewritten, or reload to the address as it came; a mark of its own, cleared on a good load.

**C3. `hasSavedFood` starts making the database and cancels it, where `readHistoryLog` asks first**
(`first-run.js:47-51` against `nutrition-storage.js:245-249`). On an empty browser Home's own open
(`nutrition-storage.js:54`) is queued right behind the cancelled one. In Chrome this ends right every time: version 1,
nine stores, the same as the released Home. WebKit could not be run here, and a cancelled first open has been a weak
spot there. Fix: the same `indexedDB.databases()` look first, so nothing is started where it can be avoided.

**C4. `settings.html`'s policy allows `connect-src https://world.openfoodfacts.org`** (`settings.html:5`), which
Settings never calls. It is the same policy as the other seven app pages, so nothing is wrong; it could be `'self'`.

## Every write in the diff

| Where | Store, key | When | New? |
|---|---|---|---|
| `first-run.js:126` | `sessionStorage` `workout-optimizer:first-run` | each answer in the first run | **new key** (C1) |
| `first-run.js:191` | `sessionStorage`, same key, removed | Got it, or the installed app's last step | new |
| `home.js:171` (through `first-run.js:190`) | `localStorage` `workout-optimizer:welcome`, `{ v: 1, dismissedAt, dismissed: true }` | Got it; now also the installed app finishing the steps | same key, same value |
| `home.js:142` | `sessionStorage` `workout-optimizer:home-markup-reload` | old page with new scripts | same key; two more marks trigger it |
| `nutrition.js:2313` | `sessionStorage`, the same mark | old Nutrition page, targets setup | same key, **new writer** (C2) |
| `settings.js:36` | `saveUnit` -> `workout-optimizer:weight-unit` | lb / kg | same call the logger makes |
| `settings.js:76` | `setCoach` -> `workout-optimizer:coach` | on-device coach | same call the Program page makes |
| `home-data.js` on `settings.html` | `exportAll` (read), `markExported`, `restoreBackup`, `restoreNutrition`, `askToKeep` | Download, Restore | same code, moved; see S1 |
| `nutrition.js` saves | IndexedDB, unchanged calls | each now waits for the sheet after the save, not before | no |

Reads only: `first-run.js:22` (`localStorage` keys), `first-run.js:47-68` (opens the database with no version, counts,
closes), `app-navigation.js:330` (`readDraft`), `app-navigation.js:212` (`document.referrer`).

## Checked and found sound

Browser checks are in `/private/tmp/claude-501/s/186991934463/scratchpad/sec-ux-1/` (`t-keys`, `t-restore`, `t-inject`,
`t-mix`, `t-targets`, `t-double`, `t-fix`), headless Chrome, port 8430, the released version served beside it.

- **Writing by looking.** On an empty browser, opening Home, Settings, Nutrition, Progress (`#progress-photos`),
  Program, About, a profile, the Library and the AI Coach page leaves the same storage as the released pages do: the
  empty database Home has always made, and `progress-view` from Progress. With a workout in progress, the bar on nine
  pages left the draft exactly as written.
- **First run, who sees it.** Any one kind of saved data alone hides it: a weigh-in, an unfinished workout, an
  unreadable workouts key, a deleted-ids list, one photo row, one nutrition setting. Keys that are not data (unit,
  Progress view, rest sound, keep-asked) alone do not. Reads that fail are taken as data: `indexedDB.open` throwing,
  never answering (1 s) or missing gives the install card; unreadable `localStorage` gives nothing, as before. With
  `sessionStorage` throwing, the steps still work on the page. Keys not on its list (`coach`, `rest-timer`,
  `last-export` and so on) count as data, which is the safe side.
- **Targets setup.** Nothing is in the database before Save. With saved answers: an answer changed then Back is
  dropped; changed then Keep answer stays in the draft only; Escape twice asks "Leave without saving?" both times;
  Discard leaves targets and profile byte for byte as saved. `?goal=` is held to the three goals. With `then=program`
  the record is in the database before the page is left, and `program.html?new=1` writes nothing by opening.
- **Delayed close.** Every save is awaited before the sheet starts to leave (`nutrition.js`, `nutrition-progress.js:199`,
  `workout.js:1773` and `:1813`). While it leaves, the button is disabled (`once`, `nutrition.js:1040`) and the sheet
  swallows taps (`sheet-motion.js:194`): taps at 0, 0, 40, 80 and 120 ms gave one save. A scripted click on the button
  inside the already closed sheet does save again, in the released version too; no finger can reach it.
- **HTML injection.** A workout name of `"><img src=x onerror=...><script>...` shows as text in the bar on nine
  pages. The back link built from a referrer carrying that text in its query is `library.html?` plus the same query,
  percent-encoded, set as a property; from Settings, Home and the logger it is one of four fixed addresses.
  `?targets=`, `?goal=`, `?water=`, `?then=`, `?view=` and the `#` with that text: nothing opens that should not,
  nothing runs, nothing is written. A backup with the text in every name, restored through Settings' own button, then
  Home, Program, Progress and Settings opened: nothing ran. No `innerHTML` is added anywhere in the diff.
- **Policy.** `settings.html` has the standard policy (no Anthropic address); no other page's policy changed. No
  violation was reported on any page, with sheets opened and closed (the movement sets styles through the style
  object, which the policy allows; the new icons are `data:` masks, which `img-src` allows).
- **Service worker.** All nine new files are in `shellFiles`; every script and style a shell page names is listed;
  no listed file is missing; the fingerprint is current (`2450aa73ec`). An older page with the new scripts, service
  worker bypassed: Home reloads once and then matches; Nutrition, Progress, Program, the logger, About and the Library
  drew with no error and changed nothing in storage (C2 is the one rough edge).
- **AI Coach key.** Not in the diff's reach: no `coach-ai*` file changed. With a made-up key saved, it is in neither
  page's markup, and the backup from Settings has the released top-level fields and no `coach-ai` text. A file carrying
  a `coach-ai-key` field restores without writing that key.
- **Shortened warnings** (`UX_U2_NOTES.md`, Decisions 1 to 13): each still says the true thing. The backup card still
  says the browser can clear the data, or shows "may clear" in sight and drops the repeat; the "kept" line still limits
  itself to low space; "Progress photos are never in a backup file" is still in every restore question and "not in the
  backup file" in sight on the photo card and in Settings; "Nothing is sent anywhere, unless you turn on the AI coach"
  is word for word on the Program page; the 200 MB photo warning keeps its size line beside it. None of them now
  promises more than the code does. (The first run's "Everything stays on this phone" is reviewer 2's C5.)

## Not tested

- A real iPhone, Safari or any WebKit: the first run's cancelled database open beside Home's own (C3), the 7-day
  clearing, the installed app's own storage, the back link without the Navigation API.
- The installed-app path of the first run (`first-run.js:197`), read only.
- A real update through the service worker (old cache to new on a phone); the mixed case was made by serving the old
  page by hand with the worker bypassed.
- `sheet-motion.js` beyond what a save needs: a builder is changing it in another worktree. Dragging with a real finger.
- Real photos (the 200 MB warning), real food data in a restore on Settings beyond what `s-backup.cjs` already does.
- `verify-project.cjs` and the full check set were not run by me.

One slip to own: I ran `node tools/stamp-offline.cjs --help` expecting help text; the tool has no such flag and ran.
It answered "Already current" twice and wrote nothing (`git status` shows only the two review files).
