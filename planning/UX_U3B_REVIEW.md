# UX U3b Bars, type and press feedback: review (2026-12-19)

Reviewer pass on worktree `ux-bars` (base a173889). Nothing but this file was edited. Line numbers are the worktree's
files as they stand. Judged at 320, 375, 430 and 1280 (768 too for the ancestors scan), in headless Chrome with the
three media settings emulated. Nothing here was seen on an iPhone.

**Verdict: no Must. The glass is sound.** It is really blurred, legible over anything, solid under reduced transparency
and more contrast, breaks no fixed, sticky or modal element, and page-to-page movement is no worse without the header's
name. Four Shoulds: forced colours, the capital labels, hover that sticks after a tap, and Home's two cards.

## Must

None.

## Should

- **S1. Forced colours: the four bars are see-through with no blur, and page text reads through them.**
  `styles.css:368-370` turns the blur off but leaves `--glass` at 72 %. The browser forces the colour to Canvas and keeps
  the 72 %, so each bar is `rgba(0, 0, 0, .72)` (measured at 320, 430 and 1280) and the list behind shows sharp through
  it: "Push A 23 min" sits on a "Side Delts" chip, tab labels on "Lateral Raise".
  Fix: in that block add `:root { --glass: Canvas; }`, and add the two `::view-transition-group(...)` names to its
  selector list as the two blocks above it have.

- **S2. Capital labels are too tight at .01em; give capitals their own token.** `workout.css:101` (`.group-label`,
  was .08em), `:155` (`.set-table thead th`), `:162` (`#set-unit`), `:246` (`.sheet-body h3`), `:253`
  (`.sheet-sets thead th`), all were .06em. Compared at 3x, new against old: in bold 12 px capitals "DONE", "REPS" and
  "LAST" now sit letter against letter and read as small headings, not labels; the old spacing was the better one. The
  size table in the brief is right for mixed-case text. Capitals are a different case: they have no ascenders or
  descenders to separate them and always want more room.
  Fix: add `--track-caps: .06em;` beside the other four (`styles.css:65-68`) and use it on those five rules. That is
  still one token and no one-off values, and it also settles two side effects of the size rule: the "Last" head is
  13 px and `#set-unit` computes to 16 px, so neither belongs to "11 and 12 px". Owner's call; see Decisions.

- **S3. Hover styles stick after a tap.** Measured with real touch events at 375 (`hover: none`, `pointer: coarse`): half
  a second after the finger lifts, the control still wears its hover look, and keeps it until the next tap elsewhere.
  iPhone Safari does the same. Worst where the control stays on screen: steppers, the rest timer's −15 and +15, the
  date arrows, water's quick add, a calendar day, the set tick, "+" after its sheet closes. A `.button` goes from tonal
  green to grey with a teal border and stays that way beside its untouched twin. `planning/DESIGN_SYSTEM.md:33` already
  says such styles belong inside `@media (hover: hover)`; only program setup, Settings rows and the gear do it.
  Fix: wrap these in `@media (hover: hover) { ... }`:
  `styles.css:173` (split `.app-tab:hover` from `[aria-current]`), `:191`, `:280`, `:316`, `:381`, `:402`, `:404`, `:480`,
  `:721`, `:724`; `workout.css:71`, `:74`, `:106`, `:122`, `:185`, `:535`; `nutrition.css:26`, `:34`, `:82`;
  `home.css:84-85`, `:184`. Press feedback is not affected: every one of them has its own `:active`.

- **S4. Home's Nutrition and Last workout cards have no pressed state.** The whole card is one link
  (`home.css:77-78`, a stretched `::after`) with hover only (`:84-85`). The touch audit found no change on press, with or
  without motion. They are the two largest tap targets on Home.
  Fix, in the press block at `styles.css:824-828`: `.home-preview:has(.home-preview-link:active) { scale: .98; }`, add
  `.home-preview` to the transition list, and add the same selector to the reduced-motion rule at `:846-847`.

## Could

- **C1. Desktop: the running-workout bar's frame gets no blur or radius while pages fade.** `styles.css:352-353` are
  inside `max-width: 700px`, but the bar is glass at every width. Seen at 1280 with the fade slowed: moving from
  Library to Nutrition, the bar shows a square dark box behind its round corners over Add food. 120 ms in real time.
  Fix: move the two `::view-transition-group(workout-bar)` declarations out of the media query.
- **C2. `.row` now presses twice on Progress.** `styles.css:826` adds `scale: .98` to every `.row`; `history-page.css:219`
  already gives `.history-page .row:active` `transform: scale(.97)`, and its transition at `:220` wins and does not list
  `scale`, so the new part jumps while the old part glides. By reading; no row was on my seeded page. Fix: write
  `.row:not(.history-page .row)` at `styles.css:826`, `:828` and `:846`.
