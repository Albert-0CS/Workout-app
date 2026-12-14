# Showcase fixes (track D1): review 2

Reviewer 2 of 2, 2026-12-09 to 12-13. Focus: the Content Security Policy, update safety, the offline worker, "+" after an update, the manifest and icons, the GitHub Action and the test gate. I changed no app file. The work is uncommitted on `showcase-fixes` (base `c262570`); it had not changed between my first and last check.

## Verdict

**No Must. Safe to merge and publish as far as this focus goes.** Nothing in this track reads or writes saved data, the policy breaks nothing on any of the 215 pages that carry it, and "+" behaves across both updates I simulated. Three Should items are about the gate being weaker than it looks; none is a fault in the app.

## What I ran

All in headless Edge against a scratch copy of `tools/serve.cjs` on port 8316 that can swap its root between an extract of `main` (`c262570`), the worktree, and the worktree dressed as a later release. Every page had a `securitypolicyviolation` listener that reports to the console, and the driver fails on any console error.

| Check | Result |
| --- | --- |
| All 213 profile pages opened at 375 x 812 | 0 violations, 0 errors, every picture loaded, every hotspot has its shape, the paint covers keep their mask, one view shown, tab bar and "+" drawn, no sideways scroll |
| Five profiles in depth (mouse, then touch) | Hotspot hover and tap show and pin the tip at its place; turntable drag, tap, swipe and arrow keys turn it; sample and real history draw; unit and metric pickers, Week / Month / Year, a bar's tip and its drill-down, By day all work. Same results as `main` except the two intended changes (16 px pickers, the draw-in) |
| Program setup under the policy | The project's `s-setup`, `s-coach` (with the coach log download), `s-builder-sets`, `s-plate`, `d1-showcase` and `s-start` (200 checks), run from copies: all exit 0 |
| Offline page | As itself at 375 and 320, and as the fallback at a profile never saved with the server off: tab bar with Library marked, font loaded, "+" works offline, 0 violations |
| First visit landing on a policed page | The offline worker installs and takes control from `program.html`, `offline.html` and a profile |
| `main`'s saved set meeting a new profile page | During the update window a profile comes from the network (new, with the policy) while `main`'s worker still serves the old scripts: draws correctly, 0 violations |
| Update `main` to this branch, Library left open | Below |
| Update this branch to a later release, five pages left open | Below |
| `node tools/verify-project.cjs` | PASS in the worktree, and PASS on a copy holding only what git would commit, with file lookups made case-exact |

Scripts, logs and 14 screenshots: `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-d1b\`

## 1. The Content Security Policy

**It is sound, and nothing on a policed page needs more than it allows.**

- No `<style>` element, no inline script, no inline handler on any of the 220 pages. The only inline `<script>` is the `application/json` data block on 212 profiles, which a browser never runs and the policy does not block.
- No `eval`, `new Function`, string timers, `document.write`, `insertRule` or `data:` font anywhere in the scripts these pages load. The `data:` URLs in the stylesheets are all `image/svg+xml` (icons used as masks), which `img-src 'self' data:` allows.
- Styles set from script all go through `element.style` (`anatomy-turntable.js:147` to `149`, `174` to `177`, `222`; `anatomy.js:50`; `chart.js:96`, `144`, `146`, `325`, `326`), which the policy does not touch. The three style attributes `chart.js` used to write are gone and their look is in `chart.css:42` to `45`. No `innerHTML` template in `history.js`, `start-flow.js` or `app-navigation.js` carries a style attribute.
- `history.js:25`, `56`, `87`, `92` load four scripts with `import()` and `chart.js:364` adds a stylesheet link: both are same-origin and allowed.

**Ruling on the profiles' extra `style-src-attr 'unsafe-inline'`: keep it, on profiles only.** The 213 profiles carry 1,155 style attributes, and every one sets only custom properties: a hotspot's shape, the figure's proportions, the action point, and for 16 covers on 11 pages a shape with a same-origin picture. Moving them out means either 1,155 generated CSS rules or setting the geometry from script, which would leave the figure shapeless when a script fails. With `script-src 'self'` and `img-src 'self'` a style attribute cannot run code or send anything off the site, so the exception costs almost nothing. It still blocks `<style>` elements.

**Safari.** `style-src-attr` works from Safari 15.4 (Chrome 75, Firefox 108; MDN's data). An older Safari ignores the directive it does not know and falls back to `style-src 'self'`, so the hotspots would lose their shapes there. That is acceptable: `<dialog>`, which the start sheet and every pop-up need, also starts at Safari 15.4, so the app's floor does not move. No fallback needed.

**Limits of a policy in a `<meta>` tag, for the record.** `frame-ancestors`, `sandbox` and reporting are ignored there, so the policy cannot stop another site framing the app, and GitHub Pages cannot send headers. The risk is low: browsers give a framed third-party page separate storage, so a framed copy would not see the owner's data. The policy also does not cover the worker's own requests, and it applies only from where it sits in the page; on all 215 pages it is the second line of `<head>`, before anything loads.

**Breadth.** `connect-src https://world.openfoodfacts.org`, `worker-src blob:` and `media-src blob:` are not used by profiles, Program or the offline page. One line for every page is easier to keep right than six, so I would leave it.

