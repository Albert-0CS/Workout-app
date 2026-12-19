# UX U3b Bars, type and press feedback: builder notes (2026-12-19)

Branch `ux-bars` from a173889. CSS only: styles.css, workout.css, nutrition.css, home.css, settings.css (and the
service-worker.js stamp). No JavaScript, no page changed.

## What changed
- **Glass** (styles.css, "Glass"): the phone's tab bar, the running-workout bar, the logger's footer and the rest timer:
  `--glass` (72 % of `--bg`), blur(20px) saturate(180%), a bright top edge (`--glass-edge`). "Rest over" stays solid teal;
  Add food stays solid. Text on the glass is `--text` (tabs you are not on, the bar's time, the timer's label, the totals);
  the current tab, Resume and the buttons keep their own solid chip.
- **The header gives up its view-transition-name at 700 px and down.** The tab bar is inside the header, and a named
  element limits what a blur inside it can see. The tab bar and the running-workout bar keep their names, and the blur is
  also on their frames (`::view-transition-group`), so they stay glass while pages fade.
- **The logger's footer** runs edge to edge on phones. With an exercise open it is in the page's flow, so it has no blur.
- **Solid** under prefers-reduced-transparency, prefers-contrast: more (with a `--muted` border on the tab bar, the
  running-workout bar and the footer's top edge), forced colours, and browsers with no backdrop-filter.
- **Sheet backdrops** `#000a` / 62 % to `#000b` (73 %). The exercise picker's (82 % of the page colour) was darker already.
- **Letter spacing**: `--track-display`, `--track-title`, `--track-text`, `--track-small` replace the one-off values.
- **Press feedback** added: set tick, W toggle, a logged set's row, Done and Up next boxes and their chevron, food rows
  (`.row`), the date, the water card, Home's water and steps, Undo in a toast, the gear, "Why this target?", focus chips,
  Settings' coach choices. Settings rows were only as bright pressed as hovered; now a step brighter. Already built, so
  left alone: everything that is a `.button` (reps left, steppers, picker rows, switches, units). Reduced motion: brighter, no movement.

## Containing block
backdrop-filter makes a box the container of fixed elements inside it. On ten pages (five tabs, a profile, Settings, About,
Coach, the logger) nothing fixed, sticky or modal is inside a glass bar (ux-bars.cjs fails if that changes). Dialogs and
toasts are elsewhere in the page. **For U3a/U4: never put a dialog, toast or fixed bar inside one of the four.**

## Decisions
- 72 %, not lighter: it holds 4.5:1 over pure white, so no future content can break it.
- Capitals used as labels keep .06em (`--track-caps`), the lead's ruling after the review (first built at .01em).
- Two values stay as fits, not style: "999%+" in a 40 px ring, and the summary's set card weights. The ... button's too.
- Tab labels (11 px) take no extra spacing: at 360 px it would push "Progress" past the width where labels are dropped.

## Needs at merge
- New or restyled sheets should use `#000b`. Restamp after the merge.
- Checks changed in browser-checks-ux-bars: ux-bars.cjs (new), s-a11y.cjs (a pass appended).

## Worth knowing
- **This Mac has Reduce transparency on** (System Settings, Accessibility), so Chrome here shows solid bars. That is the
  setting working. To see glass on this Mac, turn it off; the checks set it themselves.

## Not tested
- A real iPhone: the look of the blur, how scrolling feels, Safari's own handling of the settings. Scroll cost was limited
  by design (blur on two or three bars, never on a list), not measured: headless Chrome here has no GPU.

## Checks (final CSS, stamp 8eccb2aedb)
- verify-project.cjs: pass. Browser, port 8415: ux-bars (375 and 320), ux-structure, s-a11y (with the new Settings pass),
  s-start, d1-showcase, h-home-previews: pass. s-home, s-logger, s-logger-redesign: pass, run before the last two small
  edits (a Settings row's pressed colour; one dead rule removed).
- Lowest text contrast measured over real content while scrolling whole pages: tab bar 7.57 (the current tab's own chip;
  10.78 on the glass), running-workout bar 7.28 (Resume's own chip; 11.41 on the glass), footer 10.24, rest timer 8.35.
  Over pure white: 6.34 for all four.
- **Closing the Mac's lid hangs a running check** (the browser never answers again, at 0 % CPU). It stopped ux-structure at
  12:43 and s-nutrition at 13:13, the same minutes as "Clamshell Sleep" in `pmset -g log`. Not the app: rerun the check.
- s-nutrition: all 1,298 assertions passed, but the run is marked failed for a 404 on /old/nutrition.html (my server had no
  OLD_ROOT). With OLD_ROOT = 2dcf8ed, the two parts that use it (s-units, s-photos) pass. s-a11y's Settings pass also at 320.
- n-food-edit: passes up to its last part, "older app", which expects an older app that already shows ounces; 2dcf8ed
  does not. Not rerun with a later one.
- Screenshots: scratch `uxb-shots/ux-bars-*-375.png` and `-320.png`.

## Fix round (2026-12-19)
Finding -> file:line.
- S1 -> styles.css:372-375 (`--glass: Canvas`, and the two bar frames added).
- S2 -> styles.css:69 (`--track-caps`); workout.css:102, :156, :163, :247, :254, the only capitals labels in the app's CSS.
- S3 -> every line on the review's list, now in `@media (hover: hover)`: styles.css:176-177 (split from the current tab),
  :195, :283, :319, :387, :408, :410, :486, :735, :738; workout.css:72, :75, :107, :123, :186, :536; nutrition.css:26, :34,
  :82; home.css:84, :85, :184. Also nutrition.css:198 (Delete).
- S4 -> **no CSS change: the cards already press.** home.css:88-91 gives them scale .98 and a lighter fill (the fill alone
  with reduced motion), measured with a held touch on Nutrition and a held pointer on both. Another `scale` would press them
  twice. With no workout saved the Last workout card is not a link, so it rightly does nothing. Both cards are now in ux-bars.
- C1 -> styles.css:357-358. C3 -> workout.css:26 (and the editor's 20 px heading kept at --track-title). C4 -> workout.css:413.
  C5 -> styles.css:86 and :366 (`--glass-shine`). C7 -> styles.css:220.
- C2 -> styles.css:840 and :842. Not in the reduced-motion rule, as the review proposed: Progress has no reduced-motion
  press of its own, so its rows would have lost their only feedback.
- C6 skipped, as told.
- How this works -> styles.css:531 and below: the chevron of `.form-details` and 8 px between paragraphs, by the data
  attributes the Words branch writes (data-how, data-photos-how, data-coach-how, data-week-note, data-backup-how). Checked on
  a throwaway copy of ux-words with this branch's CSS; on this branch alone ux-bars says "skip" for it.
- Spacing tokens -> history.css:193, :324; library.css:193; program.css:7; progress-body.css:87. Backdrop ->
  progress-body.css:60. Headings of 14 to 16 px on those pages lose the h2 spacing at styles.css:673.

**Hover, second round:** the 15 rules left in history.css, history-page.css, library.css, program.css and progress-body.css, and
the six in U3b's own files (text links, the disabled date arrow), are now in `@media (hover: hover)` too. None was paired with
:focus-visible or :active. ux-bars.cjs reads every stylesheet (APP_ROOT) and fails on an unguarded :hover.
**Needs at merge:** about.css has two (`.about-card a`, `.about-more summary`), not a file U3b was given. They are named in
`hoverLater` in ux-bars.cjs; guard them, then empty that list.

n-food-edit with OLD_ROOT = the c262570 copy: PASS. The earlier failure was my older copy (2dcf8ed), not the app.

Fix round checks (stamp b17d302189), all PASS: verify-project, n-food-edit, ux-bars, s-a11y, s-home, h-home-previews, s-logger,
s-logger-redesign, s-history, s-progress, s-setup, s-coach, s-start, d1-showcase, ux-structure, c-program-search, s-nutrition.
C1 and C3 to C5 were changed as the review says, without a check of their own.

Second round checks (stamp 2123e0ff88), all PASS: verify-project, ux-bars, s-history, s-setup, s-progress, d-card-taps (Library),
s-logger-redesign, s-day-extras, s-home.