- **C3. "This workout" loses its display spacing on desktop.** `workout.css:25` sets `--track-title` on a heading that
  is 24 px from 800 px wide (`clamp(1.125rem, 3vw, 1.5rem)`); it was −.02em. By reading. Fix:
  `@media (min-width: 800px) { .logger-panel h2, .picker-heading h2 { letter-spacing: var(--track-display); } }`.
- **C4. The footer in the page's flow keeps the glass edge.** With an exercise open on a phone (`workout.css:412`) the
  footer is static with no background, but its top line is still `--glass-edge` (`:321`), now edge to edge and brighter
  than the `--border` line it replaced. Add `border-top-color: var(--border);` to the `:412` rule. By reading.
- **C5. More contrast: the top edge is drawn twice.** The border and the inset `--glass-edge` line are both `--muted`
  (`styles.css:361-366`), so the top of the tab bar and the running-workout bar is 2 px, the sides 1 px. Drop the inset
  shadow in that block.
- **C6. Reduced transparency changes the footer's colour.** It becomes `--surface-raised`; before U3b it was `--bg`.
  The owner's Mac has that setting on, so this is the look they see in Chrome. `--bg` for the footer alone would keep
  the old look. Taste, not a fault.
- **C7. A stale comment.** `styles.css:216-217` still says the header's view-transition-name makes it a stacking
  context; on a phone it no longer has one (`:240`). The z-index rule under it is still what does the work.

## Decisions worth the owner's attention

1. **Capitals: open or tight (S2).** The builder followed the brief's table to the letter. I recommend open (.06em) as
   its own token. If the owner prefers the tight look, nothing needs to change.
2. **On an iPhone, Reduce Transparency will not make the bars solid.** Safari has never supported
   `prefers-reduced-transparency` (caniuse: no version of Safari or iOS Safari). The rule works in Chrome and on this
   Mac, which is why the bars look solid here. On the phone only Increase Contrast (`prefers-contrast: more`) gives
   solid bars. Nothing to fix in CSS, and the glass passes 4.5:1 either way, but the phone test of that switch will
   show glass. The builder's notes list Safari's handling as untested; this is the answer.
3. **Tabs you are not on are now white, not grey.** The brief requires it: grey on this glass is about 3.1:1 over
   white. The bar is louder for it, and only the teal chip marks the current tab. The alternative is a denser glass:
   at about 84 % grey labels reach 4.5:1 over white, at the cost of seeing less through it.
4. **Three blurs at once on the logger** (tab bar, footer, rest timer, with no exercise open). Within the builder's rule
   and never in a list, but unmeasured: headless Chrome has no real GPU cost. Scroll the logger on the phone with the
   rest timer running. If it stutters, the footer is the one to make solid: it sits against the tab bar.
5. **The blur on the bars' frames while pages fade** is confirmed in Chrome only. If Safari ignores it, the bars are
   72 % tint without blur for 120 ms. Worth one look on the phone, not worth code.

## For the merge (files U3b does not own)

- `history-page.css:219` and Library's own press rule stack on `styles.css:813`: measured, a `.button` on Progress and on
  Library is pressed by `scale: .97` and `transform: scale(.97)` together (.94). It predates U3b. Drop the page copies.
- Library's cards (`a.exercise-result-link`, `library.css`) answer a touch with a hover underline only.
- The `h2` rule (`styles.css:659`) now gives −.01em to small headings that set a size but no spacing:
  `library.css:122` (14 px), `program.css:131` and `progress-body.css:85` (16 px). They want `--track-text`.
- The builder's own list in `UX_U3B_NOTES.md` stands.

## What was checked, and how