## 2. "+" across an update

**`main` installed, this branch published, Library left open** (run twice: with a workout in progress, and with none).

- The new worker took over the open page and removed `main`'s set; no error on the old page.
- "+" on the old page ran the start flow with scripts from the new set. With a workout in progress it resumed it in the new logger, and the draft was the same byte for byte. With none it opened an empty workout and saved nothing.
- Saved data compared before and after (every `localStorage` key, every IndexedDB store): identical after the takeover and after "+". After opening every tab of the new app the only difference was `workout-optimizer:keep-asked`, which Home writes on `main` too when it asks the browser to keep the data.
- The old page has no guard (it is `main`'s code), and that does not matter in this release: `program.js`, `workout-storage.js` and `start-flow.js` are identical to `main` in this branch, and no track owns them.

**This branch installed, a later release published, a page left open** (Library, Program, Home, a profile, the offline page). The later release marked its three start-flow scripts so I could see where they ran.

- Library, Program, the profile and the offline page: "+" added no script and went straight to `workout.html`. None of the later release's scripts ran on the old page. No error, no data change.
- Home: kept the flow with its own copies, added no script.
- A first visit (the worker takes control of a page it did not serve) is not treated as an update: "+" ran the flow.
- A page opened after the update is not stale: "+" ran the flow with the new scripts.

So `plusRoute` (`app-navigation.js:20`, `57` to `61`, `121` to `124`) does what item 10 asked.

## 3. The GitHub Action

**It should pass on ubuntu.** Evidence:

- Every tracked text file is LF in the index and in the worktree, and none of the 233 changed or new files holds a carriage return. There is no `.gitattributes`, so a runner checks out the same bytes, and the fingerprint in `tools/stamp-offline.cjs:23` is of bytes.
- I copied the 834 files git would hold (tracked plus new, nothing ignored) to a clean folder and ran the gate there with every file lookup forced to match case exactly: PASS, 0 case misses. Every `require('./...')` in `tools/` and the app names its file in the exact case.
- No test the gate runs uses a Windows path, a child process, a temp folder or `process.platform`. `make-images.cjs` and `mutate.cjs` do, but the gate only compiles them.
- The gate passes with `TZ=UTC` (the runner's zone, tried late in the UTC day at 23:10), and in Los Angeles and Tokyo time. Default locale here is `en-US`, as on the runner.
- `lts/*` is Node 26 this month, the same major as this computer (v26.13.1).
- Wall-clock assertions (`test-offline.cjs:165` under 200 ms, `test-food-search.cjs:798`, `test-nutrition-history.cjs:500`, `test-food-units.cjs:371`, `test-barcode.cjs:286`): the gate takes about 11 s here. With the processor deliberately overloaded it still passed when slowed about 8 times (89 s), and failed only when slowed about 35 times (413 s; the 300 ms speed test took 688 ms). A runner is a few times slower than this computer at most, so I expect no false failures (C8).

## 4. Manifest and icons

Valid. Decoded from the files:

| File | Size | Background | Glyph reaches |
| --- | --- | --- | --- |
| `assets/app-icon-192.png`, `-512.png` (`any`) | 192, 512 | opaque `#121314` to the corners | 31.6 % of the width from the centre |
| `assets/app-icon-maskable-192.png`, `-512.png` (`maskable`) | 192, 512 | opaque `#121314` to the corners | 26.9 % |

A maskable icon must keep its content within 40 %; both do, with room. No icon is both purposes. `id`, `start_url` and `scope` are unchanged, so the installed app stays the same app and keeps its data. The iPhone takes its icon from `apple-touch-icon` (`app-navigation.js:51`, still `app-icon-192.png`), so nothing changes on the Home Screen there. `theme_color`, `background_color` and the pages' `theme-color` are all `--bg`.

The maskable files are not in the worker's saved set (`service-worker.js:73`, D3's file). No change needed: only an Android install reads them, and that happens online.

## 5. The gate and `test-app-shell.cjs`

`verify-project.cjs` passes and now runs `test-offline.cjs`. `test-app-shell.cjs` checks real things: the manifest against the files' own pixel sizes, the policy text on each page, its place before the first script, and the absence of inline code.

**At merge it will pass with the other tracks' pages as they stand.** I read `index.html`, `workout.html`, `nutrition.html`, `history.html`, `library.html` and `about.html` in their worktrees: each carries the brief's exact line in the exact form the test's pattern expects, `theme-color` `#121314`, and no style attribute, `<style>` or inline script.

## 6. Risk to saved data

**None found.** This track changes no storage code, no key, no IndexedDB or backup version. `app-navigation.js` adds a flag and a navigation; `chart.js` adds classes; the rest is markup, CSS, the manifest's wording and icons, and tests. The only change in `service-worker.js` is the stamp. Both update runs above compared all saved data and found it unchanged.

## Findings

### Must

None.

### Should

**S1. The Action does not stop a bad build reaching the phone.** `.github/workflows/verify.yml:6` to `8`, `README.md:27`. Pages publishes `main` on its own about a minute after a push, whether or not this workflow passes. Scenario: a push with a broken script and a fresh stamp; Pages serves it, the phone downloads the new set on its next open, and the red mark appears at about the same time. The comment in the file ("a red mark here means do not trust this build") is accurate; review item 15's "would stop" is not met. Fix, if the owner wants a real gate: set Pages' source to "GitHub Actions" in the repository settings and add a deploy job that needs `verify` (`actions/upload-pages-artifact` then `actions/deploy-pages`, with `pages: write` and `id-token: write`). That changes how publishing works, so it is the owner's call and should be its own change, tested once. Until then the rule stays: run the gate before pushing.

**S2. Nothing pins line endings, and the fingerprint is of bytes.** No `.gitattributes`; the only protection is `core.autocrlf=false` in this one clone's config. Scenario: the repository is cloned again on Windows (a new computer, a fresh GitHub Desktop clone), where git's default converts to CRLF. The gate there says the stamp is out of date, `stamp-offline.cjs` stamps the CRLF bytes, git commits the files as LF, and the Action computes a different fingerprint and fails on a build that is fine. Fix: add `.gitattributes` with one line, `* -text`, in the commit that adds the workflow.

**S3. After the merge the test does not require the policy on the main pages.** `tools/test-app-shell.cjs:66` to `81`. Only `program.html`, `offline.html` and the profiles must carry it. The last test (`:76`) skips any page with no policy and accepts the looser profile line on any page. Scenario: a merge conflict in `index.html`'s `<head>` drops the line, or a later page is started from a profile's head; the gate stays green. Fix at merge, in place of the two page tests:

```js
const shellPages = [...read('service-worker.js').matchAll(/'([\w-]+\.html)'/g)].map(m => m[1]);
for (const file of shellPages) { pageChecks(file, policy); assert.ok(!/\sstyle="/.test(read(file)), `${file}: no style attribute`); }
for (const file of fs.readdirSync(root).filter(name => name.endsWith('.html') && !shellPages.includes(name) && !profiles.includes(name))) assert.equal(cspOf(read(file)), null, `${file}: not a known page`);
```

(With `about.html` in D3's list this covers all eight app pages. Check the last line against any stray root page first.)

**S4. Five new files must be in the commit or the Action fails where the computer passes.** `tools/test-app-shell.cjs`, `assets/app-icon-maskable-192.png`, `assets/app-icon-maskable-512.png`, `.github/workflows/verify.yml`, `README.md` with `docs/readme/*.webp` are untracked. Scenario: the lead commits the modified files only; `verify-project.cjs:156` cannot find the test on the runner. A note for the commit, not a code change.

### Could

**C1. The scan for style attributes written by scripts is narrow.** `tools/test-app-shell.cjs:82` to `87`. The list is typed by hand and leaves out scripts the policed pages load (`program.js`, `workout-storage.js`, `equipment.js`, `weekly-sets.js`, `records.js`, the catalog), and after the merge every script of the six other pages. The pattern also misses `style: someVariable`, which is the form `chart.js` used before (`style: solid`). A blocked style attribute throws nothing; the element just loses its look. Fix: build the list from the `src` of every script on a policed page plus the `import('./x.js')` calls, and match `/[{,]\s*style\s*:/` while letting `Intl`'s `style: 'unit'` and the like through. The browser checks (`d1-showcase`, `n-csp`) already catch this on the pages they open.

**C2. A more certain test for "stale".** `app-navigation.js:57` to `61` relies on hearing `controllerchange`. A page that misses the event (restored from the back/forward cache after the takeover, if Safari keeps it; Chrome discards such pages) would fetch the newer scripts. Comparing at the tap needs no event:

```js
const servedBy = navigator.serviceWorker?.controller ?? null;   // where line 59 is
// in the click handler:
const stale = Boolean(servedBy) && navigator.serviceWorker.controller !== servedBy;
```

Untested on an iPhone either way; the harm today is nil because the three scripts have not changed.

**C3. The comment at `app-navigation.js:18` to `19` names the logger as having the three scripts.** `workout.html` loads `program.js` and `workout-storage.js` but not `start-flow.js`, so a stale logger takes the logger route. The outcome is the same (with a workout open "+" is Add exercise before any of this runs). Correct the comment.

**C4. Action housekeeping.** `verify.yml:7` runs twice for a pull request from a branch of the same repository; `push: branches: [main]` plus `pull_request` avoids it. `:21` `lts/*` will move to Node 28 in late 2027 without a commit; `node-version: 26` keeps the runner on the version the gate is run with here. `:18` and `:19` use `@v4` of both actions, which were built for Node 20; newer majors exist. Confirm on the first run.

**C5. `test-app-shell.cjs:27`** reads `--bg` with a pattern for a six-digit hex and indexes the match. If `--bg` is ever written another way the test dies with "cannot read properties of null". Assert the match first with a plain message.

**C6. After an update, "+" on the first page skips the offer of today's program workout.** The stale route opens the logger, which resumes a workout in progress or opens an empty one; it does not show the start sheet. It happens at most once per device per release, on the page that was open when the new version arrived, and never on Home. Accepted as item 10's own fix.

**C7. One test in the gate depends on the time zone.** `tools/test-backup.cjs:636` fails in zones 12 hours or more ahead of UTC (seen with `Pacific/Kiritimati`; Tokyo passes). Not this track's test and not the runner's zone or the owner's. Worth fixing when that file is next open.

**C8. Five tests in the gate measure real time.** `test-offline.cjs:165` (200 ms, new to the gate in this track), `test-nutrition-history.cjs:500` (300 ms), `test-food-search.cjs:798`, `test-food-units.cjs:371`, `test-barcode.cjs:286`. They have a wide margin (section 3), so no change now. If the Action ever fails on one of these lines and passes on a re-run, raise that limit; `test-nutrition-history.cjs:500` gave way first under load.

## Decisions I made

1. Profiles keep `style-src-attr 'unsafe-inline'`; no other page may have it (S3 enforces that).
2. No fallback policy for Safari before 15.4.
3. No frame-busting script; the `<meta>` limit is accepted.
4. One policy line for all pages, although some pages use less of it.
5. The stale "+" opening the logger, without the start sheet, is accepted (C6).
6. The maskable icons stay out of the worker's saved set.
7. Pin Node to 26 in the workflow rather than `lts/*` (C4).

## Decisions worth the owner's attention

1. **Should the check be able to block publishing?** Today it reports; it cannot stop Pages (S1). Making it a real gate means changing the Pages source in the repository settings and publishing through the workflow. I recommend it, as a separate small change after this release, tested with one harmless push.
2. **The policy cannot stop another site framing the app**, because GitHub Pages cannot send the header that does. The data stays safe (a framed copy gets separate, empty storage). Only a host that sends headers would close this; not worth moving for.
3. **Safari 15.4 is the oldest iPhone software the exercise pages fully work on.** It already was for every pop-up in the app, so nothing changes in practice; it is now also true of the figures' hotspots.
