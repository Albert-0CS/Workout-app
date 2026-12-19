# Workout Optimizer interface foundations

Use the Stiff-Legged Deadlift profile and AGENTS.md as the profile contract. The product vision board is planning material, separate from the exercise experience.

## Shared foundations

`styles.css` owns the Deep Teal Console tokens, buttons, tags, skip navigation, header and typography. Feature styles live in their own stylesheets. Plus Jakarta Sans and the filled Phosphor glyphs ship as local assets with their licenses. [Font source](https://github.com/google/fonts/tree/main/ofl/plusjakartasans) · [Icon source](https://github.com/phosphor-icons/core)

Use a 4px spacing scale, 16px phone gutters and card padding, and a 44px minimum control target. On phones, use 24px page titles and numerals, 18px section headings, 14px labels and body copy, and 12px supporting metadata. Keep editable inputs at 16px. Preserve visible focus, native controls, reduced-motion behavior and useful empty states. Skip links target the focusable main content.

Use `--bg`, `--surface`, `--surface-raised` and `--surface-tonal` for the four levels of teal depth. Use teal for actions, focus and the joint action, amber for primary muscles, cyan for secondary muscles and green for workout completion. Optional selection surfaces stay teal. Keep the exercise figures unframed, equally scaled and aligned at their shared desktop baseline.

### Navigation and data color

`app-navigation.js` adds **Home**, **Nutrition**, **Progress** (`history.html`, the page titled Progress since 2026-12-08; "History" now means only one exercise's past sets), **Program** and **Library** on every product page, and a round teal **+** on the right (`.app-start`: `--primary` fill, `--on-primary` plus, named "Start a workout") that starts a workout through `start-flow.js` (since 2026-12-08; before, the tabs were Home, Log, Nutrition, Program and Library). On phones, `.app-tabs` is a floating opaque bar with an inset active tab: five tabs with 11 px labels and 22 px icons, then "+" at 52 px. Below 360 px the tabs show icons only and keep each label, hidden from sight, as the tab's name. `--app-tabs-offset` (78 px plus the safe area; the bar is 62 px) also positions the workout footer and the Nutrition add dock above the tabs. On desktop, the same destinations and "+" (44 px) sit in the header, without icons below 900 px; on a profile, which keeps its History link in the header, the brand shows only its mark from 701 to 999 px. The logger marks no tab; History marks Progress; a profile marks Library. In the logger with a workout open, "+" is named **Add exercise** and opens the Add exercise picker.

Since 2026-12-09 the tabs you are not on show line icons (one 16-unit stroke on Phosphor's 256 grid, the `--icon-*-line` tokens in `styles.css`) and the tab you are on shows the filled Phosphor icon as well as teal (P10). Each phone tab is a size container: when a tab is narrower than its longest label ("Progress", 4.32 em), the tabs show icons only, as below 360 px: at 110 % text on a 360 or 375 px phone, 115 % at 390 px, 150 % at 430 px. In forced colours the icons keep a system colour (`CanvasText`, `Highlight` for the tab you are on, which also gets a `Highlight` outline, as a picked chip does) and labels never come back cut. Taps on `.button`, `.app-tab`, `.app-start` and the calendar days use `touch-action: manipulation`, so a double tap never zooms. Every page's `theme-color` is `#121314` (`--bg`).

### Motion

Tokens (`:root` in `styles.css`), used only inside `@media (prefers-reduced-motion: no-preference)`; under reduce every element shows its final state at once:

| Token | Value | Use |
| --- | --- | --- |
| `--motion-press` | 100 ms | a control pressed (`scale: .97`) |
| `--motion-quick` | 160 ms | a small state change |
| `--motion-rise` | 200 ms | a sheet, menu, start sheet or toast coming in; the `.just-changed` pop |
| `--motion-exit` | 140 ms | the same leaving (with `--ease-exit`) |
| `--motion-slow` | 300 ms | content swapping in place (a section switch, a figure's colours) |
| `--motion-fill` | 600 ms | a bar, ring or chart filling to its value |
| `--ease` / `--ease-exit` | `cubic-bezier(.22, 1, .36, 1)` / `cubic-bezier(.4, 0, 1, 1)` | in / out |

Built in, no work needed: `dialog.sheet` and `dialog.start-sheet` rise 24 px and fade in, `dialog.menu` drops 8 px, and they leave the same way where the browser supports `overlay` (Chrome, Edge; elsewhere they close at once); `.toast` rises when it gets its words; every `.button` (the primary keeps its own), `.app-tab` and tag has a pressed state; a `.goal-ring` glides from its last value when the same ring gets a new `--fill`; `WorkoutChart` charts draw in once per container, the first time a quarter of the chart is on screen (bars grow up from the axis, lines wipe in; `animate: false` skips it; keep one container and render into it again, or it plays every time); program setup's steps slide in with `.swap-in` from the side they come from. Every animation uses fill mode `backwards`, so nothing it sets stays on an element afterwards. Calendar days and split rows press in too. On an iPhone `:active` only shows because `app-navigation.js` adds a passive `touchstart` listener. With reduced motion a press brightens the control instead of scaling it. Hover styles that would stick after a tap sit inside `@media (hover: hover)` (program setup so far). A sheet's fade is 100 ms, shorter than its 200 ms rise.

The pages' own transitions use the same tokens (2026-12-17): Home, Progress, About, the Library, the stimulus figure and Nutrition throughout; the logger's pop-ups and rating row too, while its tick, finish banner and completion checklist keep the owner's approved timings.

Bottom sheets on phones (under 560 px) move with springs instead of these tokens (2026-12-19; `motion.js`, `sheet-motion.js`, `sheet-motion.css`): they rise from the bottom edge with no bounce (damping 1, response 0.25 s, starting at speed, in place in about 0.2 s), follow a finger on the header 1:1, and leave with damping 0.8, response 0.3 s (0.2 s after a save, because the page waits for it). Under reduced motion they fade for 200 ms, and close at once after a save. The grabber is drawn by the header. In the food sheet `leaveSheet()` decides whether a drag, Escape or a tap outside may close it. The first run (`first-run.*`), the targets setup (`target-steps.js`) and Settings (`settings.*`) use the tokens above.

Utility classes for every track (add the class when the thing appears or its numbers land):

| Class | Does | Principle |
| --- | --- | --- |
| `.rise-in` | fades in and rises 12 px | P4 |
| `.swap-in` | fades in from the side; set `--swap-from: 16px` or `-16px` for the direction | P8 |
| `.fade-in` | fades in over 300 ms | P3 (the figure's colours) |
| `.fill-on-land` | on a bar's fill element: grows from 0 to its width; on a `.goal-ring`: fills from 0 | P3, P12 |
| `.just-changed` | a 200 ms pop on the number or row that changed | P1 |
| `.confirm-pop` | a stronger pop with a teal glow, for big moments | P9 |
| `.toast.is-leaving` | the toast's exit: add it, wait `--motion-exit`, then empty the toast | P4 |

Remove `.just-changed` / `.confirm-pop` after `animationend` so they can play again.

### Type

One family, Plus Jakarta Sans, from `assets/type/PlusJakartaSans.woff2` (preloaded on Home, Progress, Program, Library, the logger and Nutrition; the TTF stays in the offline set as the fallback for this release), until the owner picks a family from `planning/font-preview.html`. Weights (2026-12-08): `--weight-title` 700 for titles, headings and large display numbers, `--weight-text` 400 for everything else, `--weight-control` 600 only for buttons and tab labels. No other weight is used.

Progress's stat glyphs and charts (Home's until 2026-12-09) share `data-metric` colors. Weight lifted and volume are teal, workouts blue, sets violet, reps amber, and strength and personal bests coral. Keep the week streak glyph neutral. Use those colors for data ink and marks. Charts continue to use `WorkoutChart`.

## Adding interfaces

1. Start with a semantic main landmark, a clear title and one primary task. Put secondary detail behind disclosure controls. Every closed part looks the same (the one rule on `summary` in `styles.css`: teal 14 px words, then a small chevron): add a new one's class there. The way back is always `.app-back`.
2. Reuse the shared header, buttons, tags, form labels and spacing. Keep implementation details in this planning area, not in workout screens.
3. Check at 320, 375, 430, 768 and 1280 CSS pixels. Test keyboard access, empty states and long labels. Phone-sized browser testing does not establish physical touch or mobile Safari behavior.
4. Run `node tools/verify-project.cjs`. It discovers the catalog count and compares profile/card facet links, labels, roles and ordering. It also checks assets, source syntax, turntables, script order, JSON and skip navigation.

## Home training journal · November 25, 2026

Give the Start workout or Resume workout action the strongest emphasis. Place it in `.workout-feature` with a filled barbell or moon icon in the top corner. Use Your next workout for the baseline unscheduled state. A draft shows Workout in progress, its workout name, start date, exercise count, and logged set count. For scheduled and rest-day states, follow the Home workout panel notes below.

Since 2026-12-09 Home is today only: the Workout card (the one filled button), then two previews, **Nutrition today** and **Last workout**. A preview is one card that opens its tab: the title link covers the card, a › sits at its right, and a quiet button such as Add food sits above that link. Its rows are always there, with dashes before the numbers, so nothing below moves. Exercise history and Your data come last. The first-open welcome sits under the title until Got it. No graphs on Home: stats, weight and personal bests are on Progress.

The Home view is in `index.html`, `home.css`, and `home.js`. It reads workouts and drafts through `workoutStorage` and uses the existing labeled `?preview=sample` mode for sample workouts. Coordinate edits to the Home view files with the intelligence workstream if it needs to surface information there.

## Interface layout · November 25, 2026

- The shared header uses a filled barbell mark. Teal links, focus rings and actions use their own tokens, while muscle highlights retain their role colors.
- The logger (redesigned 2026-12-08) puts each exercise in its own rounded box, grouped **Done**, **Now** and **Up next** under small muted group labels. The open exercise sits on the raised surface with a teal border; Done and Up next boxes are compact (a green check or an empty circle, the name, a › button); a Done box lists its sets as small chips, one for each run at one weight with the unit inside ("185 lb × 8, 8, 7"), warm-ups muted with an amber W, the new best outlined in `--chart-strength`; an Up next box has a muted plan line. Exercise names are teal (`--primary`) links to the profile. Sets are a table, `Set | Last | unit | Reps | ✓`, with tabular figures: logged rows on a faint green wash with a solid green tick, the row to type with bordered fields and a teal-outlined tick, planned rows muted. The **W** toggle is the set's number in a dashed box, amber when on. Pop-ups are bottom sheets on phones (centred boxes from 560 px) on the raised surface with a dimmed backdrop. Motion is quick and stops under reduced motion. Group picker results with dividers. The green completion checklist follows the flow documented in the [logger roadmap](<../../Vision Board/2 Roadmap/Phase 3 - Workout Logger.md>).
- The library groups the active filter path and controls near the results. Illustrations and exercise names lead the list rows, with the role tags above each name. Keep mobile filters collapsible so results remain easy to reach.
- Exercise profiles give the paired movement and anatomy illustrations more visual emphasis. History uses quieter rows and controls, tabular figures and the shared chart. Keep the square daily set cards and the existing chart drill-down.

The November 25 browser review covered Home, library filters, profile interactions and workout completion, including all 47 profiles at 320 and 1280 CSS pixels. See the vault work log for later console verification.

## Split templates and progression UI handoff · November 25, 2026

The [progression handoff](PROGRESSION_HANDOFF.md) describes the program and progression interfaces. Its November 27 look and placement entry records the owner’s latest scheduling and rest-day decisions.

| Surface | Placement in the interface |
| --- | --- |
| Target and previous set | Since 2026-12-08: each row of the sets table shows **Last** beside the weight and reps, and the row to type starts on the target. The row's tick is the action that logs it, and the entered weight and reps stay editable. A first time or a break says why under the exercise's name. |
| Effort and warm-up | Since 2026-12-08: the RIR choices **0, 1, 2, 3, 4+** come as one row of tonal buttons right under the set just logged (required for working sets), and in the editor of a logged set with teal selection. At least 44px tap targets. The warm-up marker is the **W** toggle on the row (a labeled button with `aria-pressed`). |
| Reminders and decisions | Use inline supporting text for the effort reminder. Put a recommendation that needs confirmation next to the related exercise with explicit choices. Keep green for the completion checklist. |

### Home calendar strip

Place `.home-calendar` at the top of Home before the workout heading. `.home-calendar-heading` shows today's date. `.home-calendar-days` scrolls through the current month and next-month dates in the preview window. Each `.home-calendar-day` has a weekday above its number. Fill the selected date's circle with `--primary` and use that same teal for a `.home-calendar-dot` below a logged or scheduled workout date. A missed workout keeps its dot while pending. Rest days and skipped workouts show a dot only if a workout was logged that day. Use the full date and status as the accessible name. `aria-current="date"` means today and `aria-pressed` means selected.

Center today on arrival where space permits. Tapping another date updates the panel. Use the shared program schedule and saved workout start dates for the day states. Keep the dates on one horizontal row and allow both touch and keyboard access to every date. On a flexible schedule the panel shows the next workout in sequence.

### Home workout panel

Keep `.workout-feature-actions` ahead of `.workout-preview`. **View exercises** opens by default for the scheduled workout. Use `.workout-preview-list` for the exercises in template order, `.workout-preview-detail` for known targets or planned set count and rep range, and `.workout-preview-note` for the date a repeat exercise's target can be calculated. A past day can show its logged sets and link to the saved summary.

| State | Wording and placement |
| --- | --- |
| Draft | **Workout in progress**, the draft name and its original start date, exercise count and logged set count. Keep **Resume workout** as the primary action, including when another date is being previewed. |
| Today's scheduled workout | **Today's workout** above the program day name, for example **Pull A**. Show the exercise preview and **Start workout**. |
| Another date | Use the full date above the workout name or day status. Show the preview for that date and **Back to today** as a quiet control. Starting a scheduled workout belongs to today's panel. |
| Rest day | Use `.workout-feature--rest`, a moon icon, **Rest day**, and the next scheduled workout when available. On today's rest day the primary action is **Start a new workout** (Start a custom workout until 2026-12-08). |
| Missed workout | Show the missed workout's date and name with **Start workout**, **Skip**, and the option to skip all missed workouts when several are pending. |
| No program | **Ready to train?** with **Start a new workout** and **Set up a program**. |

Since 2026-12-08 the card sits under Home's h1 **Today**, with **Workout** as its h2 at the top and the state's title as an h3 below it; the secondary text link for a program workout is **Start an empty workout**, the same words as the start sheet.

### Progress

`history.html` has three sections behind one switch, **Body | Workout | Nutrition** (three equal `aria-pressed` buttons), and opens on the one used last. Switching slides the section in from the side the switch moved toward. Workout runs Show, **Muscles trained**, **Stats**, **All workouts**. The muscle figure uses one violet ramp (`--chart-sets`): more sets, deeper color; amber and cyan stay the roles on exercise profiles. A list beside or under a figure says the same in words, as whole sets. Nutrition shows one week with the target as a dashed line. Detail that is not needed at a glance (all-time totals, the full muscle list, nutrition statistics) sits in a closed disclosure.

### Split picker

Use **Which split fits your schedule?** before choosing training days. `.program-frequency` groups **1× a week**, **2× a week**, **3× a week** and **Custom**. The frequency tells users how often a muscle is trained. Use `.program-split-picker` for the native radio group, `.program-split-option` for the full-width row, `.program-split-name` for the preset and `.program-split-detail` for its workout frequency and day names. Keep a visible radio indicator, teal selection, and **Continue** below the options.

Render every option from `workoutProgram.splits` (15 on December 17, 2026) and **Your own split**. Any split can use **On your own schedule** at the schedule step. Fixed weekdays and rotations show the controls relevant to their cadence. [Preset catalog](<../../Vision Board/2 Roadmap/Phase 3 Programs/Programs - Split Templates.md>)

### Muscle buttons in the template builder

Under each `.program-day` heading and schedule detail, place the `.program-day-muscles` button group labeled **Find exercises by muscle**. Put it above the day's exercise list and **Add exercise** action. Use the existing catalog muscle labels, the split day's muscle list and the shared Abs and Obliques options. Use `.button.program-muscle-tag` for the buttons. Keep them neutral, wrap them on phones and give them at least 44px hit areas. Example labels for **Push A** are **Chest**, **Upper Chest**, **Front Delts**, **Side Delts** and **Triceps**, followed by **Abs** and **Obliques**.

Selecting a muscle opens the inline picker inside that day. `.program-picker-filter` shows the applied muscles, and the buttons can select several at once. Match any selected muscle, with results grouped as **Main muscle** and **Also works it**. Keep **Equipment** as a separate filter. **Add exercise** opens the picker with all muscles available. **Done adding** closes it and restores focus to the originating control.

### Decisions reflected in the interface

- **Programs.** The Program page has three views: the list of saved programs (`program.html?list=1`), a program's week and one day. One program alone opens on its week. Other programs are kept in `workout-optimizer:programs`, the one in use stays in `workout-optimizer:program`, and an optional `away` field marks when a program was not in use.
- **Locked template.** Keep **Edit program** available after confirmation. Use **Changes apply from your next workout.** Saved workout history stays as recorded. A swap offers **Just this workout** or **My whole split**.
- **Dumbbells.** Label the weight input **Weight per dumbbell**. Use **Enter the weight printed on one dumbbell.** as help text if needed.
- **Stall.** Three consecutive flat sessions count as a stall, including a repeat called for by the rules. A flat session has no rep gained in any working set at the same weights and rep range. Show the back-off suggestion as a weight and ask before applying it, or let the user choose a swap. See the [stall decision](<../../Vision Board/4 Decisions/Decision - Stall Handling.md>).
- **Rest days and free workouts.** On a scheduled rest day, **Start a new workout** (Start a custom workout until 2026-12-08) opens free logging. Saved workouts outside the program can inform exercise targets.

### Coach preview

Use the separate [Coach design preview](coach-preview.html) to review the settings modes, model privacy disclosure, target and rule comparison, and example activity. When the coach runtime is ready, place its reason and **Use the rule’s target instead** immediately below the target. Put questions that need a decision in `.exercise-question`, in the related exercise card. The preview uses example data and local controls.

## Data direction

The current catalog is still HTML driven. For logging, introduce stable exercise IDs and a storage boundary before writing session records. Keep samples separate from saved user data. A future shared exercise manifest should own tags and metadata and generate both cards and profile data. This migration is proposed in organizer R18; it is not implemented by this visual refinement.

## Quality review

Review usability, visual clarity, accessibility, consistency and maintainability against a 90/100 target. Scores are reviewer judgments about the current reference experience, not a claim that the future logging product is complete. Keep device, anatomical-accuracy and assistive-technology verification gaps visible in the workbook.