- **Legible glass.** My copy of the builder's measurement at 430 x 932 and 1280 x 800 (the builder ran 375 and 320):
  all pass. Lowest contrast over real content 7.28 (Resume's own chip); text straight on the glass 9.57 to 15.76; over
  pure white 6.34; stripes behind each bar come out 1 to 2 levels apart with the blur, 60 to 71 without. Text on the
  glass is `--text` everywhere; the teal and green words sit on solid chips.
- **The blur's real strength.** A 2 px white line on black behind each bar: with a GPU it becomes a 3-level smear, as a
  20 px blur should. **Headless Chrome with `--disable-gpu` at 2x leaves a faint sharp ghost** (4 to 10 % of the line),
  so text seems readable through the bars in 2x screenshots from `cdp.cjs`. It is the software renderer, not the CSS:
  gone with the GPU on, absent at 1x.
- **Media settings**, each alone, at 320, 430 and 1280: reduced transparency gives `rgb(31, 32, 34)` and no blur; more
  contrast `rgb(18, 19, 20)`, no blur, `--muted` borders; reduced motion leaves the glass and stills the presses;
  forced colours fails (S1).
- **Containing blocks.** Ancestors of every glass bar on Library, Nutrition, Progress Body, Program, Coach and the
  logger at 375, 768 and 1280: nothing between a bar and the page cuts off what the blur sees, and nothing fixed,
  sticky or modal is inside a bar. The bars are appended to `body` or sit in the header, which now has no name.
- **Blur cost.** At most three at once (S/D4), two on every other page, none in a list.
- **The header's name.** Fades slowed to 8 s, branch against base a173889, at 375: frames match apart from the glass.
  The brand row holds still (the two pictures of it are identical, so the cross-fade shows no dip), the tab bar and
  the running-workout bar stay put and stay blurred. No worse. At 1280 the header keeps its name; see C1.
- **Press and hover.** A real touch on every kind of control on Home, Settings, Library, Nutrition and its Add sheet,
  Progress Body and the logger (open, closed, picker), with motion and without: everything the builder lists answers
  (scale with motion, brightness without). Gaps: S4, and plain text links (`a.ex-name`, `a.history-link`), which keep
  the phone's own tap highlight. The rest timer's buttons and picker rows were not reached by my script; they are
  `.button`, which the builder's check presses.
- `node tools/verify-project.cjs`: pass.

## Not checked

- A real iPhone or any Safari: the blur's look, scroll cost, the fade frames, the settings switches.
- The builder's other browser checks (s-home, s-logger, s-nutrition and the rest) were not rerun.

## Fix check (2026-12-19, changed lines only)

**Verdict: ready.** Every fix does what it says, nothing it touches is broken, and the two points the builder pushed
back on are right. Four small notes follow; none blocks the merge. Headless Chrome only, as before.

**Where I was wrong**
- **S4 is withdrawn.** Home's cards already press: `home.css:88-91` (scale .98 and a lighter fill; the fill alone with
  reduced motion). My first audit read the link, not the card around it. Measured again with a touch: the card answers
  both ways. Adding my rule would have pressed it twice.
- **C2: keeping `.row` in the reduced-motion rule is right.** Progress's own press (`history-page.css:219`) is inside
  `prefers-reduced-motion: no-preference`, so with reduced motion `styles.css:861` is the only feedback its rows have.

**What was checked**
- **Hover rules.** No unguarded `:hover` is left in any stylesheet (the three blocks in `program.css` were guarded
  before). Each rule was wrapped where it stood, so order and weight are unchanged; the one mixed list,
  `.app-tab:hover, .app-tab[aria-current]`, is split correctly (`styles.css:176-177`). With a real pointer at 1280, 27
  controls on eight pages still change on hover, the two in `about.css` among them. With touch at 375, nothing keeps a
  hover look after the finger lifts; what remains is the focus outline on a select, a field and a sheet's first
  button, which is correct. Every control still answers a press with and without motion. Tab through Home, Nutrition,
  Library and the logger: every stop draws its ring.
- **Capitals and tokens.** The five capitals rules in `workout.css` are the only `text-transform: uppercase` in the
  app and all use `--track-caps`. A sweep of every text element on 12 pages at 375 and 1280 found no capitals off .06em
  and no heading off the table, apart from notes 1 and 2 below. The moved tokens in `history.css`, `library.css`,
  `program.css` and `progress-body.css` compute as written.
- **How this works**, on a copy of ux-words with this branch's CSS: Progress Body (photos), Progress Workout and
  Settings (backup) each show one chevron, no browser marker, a 44 px summary, 8 px between paragraphs, nothing wider
  than the screen. The Program one and the weight card's did not appear with my seed; their summaries are flex too
  (`program.css:195`, `progress-body.css:101`), so the rule fits by reading.
- **S1, C1, C4, C5.** Forced colours: bars are solid `rgb(0, 0, 0)`. Desktop fade, slowed: the running-workout bar keeps
  its round corners over Add food. The footer in the page's flow has the `--border` line again. More contrast: one
  line at the top, not two.
- `node tools/verify-project.cjs`: pass (exit 0).

**Notes, none blocking**
1. `styles.css:673` misses Library's filter headings (`library.css:68`, 14 px): they still take the h2's −.01em. Add
   `.library-filters` to that list.
2. Two sizes sit across a line of the table: `.history-highlight strong` (`history.css:186-191`) is 22.4 px on a phone
   with the display token, and a profile's "Exercise history" h2 is 24 px on desktop with the title token. A hundredth
   of an em each; leave or fix at the merge.
3. With hover guarded, Library's cards and plain text links (`a.ex-name`, `a.history-link`) have no CSS answer to a
   touch, only the phone's own tap highlight. For the cards, one line in `library.css` beside `:199`:
   `.exercise-result:has(.exercise-result-link:active) { background: var(--surface-raised); }`.
4. "How this works" is weight 600 on Body and Settings and regular on Progress Workout (`history-page.css:134` sets no
   weight). `font-weight: var(--weight-control)` in the shared rule at `styles.css:533` would make them one.

Not rerun: the builder's browser checks. Not seen: an iPhone.
