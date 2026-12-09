# Design principles from three videos

Written 2026-12-09 from the transcripts of the three videos the owner chose. Every builder applies these to the screens they add or change; the final reviewer checks each one across the whole app. Read `planning/DESIGN_SYSTEM.md` too: these principles sit on top of it and never override its contrast, focus, 44 px target, 16 px field and reduced-motion rules.

Sources:
- V1 "Emotional design" (Duolingo, Phantom, Revolut): https://www.youtube.com/watch?v=Du2lkZ_cux8
- V2 "How I make my apps feel 10x better than default iOS" (Chris, Luna / Ellie): https://www.youtube.com/watch?v=8mMH6Pq8qnE
- V3 "Six psychology principles for UX": https://www.youtube.com/watch?v=2TlIg3VokY8

## The principles

Each has an id, what it says, and what it means in this app. "Apply" lines are concrete; a builder who skips one on a screen it changed says why in its report.

### P1. Instant emotional feedback on repeated actions (V1)
The video: on actions people repeat every day (check-ins, habit logging), add micro-interactions: a subtle bounce, glow or sparkle, so confirming feels rewarding, "human, not just functional".
Apply: logging a set already has the tick and row flash. Give the same small, quick confirmation to logging a food, adding water, saving a weigh-in, and saving an edited food: a short scale or glow on the thing that changed (the meal total, the ring, the new row), 150 to 250 ms, no sound required.

### P2. Celebrate small wins, intentionally (V1)
Success states do not need to be big but must feel intentional.
Apply: hitting the protein target, the water goal, a new best, a muscle reaching its weekly set range, or finishing a workout gets a brief, specific line ("Protein target reached") and a small motion, once per day per win, never a modal that blocks.

### P3. Show momentum with progress animation (V1, V3 goal gradient)
Streaks, levels and progress over time should move, so the user feels they are building something.
Apply: bars, rings and goal circles fill from their last value to the new one when numbers land (not jump); weekly graphs draw in once; the muscle figure's colors fade in. Under `prefers-reduced-motion: reduce` everything shows its final state at once.

### P4. Polish builds trust, most of all in health data (V1, Phantom)
"Treat visual details, motion, and transitions as core product features, not fluff. Every micro-interaction is a trust signal." Body data and food logs are sensitive, so care shows.
Apply: no layout jumps when data loads; consistent spacing and radii from the design tokens; sheets and menus rise in (160 to 200 ms) and leave the same way; no half-finished states (a dash or a skeleton, then the number, never a flash of 0).

### P5. Approachable and plain for everyday people (V1)
"Build for people, not just pros. Don't assume users know the rules."
Apply: plain words over jargon on every new screen ("Sets this week" not "volume landmarks"); one sentence of help where a number needs a reason (for example, what the figure's colors mean, in a legend); the stimulus legend says in words that darker means more sets.

### P6. Tactile, responsive charts and smooth feedback while waiting (V1, Revolut)
"You drag your finger and the graph responds." Performance matters, but so does how it feels when someone taps, swipes or waits.
Apply: weekly graphs answer a tap or drag with the day's value (the existing chart already reads by touch: keep that on every moved or new chart); pressed states on every button (a slight scale or darkening on `:active`); anything that waits more than about 300 ms shows it is working.

### P7. Nail the first impression and empty states (V1, V2)
Polish the welcome moments; empty states get personality instead of a bare "No data".
Apply: every new section has a designed empty state: a short friendly line, what to do next and a button that does it (for example, Body with no weigh-in: "Add your first weigh-in to start the trend" with Add weigh-in). Use the existing anatomy art or a simple inline drawing, never stock imagery or emoji.

### P8. Motion everywhere it is appropriate, built from small steps (V2)
Animate page and state changes where it helps (tab changes, sections switching, items moving); a premium feel comes from doing it "a hundred times throughout your app". Build complex motion as several small sub-animations.
Apply: switching Body | Workout | Nutrition slides or cross-fades the content (direction follows the order); expanding the condensed sets box and the statistics dropdown animates height and rotates its chevron; previews on Home press in when tapped. Durations 150 to 300 ms with the app's existing easing; always inside `@media (prefers-reduced-motion: no-preference)`.

### P9. Physical feedback, weighted by importance (V2 haptics)
Light feedback for frequent taps, stronger for bigger moments; done well it is satisfying, not annoying.
Apply: the web cannot drive iPhone haptics (`navigator.vibrate` does nothing in Safari), so use the visual equivalent: a light press state for frequent taps (steppers, chips) and a stronger confirmation for big moments (Finish workout, save a food). Where `navigator.vibrate` exists (Android), a 10 ms pulse on log actions only, behind a feature check. Never block anything on it.

### P10. One consistent icon style; a different weight for the selected state (V2)
Pick one icon style and never mix styles; use a heavier or filled version of the same icon to show the selected state (tab bar), rather than only a color change.
Apply: every icon in a new or changed screen matches the tab bar's line style and stroke width; the selected tab's icon becomes the filled (or heavier stroke) version as well as teal. No emoji as icons.

### P11. Smart defaults: pre-fill the most likely choice (V3)
Every empty field is a decision; 70 to 90 % of users keep defaults, and a default reads as a recommendation.
Apply: when logging a database food, the amount and unit start on the most likely choice (the amount and unit you used last time for that food, else the label serving); meal defaults to the one for the time of day; Progress opens on the section you used last (or Workout); the period picker defaults to this week.

### P12. Never start at zero: goal gradient (V3)
People speed up as they near a goal, and a head start creates momentum.
Apply: progress toward a target shows how far along the user already is ("1,450 of 2,300 kcal", rings already partly filled), and weekly sets per muscle count what is done this week; never show an empty 0 % bar when something has already been done.

### P13. Give value before asking (V3 reciprocity)
Show something useful before asking for anything.
Apply: new sections show what they can from data the app already has before asking for input (the Body section shows the trend from existing weigh-ins before suggesting measurements; Progress → Nutrition shows the week before offering statistics). No feature is hidden behind setting something up when a sensible default would do.

### P14. Ownership: let people build and keep their own things (V3 IKEA / endowment effect)
People value what they made or customised.
Apply: "Save as my food" after editing a database food makes a food that is clearly theirs (it appears under My foods, with their name for it); their own foods and amounts come first in search. Their edits are never silently lost.

### P15. Frame by what would be lost, honestly (V3 loss aversion)
People protect what they already have; show the cost of not acting.
Apply only where it is true and helpful, never as a dark pattern: the backup reminder names what is at risk ("12 workouts and 40 days of food are only on this phone"); leaving an edited food unsaved asks before discarding. Never threatening, never fake urgency.

### P16. Context sets the scale: contrast and anchoring (V3)
A number is judged against the one seen just before it; never show a value in isolation.
Apply: every number on a new card has its reference beside it: calories against the target, a meal's kcal against the day, a muscle's sets against the most-trained muscle (the figure's scale) and the weekly range, the last workout against the one before ("+5 lb on bench").

## How to use this file

- Builders: list in your final report which principles you applied on which screen, and any you left out with the reason.
- Reviewers: flag a changed screen that ignores a principle that clearly fits it.
- Final reviewer: for each principle, say whether it is applied, where, and where not.
