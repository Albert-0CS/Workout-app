# Home previews: review 1 (user experience, visual design, design principles)

Reviewer 1 of track H, 2026-12-09. Scope: the uncommitted work in `C:\Claude\.worktrees\home-previews` against `main` (`index.html`, `home.js`, `home.css`, `home-data.js`, `home-nutrition.js`), used in headless Edge at 375 x 812 and 320 x 568 (and once at 1280), as a new user and with data. No app file was edited.

**Verdict: two Musts before merge.** The page is calmer and the two previews are well built (fixed heights, dashes before numbers, whole-card links that work, no CSP refusal, nothing moving under reduced motion). But the Last workout card prints the word "null" for every new user, and water and steps have to come back (lead's ruling).

## What I ran

- Scratch server on port 8313, `cdp.cjs` with my own scenarios `r1.cjs`, `r2.cjs`, `r3.cjs`; output in `r1.txt`, `r2.txt`; screenshots beside them, all in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-h1\`.
- The builder's `h-home-previews.cjs` on port 8313: every line ok. It does not catch Must 1.
- Not run by me: `node tools/verify-project.cjs`, `s-home.cjs`, `s-a11y.cjs`. VoiceOver and a real iPhone cannot be checked from here.

Measured (page px from the top; the tab bar starts at 742 of 812, and 498 of 568):

| State | Welcome | Start button top | Nutrition card | Last workout | Page height |
| --- | --- | --- | --- | --- | --- |
| 375, first open | 124 to 501 (377 tall) | 772, under the tab bar | 909 | 1,214 | 2,062 |
| 375, welcome gone, no data | none | 375 | 512 (289 tall) | 817 (202 tall) | 1,665 |
| 375, with data, no program | none | 375 | 512 (289 tall) | 817 (207 or 232 tall) | 1,851 |
| 375, program day, 6 exercises | none | 375 | 1,048 | 1,353 | 2,327 |
| 320, first open | 124 to 562 (438 tall) | 854 | 991 (306 tall) | 1,313 | 2,233 |

## Must

**M1. The Last workout card prints "null".** `home.js:219-220`, `home.js:229`, `home.js:237-240`. `replaceChildren()` turns a `null` argument into the text "null" (the `el()` helper filters nulls, these calls do not).
- New user, empty state: "null" sits at the right of the heading where the › would be (`new-empty-375-full.png`). This is the first screen every new user sees.
- Sample preview (`?preview=sample`): the same (`last-375-sample.png`).
- A last workout with no top lift (only an assisted exercise, or only warm-ups): "nullnull" under the meta line (`last-375-assisted-only.png`).
- Fix: filter before each call, for example `head.replaceChildren(...[h2, go].filter(Boolean))`, the same at 229 and 234-242, or one small `put(parent, ...children)` helper used for all three.
- Check to add in `h-home-previews.cjs`: in the empty state, the sample preview and an assisted-only workout, no text node of `[data-last-workout]` reads "null", and the head's text is exactly "Last workout" (plus "›" when linked).

**M2. Water and steps come back (lead's ruling).** Removed at `index.html:110` (nothing after Add food), in `home-nutrition.js` (the whole water and steps block and the three extra reads in `refresh`), in `home.css`, and in `home-data.js` (the `nutrition-data-changed` listener that stood after line 306).
- That listener is part of the feature: without it, +16 oz followed at once by Download backup makes a file without that water.
- Two checks now assert the removal and must flip: `h-home-previews.cjs:94` and `s-home.cjs:195-196`. Bring back main's water, Undo and steps checks in `s-home.cjs`.
- Layout: see "Water and steps: the compact row" below. Logic: main's, unchanged.

## Should

**S1. The welcome is marked as seen when it is drawn, not when it is dismissed.** `home.js:148`.
- Scenario: a new user opens the app in Safari and taps Start a new workout or "+" straight away, which is what the page asks for. Back on Home the welcome is gone for good (confirmed: `hidden` after one visit to Library with no Got it). The install hint is nowhere else on Home.
- Ruling: show it on every visit to Home until Got it, and never in the installed app or the sample preview. Write the key only on Got it; `showWelcome` is true while the stored value has no `dismissed`. Update `tools/test-home-previews.cjs` and the "shown once" line of the browser check.

**S2. The welcome is too tall for a first screen.** `index.html:50-57`, `home.css:40-47`.
- At 375 x 812 it is 377 px: the page's one main action starts at 772, under the tab bar. At 320 x 568 it is 438 px and its own Got it button is under the tab bar (`new-welcome-320-fold.png`).
- Target: 270 px or less at 375, so Start a new workout shows without scrolling.
- How: three lines, not four paragraphs; show only the phone's own instruction (iPhone or iPad: the Safari line; Android: the menu line; anything else: both); drop the 44 px minimum height on a heading that is not a control (`home.css:43`).
- Suggested words: "Log workouts, food and body weight. Every target comes with its reason." / "Everything stays on this phone. No account." / "Add it to your Home Screen: it opens full screen, works with no signal, and a browser tab can lose your data if left unopened." / "In Safari, tap Share, then Add to Home Screen."
- Tone: plain, honest, no hype, and the loss is stated truthfully (P15). Keep that.

**S3. "Top lift" names a lift that is not the top one.** Rule at `home.js:23-35`, label at `home.js:237`.
- Scenario: leg day, squat 315 lb × 5 as last time, lateral raise 20 lb × 12 is a new best. The card says "Top lift Lateral Raise 20 lb × 12" (`last-375-light-best.png`).
- Ruling: keep the rule (a new best first, else the heaviest working set; it is the P2 moment), and make the label say which it is. When the lift was picked as a best, the label reads "New best" in coral in place of "Top lift" and the separate tag goes; otherwise "Top lift". The spoken sentence follows ("New best: Lateral Raise, 20 lb for 12 reps, +5 lb vs last time").
- The comparison rule is right as built: against the strongest set the last time that exercise was done, in the set's own unit, reps when the weight is the same, "First time logged" with nothing before, nothing compared for a workout set aside. A first workout is not called a best. All 15 cases I tried read correctly.

**S4. A screen reader hears the Last workout sentence twice.** `home.js:217` gives the link `aria-describedby`, and the paragraph it points to (`home.js:242`) is also the next item in reading order.
- Fix: drop `aria-describedby`. The order is then link, sentence, as on the Nutrition card (link, then the numbers). Update `h-home-previews.cjs:164`.

**S5. Two wordings for one set on the same page.** The preview says "Bodyweight × 10"; Exercise history right under it says "0 lb × 10" (`home.js:188`, used at `home.js:261` and `home.js:475`).
- Fix: use `H.setText` in the history rows and the past-day panel.

**S6. Two filled teal buttons compete on the first screen.** `index.html:110` (Add food is `button-primary`) under Start workout.
- The card is now a preview that opens the tab; the workout card is meant to lead.
- Ruling: on Home, Add food becomes the plain tonal `.button` (the look of Start a workout and Restore from file), same size and place. One filled action per screen.

## Could

- **C1. Three ways to start within one screen for a new user.** Start a new workout, the "+", and Start a workout in the Last workout empty state (`home.js:223`). Ruling: drop the third; the empty line stays. Exercise history's empty card says the same thing again one card lower: hide that section until the first workout.
- **C2. No focus ring without `:has()`.** `home.css:75` removes the link's own outline for every browser; the ring on the card (`home.css:76`) needs `:has()`. Wrap line 75 in `@supports selector(:has(a))`.
- **C3. The › is part of a row's name.** `home.css:22` (`content: '›'`): "Flat Bench Press 185 lb × 8 · Dec 8 ›". Use `content: '›' / ''`. Not new, but in a file this track owns.
- **C4. "About this app›" has lost its space.** `home-data.js:294`, `home.css:139` (inline-flex drops the leading space). Add `gap: var(--space-1)` and remove the space from the text.
- **C5. From 768 px the two previews have different heights** (289 and 207). `home.css:68`: `align-items: stretch`.
- **C6. The top-lift line wraps differently by content** (card 207 or 232 px). With S3 the tag leaves the line; put the change on its own line always, so the card has one height.
- **C7. Odd edge wordings.** A workout with no name reads "Last workout / Workout"; warm-ups only reads "0 exercises · 0 sets" (say "Warm-ups only"); Exercise history shows "Nov 4" for a 2025 date while the card above shows the year (`home.js:189`).
- **C8. The welcome for someone who already has data** (a browser tab, not installed) still says "Welcome" and explains what the app is. With saved workouts or food, title it "Install the app" and skip the first line. "this phone" is wrong on a computer: "this device" there.
- **C9. After Got it focus goes to `<main>`** (`home.js:153`). Allowed by the house rule; the h1 or the workout card's first action is a better place for VoiceOver to continue from.
- **C10. P2 on Home.** The Nutrition preview never says "Protein target reached"; the row under the calories could carry it once a day. Belongs with `daySummary`'s wording (track N).

## Water and steps: the compact row

One row at the foot of the Nutrition preview, under Add food, with a hairline above it (main's order, which you had accepted). It is built from the macro row's own parts, so the card keeps one visual language and gains no rings.

```
[ Add food ]
------------------------------------------------
● Water ›      ● Steps ›
32 / 64 oz     4,210 / 8,000       [+16 oz] [Undo]
▬▬▬───         ▬▬▬▬──
```

- **Grid:** `minmax(0, .8fr) minmax(0, 1.2fr) auto`, 8 px gaps, items centred. Row 54 px tall (the macro row's height), always in the markup, dashes until read, so the card keeps one height: about 368 px at 375 (main was 426, today's is 289).
- **Water and Steps cells:** the macro cell (`.home-food-macro`): an 8 px dot and the name at 12 px, the numbers at 15 px with the goal in `<small>`, a 6 px bar in `--water` and `--steps`. No goal rings on Home; they stay on the Nutrition day screen. The bars fill as the macro bars do (P3, P12) and each number has its goal beside it (P16).
- **Each cell is a link** with the teal ›: Water to `nutrition.html?water=1`, Steps to `nutrition.html?steps=1`. The Steps cell replaces the Enter steps button; its name is "Steps, 4,210 of 8,000. Enter steps".
- **Buttons:** +16 oz (+500 ml with kg) and Undo, 44 px tall, Undo 44 px wide, as on main: always there, faint when there is nothing to take back.
- **Above the card's link as one block:** `position: relative; z-index: 2` on the row, not on each control, so a near miss beside +16 oz does nothing instead of opening Nutrition.
- **Below 360 px:** each cell takes the macros' two-line form (the number, then "/ goal"); the row is taller but fixed.
- **Widths are my arithmetic, not a measurement.** With oz at 375 it fits (about 70 and 105 px for the cells, 112 for the buttons). With ml at 375 it is tight ("1,500 / 2,000 ml"): run the existing `fit()` on these lines, and if that goes under 12 px use the two-line form up to 389 px.
- **Messages:** a refused or failed add shows for 4 s as one line across both cells in the same row height; the spoken status line stays as on main.
- **Reading order:** Add food, Water, Steps, "+16 oz of water", Undo, status.
- **P1:** the water number gives a short bump (scale to 1.06 and back, 200 ms, inside the motion guard) when an add lands.

## Is Home focused now?

Yes without a program or on a rest day: title, strip, the workout card with the one filled action, then two cards of the same build. The first screen at 375 holds the workout and the calories. The graphs, period picker, "Stats for" and the weigh-in form are gone, and the page is about 1,850 px with data.

Two things still pull against it. On a program day the workout card is 796 px with View exercises open, so both previews start more than a screen down (an earlier decision of yours, listed below). And Your data is the tallest card on the page (425 px, four paragraphs); not in this request.

## Principles

| | Verdict |
| --- | --- |
| P2 | Partly. "New best" on the last workout is the one celebration; see S3. Nothing for a nutrition target reached (C10). |
| P3 | Applied. Bars fill over 450 ms from empty on the read; at once under reduced motion. |
| P4 | Applied, except M1. Dashes first, never a 0 before the read; card heights the same before and after; the builder's check measures no layout shift. |
| P6 | Applied on the cards (darken, and press in with motion allowed). Plain `.button` has no pressed state (Got it, Start a workout): `styles.css`, track D1. |
| P7 | Welcome: right tone, wrong size and lifetime (S1, S2). Last workout's empty state is designed, with M1 on top of it. |
| P8 | Applied. 160 ms press, inside the motion guard. |
| P11 | Nothing to pre-fill on Home; Add food opens on the clock's meal as before. |
| P12 | Applied. "1,450 of 2,300 kcal", bars partly filled. |
| P16 | Applied. Calories and macros against targets; the top lift against last time. Water and steps get theirs in the row above. |

## Accessibility, motion, fields, CSP

- **Names and headings:** one h1; h2 per card; every link and button named by its visible words; the Nutrition link renames itself with the day ("Nutrition, Wednesday").
- **Whole-card links:** a tap anywhere on either card opens the right page at both widths (16 points tried); Add food is its own target (160 x 46).
- **Focus:** the ring is drawn round the whole card (2 px teal, 2 px offset; `data-375-focus-card.png`). See C2.
- **Reading order:** title, welcome, strip, Workout, Nutrition link then calories, note, three macros, Add food, Last workout link then its sentence (S4), Exercise history, Your data.
- **Contrast:** lowest is the welcome's muted text on the tonal surface, 5.84:1.
- **Reduced motion:** no transition or animation left anywhere in `main`.
- **Fields:** Home has none now; the 16 px rule stays at `home.css:15`.
- **CSP:** no refusal on Home in any state I opened.

## Needs at merge

- `AGENTS.md` (Homepage) and `planning/DESIGN_SYSTEM.md` still describe Recent stats, Body weight and the two-row water and steps on Home.
- `about.html` and `history.html?view=workout` do not exist in this worktree; both links are correct by the brief's contract and need tracks D3 and P.

## Decisions worth the owner's attention

1. **Water and steps on Home** come back as one row without the goal circles (bars instead). Say if you want the circles back.
2. **The welcome** stays until you tap Got it (my ruling; the builder showed it once). You will only see it in Safari, never from the Home Screen icon, since the installed app has no need of it.
3. **"Tap Share"**: on recent iOS, Safari's compact bar may keep Share under the ⋯ button. Check the wording against your phone.
4. **Top lift**: a new best outranks the heaviest set, and the label then says "New best".
5. **Add food** becomes a quiet button on Home, so the workout card holds the only filled one.
6. **Exercise history stays on Home.** You did not ask to remove it. Say if it should move to Progress, Workout.
7. **The weigh-in form left Home with the weight graph.** Logging your weight is now on Progress, Body only.
8. **View exercises opens by default.** On a six-exercise day that puts Nutrition and Last workout more than a screen down. Closing it by default would bring Nutrition onto the first screen.
9. **Phone checks:** VoiceOver on the two cards (what it reads, and whether touching the card's body finds the link), and whether a card visibly presses in under your thumb.
