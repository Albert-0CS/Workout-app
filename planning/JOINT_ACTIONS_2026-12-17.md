# One joint action per exercise: before and after

Written 2026-12-17 (step D, Library). **The owner approved it on 2026-12-17: every pick, all four titles, and one change, Parallel-Bar Dip to Elbow Extension.** So every group's box is ticked. **It is not applied yet:** that happens once, on the merged project. To change one exercise, edit its **Proposed** cell. To hold a group back, empty its box, `- [ ] Approved`. `node tools/apply-joint-actions.cjs` shows what would change, and `--apply` writes the approved groups only.

- Only **Id**, **Now** and **Proposed** are read in these tables. To change a title, edit the Titles table, not a Title cell.
- The script writes nothing unless all 211 exercises have exactly one readable row.
- You can change your mind after it has run: edit the Proposed cell and run it again.
- Exercises in a group you hold back keep several joint actions, which wrap over several lines on a phone.

## At a glance

- 211 exercises: **96 change**, 115 stay as they are.
- Of the 96: 86 have several joint actions today and end with one; 10 have one today and get a different one (Overhead Press, Lat Pulldown, Seated Row, T-Bar Row, Machine High Row, Machine Shoulder Press, Straight-Arm Cable Pulldown, Machine Pullover, Dumbbell Pullover, Clamshell).
- 20 of the 96 get an action they do not have today (the rest end with one of theirs).
- 3 joint actions leave the filter list because no exercise has them any more: Hip External Rotation, Forearm Supination, Forearm Pronation. Old links to them open the nearest one.
- 4 new titles: one fixes a misspelling, three are clearer names (call 13, table at the end of the changes). No id or address changes.

## The rule

1. The first-listed primary muscle decides the action. One exception is your choice: Parallel-Bar Dip lists Chest first and is Elbow Extension.
2. Your definitions decide the name: incline presses Shoulder Flexion, overhead presses Shoulder Abduction, pulldowns Shoulder Adduction.
3. Squats, lunges and leg presses are Knee Extension, unless Glutes is listed first.

## Your call: 13 cases with a real choice

All answered on 2026-12-17, and the table holds the answers. If you change your mind, make the edit in the last column and run the script again. Rows under "No change" use the one box at the top of that part.

| # | Case | Pick | Owner's answer | The other way | Cells to edit for the other way |
| --- | --- | --- | --- | --- | --- |
| 1 | **Rows that list Lats first** (6). Your note gives lats one action, Shoulder Adduction, "elbow toward the hip". Rows that list Upper Back first are Scapular Retraction, so rows sit in two filters and near twins part: T-Bar Row here, Chest-Supported T-Bar Machine Row there. | Shoulder Extension. The elbow moves front to back, not down from the side. | Approved as picked, 2026-12-17 | Shoulder Adduction, so every lats exercise shares one action. | Proposed to Shoulder Adduction in 6 rows: the 5 in "Rows that list Lats first", and Single-Arm Cable Row under "No change". |
| 2 | **Straight-Arm Cable Pulldown, Machine Pullover, Dumbbell Pullover.** Shoulder Extension today. | Shoulder Adduction, by your words: elbow toward the hip, lats. The arm stops at your side and never goes behind you. | Approved as picked, 2026-12-17 | Shoulder Extension, with the rows. | Proposed to Shoulder Extension in those 3 rows, in "Pulldowns, pull-ups, pullovers and the high row". |
| 3 | **Parallel-Bar Dip** lists Chest, then Triceps. | The lead picked Horizontal Adduction, with the other presses that list Chest first. | **Changed to Elbow Extension**, 2026-12-17 | Horizontal Adduction, or Shoulder Flexion with the incline presses. | Proposed in the Parallel-Bar Dip row, in "Close-grip presses and the dips". |
| 4 | **Half-Kneeling Landmine Press** is a shoulder press, but the elbow stays close and the bar goes up and forward. | Shoulder Flexion, by your definition. | Approved as picked, 2026-12-17 | Shoulder Abduction, with the overhead presses. | Proposed in its row, in "Landmine press". |
| 5 | **Lateral lunges** (2) list Adductors first. Your two rules disagree: adductors are Hip Adduction, lunges are Knee Extension. Cossack Squat lists Quads first, so both give Knee Extension there. | Knee Extension, because you named lunges. | Approved as picked, 2026-12-17 | Hip Adduction. | Proposed to Hip Adduction in the Barbell and Dumbbell Lateral Lunge rows, in "Side-to-side lunges". |
| 6 | **Reverse lunges:** the barbell and dumbbell ones list Glutes first, the bodyweight one lists Quads first. Same movement, two answers. | Follow the lists: Hip Extension for two, Knee Extension for one. | Approved as picked, 2026-12-17 | Knee Extension for all three. | Proposed to Knee Extension in the Barbell and Dumbbell Reverse Lunge rows, in "Deadlifts, reverse lunges and the clean". The muscle order stays. |
| 7 | **Floor presses:** the barbell one lists Triceps first, the dumbbell one Chest first. | Follow the lists: Elbow Extension and Horizontal Adduction. | Approved as picked, 2026-12-17 | Elbow Extension for both. | Proposed to Elbow Extension in the Dumbbell Floor Press row, in "Flat and decline presses". |
| 8 | **Clamshell** is Hip External Rotation today, the only one. | Hip Abduction, its main muscle's action, so it sits with the other abductor work. | Approved as picked, 2026-12-17 | Hip External Rotation, the more exact name, as a filter with one exercise. | Proposed to Hip External Rotation in its row, in "Everything else". |
| 9 | **Incline Dumbbell Fly** trains the upper chest, but the arms open wide. | Horizontal Adduction, as today: your Shoulder Flexion needs the elbow close to the body. The low-to-high fly sweeps up, so it becomes Shoulder Flexion. | Approved as picked, 2026-12-17 | Shoulder Flexion, so all six upper chest exercises share one action. | Proposed to Shoulder Flexion in its row, under "No change", "Chest flyes". |
| 10 | **Machine High Row** is a row by name and Shoulder Extension today. | Shoulder Adduction: the handles come down from above, elbows toward the hips. | Approved as picked, 2026-12-17 | Shoulder Extension, with the rows that list Lats first. | Proposed to Shoulder Extension in its row, in "Pulldowns, pull-ups, pullovers and the high row". |
| 11 | **Front raises** (2). Your Shoulder Flexion is a press with the elbow close, for the upper chest. Your front delt is under Shoulder Abduction. | Shoulder Flexion, as today: the arm lifts forward, not out to the side. | Approved as picked, 2026-12-17 | Shoulder Abduction, with the overhead presses and lateral raises. | Proposed to Shoulder Abduction in both rows, under "No change", "Front raises". |
| 12 | **Hanging Knee Raise** lists Hip Flexors before Abs. | Hip Flexion. It leaves the Trunk Flexion filter, where the crunches are. | Approved as picked, 2026-12-17 | Trunk Flexion, with the abs work. | Proposed to Trunk Flexion in its row, in "Everything else". |
| 13 | **Four titles.** Only "Tricep" is a misspelling. Incline Dumbbell Press, Cable Glute Kickback and Horizontal Cable Wood Chop are clearer names for titles that are not wrong. | All four. | Approved as picked, 2026-12-17 | Keep any title as it is, or pick another name, such as Triceps Pushdowns. | In "Titles", delete the row to keep a title, or edit its New title cell. |

## What your definitions leave open

Your note names seven: Shoulder Flexion, Adduction and Abduction, Elbow Extension and Flexion, Hip Adduction, and Knee Extension for squats. These are the ones it does not, with the meaning proposed for each.

| Exercises | Action | Meaning |
| --- | --- | --- |
| Hip abduction (left blank) | Hip Abduction | The leg moves away from the other leg. Abductors. |
| Flat and decline presses, chest flyes | Horizontal Adduction | The upper arms come together in front of the chest. Chest. |
| Pullovers, straight-arm pulldown | Shoulder Adduction | Your lats definition: the upper arm comes down toward the hip. Lats. |
| Rows, Lats first | Shoulder Extension | The elbow goes from in front of you to behind you. Lats. |
| Rows, Upper Back first | Scapular Retraction | The shoulder blades squeeze together. Upper Back. |
| Shrugs | Scapular Elevation | The shoulders lift toward the ears. Upper Back. |
| Rear delt rows and flyes, face pulls | Horizontal Abduction | The upper arms open out and back. Rear Delts. |
| Hip thrusts, deadlifts, hinges, kickbacks | Hip Extension | The hips push forward to straight. Glutes, Hamstrings. |
| Leg curls | Knee Flexion | The heel comes toward the glutes. Hamstrings. |
| Knee raises | Hip Flexion | The knee lifts. Hip Flexors. |
| Calves | Plantar Flexion | The heel lifts. |
| Shins | Dorsiflexion | The toes lift. |
| Wrist curls, wrist extensions, grip and carries | Wrist Flexion, Wrist Extension, Finger Flexion | The hand bends forward, bends back, or closes. Forearms. |
| Core that moves | Trunk Flexion, Trunk Rotation, Trunk Lateral Flexion, Trunk Extension | Curl, turn, bend sideways, straighten. |
| Core that holds still | Trunk Anti-Extension, Trunk Anti-Rotation, Trunk Anti-Lateral Flexion | The same, resisted. |

## Earlier decisions this replaces

- **Glutes and Hip Extension on squats, lunges, split squats, step-ups and leg presses** (2026-12-03, `AGENTS.md` and `planning/ANATOMY_REVIEW.md`, A15 and second round item 2). **The Hip Extension half is replaced** by Knee Extension. The Glutes half stays: Glutes is still a main muscle on all of them.
- **Elbow Extension added to Flat Bench Press, Incline DB Press and Machine Chest Press** (2026-12-03, second round item 5). Replaced: they end with one action each.
- **Joint action first among the tags, in purple** (`AGENTS.md`, `WORKOUT_LIBRARY_HANDOFF.md`). Replaced by the teal subheading, already built.
- **Still to come, not changed here:** Glutes becomes a main muscle on Romanian Deadlift and Stiff-Legged Deadlift with their repaints (2026-12-05). Hamstrings stays first, so both stay Hip Extension.

# Changes

### Squats, split squats, step-ups and leg presses: Knee Extension (22)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Leg Press | `leg-press` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Hack Squat | `hack-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Sumo Squat | `sumo-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Smith Machine Split Squat | `smith-machine-split-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Barbell Back Squat | `barbell-back-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Barbell Front Squat | `barbell-front-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Dumbbell Goblet Squat | `dumbbell-goblet-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Dumbbell Bulgarian Split Squat | `dumbbell-bulgarian-split-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Horizontal Leg Press | `horizontal-leg-press` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Landmine Squat | `landmine-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Single-Leg Leg Press | `single-leg-leg-press` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Cable Belt Squat | `cable-belt-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Pendulum Squat | `pendulum-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Machine Belt Squat | `machine-belt-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Smith Machine Squat | `smith-machine-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Barbell Bulgarian Split Squat | `barbell-bulgarian-split-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Barbell Step-Up | `barbell-step-up` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Barbell Box Squat | `barbell-box-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Barbell Hack Squat | `barbell-hack-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Dumbbell Step-Up | `dumbbell-step-up` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Bodyweight Squat | `bodyweight-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |
| Zercher Squat | `zercher-squat` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your squat rule. Glutes stays a main muscle tag. |

### Lunges that list Quads first: Knee Extension (3)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Barbell Walking Lunge | `barbell-walking-lunge` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your lunge rule. |
| Dumbbell Walking Lunge | `dumbbell-walking-lunge` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your lunge rule. |
| Bodyweight Reverse Lunge | `bodyweight-reverse-lunge` | Quads, Glutes | Knee Extension + Hip Extension | Knee Extension | ok | Quads listed first; your lunge rule. |

### Side-to-side lunges: Knee Extension (call 5) (3)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Dumbbell Lateral Lunge | `dumbbell-lateral-lunge` | Adductors, Quads | Knee Extension + Hip Extension + Hip Adduction | Knee Extension | ok | Your lunge rule; the bent leg pushes you back up. Adductors stays a main muscle tag. |
| Cossack Squat | `cossack-squat` | Quads, Adductors | Knee Extension + Hip Extension + Hip Adduction | Knee Extension | ok | Your lunge rule; the bent leg pushes you back up. Adductors stays a main muscle tag. |
| Barbell Lateral Lunge | `barbell-lateral-lunge` | Adductors, Quads | Knee Extension + Hip Extension + Hip Adduction | Knee Extension | ok | Your lunge rule; the bent leg pushes you back up. Adductors stays a main muscle tag. |

### Deadlifts, reverse lunges and the clean that list Glutes first: Hip Extension (7)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Conventional Barbell Deadlift | `conventional-barbell-deadlift` | Glutes | Hip Extension + Knee Extension | Hip Extension | ok | Glutes listed first, so your rule gives the hip. |
| Sumo Deadlift | `sumo-deadlift` | Glutes, Quads | Hip Extension + Knee Extension | Hip Extension | ok | Glutes listed first, so your rule gives the hip. |
| Trap Bar Deadlift | `trap-bar-deadlift` | Glutes, Quads | Hip Extension + Knee Extension | Hip Extension | ok | Glutes listed first, so your rule gives the hip. |
| Barbell Reverse Lunge | `barbell-reverse-lunge` | Glutes, Quads | Knee Extension + Hip Extension | Hip Extension | ok | Glutes listed first, so your rule gives the hip. |
| Dumbbell Reverse Lunge | `dumbbell-reverse-lunge` | Glutes, Quads | Knee Extension + Hip Extension | Hip Extension | ok | Glutes listed first, so your rule gives the hip. |
| Barbell Power Clean | `barbell-power-clean` | Glutes, Quads, Upper Back | Hip Extension + Knee Extension + Plantar Flexion + Scapular Elevation | Hip Extension | ok | Glutes listed first; the hips drive the bar up. |
| Barbell Rack Pull | `barbell-rack-pull` | Glutes | Hip Extension + Knee Extension | Hip Extension | ok | Glutes listed first, so your rule gives the hip. |

### Overhead presses: Shoulder Abduction (7)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Overhead Press | `overhead-press` | Front Delts, Side Delts | Shoulder Flexion | Shoulder Abduction | ok | Your definition: elbow away from the hip, front delt above 90 degrees. |
| Machine Shoulder Press | `machine-shoulder-press` | Front Delts, Side Delts | Shoulder Flexion | Shoulder Abduction | ok | Your definition: elbow away from the hip, front delt above 90 degrees. |
| Seated Dumbbell Shoulder Press | `seated-dumbbell-shoulder-press` | Front Delts, Side Delts | Shoulder Flexion + Shoulder Abduction + Elbow Extension | Shoulder Abduction | ok | Your definition: elbow away from the hip, front delt above 90 degrees. |
| Pike Push-Up | `pike-push-up` | Front Delts | Shoulder Flexion + Elbow Extension | Shoulder Abduction | ok | Your definition: elbow away from the hip, front delt above 90 degrees. |
| Arnold Press | `arnold-press` | Front Delts, Side Delts | Shoulder Flexion + Shoulder Abduction + Elbow Extension | Shoulder Abduction | ok | Your definition: elbow away from the hip, front delt above 90 degrees. |
| Seated Barbell Overhead Press | `seated-barbell-overhead-press` | Front Delts | Shoulder Flexion + Elbow Extension | Shoulder Abduction | ok | Your definition: elbow away from the hip, front delt above 90 degrees. |
| Barbell Push Press | `barbell-push-press` | Front Delts, Triceps | Shoulder Flexion + Elbow Extension + Knee Extension + Hip Extension | Shoulder Abduction | ok | Front Delts listed first; the legs only start the press. |

### Incline presses and the low-to-high fly: Shoulder Flexion (5)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Incline DB Press | `incline-db-press` | Upper Chest | Horizontal Adduction + Elbow Extension | Shoulder Flexion | New: Incline Dumbbell Press | Your definition: pressing up and into the shoulder, upper chest. |
| Machine Incline Chest Press | `machine-incline-chest-press` | Upper Chest | Horizontal Adduction + Elbow Extension | Shoulder Flexion | ok | Your definition: pressing up and into the shoulder, upper chest. |
| Incline Barbell Bench Press | `incline-barbell-bench-press` | Upper Chest | Horizontal Adduction + Elbow Extension | Shoulder Flexion | ok | Your definition: pressing up and into the shoulder, upper chest. |
| Low-to-High Cable Fly | `low-to-high-cable-fly` | Upper Chest | Horizontal Adduction + Shoulder Flexion | Shoulder Flexion | ok | Upper Chest listed first; the arms sweep up as well as in. |
| Smith Machine Incline Press | `smith-machine-incline-press` | Upper Chest | Horizontal Adduction + Elbow Extension | Shoulder Flexion | ok | Your definition: pressing up and into the shoulder, upper chest. |

### Landmine press: Shoulder Flexion (call 4) (1)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Half-Kneeling Landmine Press | `half-kneeling-landmine-press` | Front Delts | Shoulder Flexion + Elbow Extension | Shoulder Flexion | ok | Elbow stays close to the body and the press goes up and forward, which is your Shoulder Flexion. |

### Flat and decline presses: Horizontal Adduction (9)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Flat Bench Press | `flat-bench-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Machine Chest Press | `machine-chest-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Dumbbell Bench Press | `dumbbell-bench-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Push-Up | `push-up` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Machine Decline Chest Press | `machine-decline-chest-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Cable Chest Press | `cable-chest-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Single-Arm Cable Chest Press | `single-arm-cable-chest-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Decline Barbell Bench Press | `decline-barbell-bench-press` | Chest | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first. The upper arms come together in front of the chest; the elbow only helps. |
| Dumbbell Floor Press | `dumbbell-floor-press` | Chest, Triceps | Horizontal Adduction + Elbow Extension | Horizontal Adduction | ok | Chest listed first (call 7). |

### Close-grip presses and the dips: Elbow Extension (call 3) (4)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Close-Grip Bench Press | `close-grip-bench-press` | Triceps | Elbow Extension + Horizontal Adduction | Elbow Extension | ok | Triceps listed first; your definition. The figure caption already says only this. |
| Barbell Floor Press | `barbell-floor-press` | Triceps, Chest | Elbow Extension + Horizontal Adduction | Elbow Extension | ok | Triceps listed first; the short range on the floor is mostly elbow (call 7). |
| Parallel-Bar Dip | `parallel-bar-dip` | Chest, Triceps | Elbow Extension + Shoulder Flexion | Elbow Extension | ok | Your answer, 2026-12-17: Elbow Extension, like the machine dip (call 3). |
| Machine Seated Dip | `machine-seated-dip` | Triceps | Elbow Extension + Shoulder Flexion | Elbow Extension | ok | Triceps listed first; your definition. |

### Pulldowns, pull-ups, pullovers and the high row: Shoulder Adduction (calls 2 and 10) (11)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Lat Pulldown | `lat-pulldown` | Lats | Shoulder Extension | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |
| Machine High Row | `machine-high-row` | Lats | Shoulder Extension | Shoulder Adduction | ok | Pulled down from above, elbows to the ribs: elbow toward the hip. Not a flat row (call 10). |
| Straight-Arm Cable Pulldown | `straight-arm-cable-pulldown` | Lats | Shoulder Extension | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. The arm stops at your side (call 2). |
| Pull-Ups | `pull-ups` | Lats | Shoulder Adduction + Elbow Flexion | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |
| Chin-Up | `chin-up` | Lats, Biceps | Shoulder Extension + Elbow Flexion | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |
| Neutral-Grip Lat Pulldown | `neutral-grip-lat-pulldown` | Lats | Shoulder Extension + Elbow Flexion | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |
| Reverse-Grip Lat Pulldown | `reverse-grip-lat-pulldown` | Lats | Shoulder Extension + Elbow Flexion | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |
| Machine Pullover | `machine-pullover` | Lats | Shoulder Extension | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats (call 2). |
| Dumbbell Pullover | `dumbbell-pullover` | Lats, Chest | Shoulder Extension | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats (call 2). |
| Half-Kneeling Single-Arm Lat Pulldown | `half-kneeling-single-arm-lat-pulldown` | Lats | Shoulder Adduction + Elbow Flexion | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |
| Plate-Loaded Pulldown | `plate-loaded-pulldown` | Lats | Shoulder Adduction + Elbow Flexion | Shoulder Adduction | ok | Your definition: elbow toward the hip, lats. |

### Rows that list Lats first: Shoulder Extension (call 1) (5)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Seated Row | `seated-row` | Lats | Scapular Retraction | Shoulder Extension | ok | Lats listed first. The elbow travels from in front of you to behind you. |
| T-Bar Row | `t-bar-row` | Lats | Scapular Retraction | Shoulder Extension | ok | Lats listed first. The elbow travels from in front of you to behind you. |
| One-Arm Dumbbell Row | `one-arm-dumbbell-row` | Lats | Shoulder Extension + Scapular Retraction + Elbow Flexion | Shoulder Extension | ok | Lats listed first. The elbow travels from in front of you to behind you. |
| Plate-Loaded Low Row | `plate-loaded-low-row` | Lats, Upper Back | Shoulder Extension + Scapular Retraction + Elbow Flexion | Shoulder Extension | ok | Lats listed first. The elbow travels from in front of you to behind you. |
| Underhand Barbell Row | `underhand-barbell-row` | Lats, Upper Back | Shoulder Extension + Elbow Flexion + Scapular Retraction | Shoulder Extension | ok | Lats listed first. The elbow travels from in front of you to behind you. |

### Rows that list Upper Back first: Scapular Retraction (7)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Inverted Row | `inverted-row` | Upper Back, Lats | Scapular Retraction + Shoulder Extension + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |
| Chest-Supported Dumbbell Row | `chest-supported-dumbbell-row` | Upper Back | Scapular Retraction + Shoulder Extension + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |
| Wide-Grip Seated Cable Row | `wide-grip-seated-cable-row` | Upper Back, Rear Delts | Horizontal Abduction + Scapular Retraction + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |
| Chest-Supported T-Bar Machine Row | `chest-supported-t-bar-machine-row` | Upper Back | Scapular Retraction + Shoulder Extension + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |
| Pendlay Row | `pendlay-row` | Upper Back | Shoulder Extension + Scapular Retraction + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |
| Dumbbell Bent-Over Row | `dumbbell-bent-over-row` | Upper Back, Lats | Shoulder Extension + Scapular Retraction + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |
| Meadows Row | `meadows-row` | Upper Back, Lats | Shoulder Extension + Scapular Retraction + Elbow Flexion | Scapular Retraction | ok | Upper Back listed first. The shoulder blades squeeze together. |

### Rear delt rows: Horizontal Abduction (2)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Barbell Rear Delt Row | `barbell-rear-delt-row` | Rear Delts, Upper Back | Horizontal Abduction + Elbow Flexion | Horizontal Abduction | ok | Rear Delts listed first. The upper arms open out and back at shoulder height. |
| Cable Rear Delt Row | `cable-rear-delt-row` | Rear Delts, Upper Back | Horizontal Abduction + Elbow Flexion | Horizontal Abduction | ok | Rear Delts listed first. The upper arms open out and back at shoulder height. |

### Upright rows and the Y raise: Shoulder Abduction (3)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Cable Upright Row | `cable-upright-row` | Side Delts, Upper Back | Shoulder Abduction + Scapular Elevation + Elbow Flexion | Shoulder Abduction | ok | Side Delts listed first. Elbow away from the hip. |
| Barbell Upright Row | `barbell-upright-row` | Side Delts, Upper Back | Shoulder Abduction + Scapular Elevation + Elbow Flexion | Shoulder Abduction | ok | Side Delts listed first. Elbow away from the hip. |
| Cable Y Raise | `cable-y-raise` | Side Delts, Upper Back | Shoulder Flexion + Shoulder Abduction | Shoulder Abduction | ok | Side Delts listed first. Elbow away from the hip. |

### Everything else (7)

- [x] Approved

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Dumbbell Farmer Carry | `dumbbell-farmer-carry` | Forearms | Finger Flexion + Trunk Anti-Lateral Flexion | Finger Flexion | ok | Forearms is the main muscle: the fingers hold the weight. |
| Clamshell | `clamshell` | Abductors | Hip External Rotation | Hip Abduction | ok | Abductors is the main muscle: the knee lifts away from the other leg (call 8). |
| Glute-Ham Raise | `glute-ham-raise` | Hamstrings | Knee Flexion + Hip Extension | Knee Flexion | ok | Hamstrings listed first. The hips stay straight while the knees bend. |
| Dumbbell Suitcase Carry | `dumbbell-suitcase-carry` | Obliques, Forearms | Trunk Anti-Lateral Flexion + Finger Flexion | Trunk Anti-Lateral Flexion | ok | Obliques listed first: they stop you leaning to one side. |
| Copenhagen Plank | `copenhagen-plank` | Adductors, Obliques | Hip Adduction + Trunk Anti-Lateral Flexion | Hip Adduction | ok | Adductors listed first; your definition. |
| Hanging Knee Raise | `hanging-knee-raise` | Hip Flexors, Abs | Hip Flexion + Trunk Flexion | Hip Flexion | ok | Hip Flexors listed first; the knees come up (call 12). |
| Dumbbell Zottman Curl | `dumbbell-zottman-curl` | Biceps, Forearms | Elbow Flexion + Forearm Supination + Forearm Pronation | Elbow Flexion | ok | Biceps listed first; your definition. The wrist turns stay in the form cues. |

### Titles (4)

- [x] Approved

One misspelling, then three clearer names (call 13). Delete a row to leave that title alone. Ids, addresses and saved workouts stay the same: workouts point at the id.

| Id | Title now | New title | Why |
| --- | --- | --- | --- |
| `tricep-pushdowns` | Tricep Pushdowns | Triceps Pushdown | Misspelled: the muscle is the triceps, and the tag and nine other titles say so. It also drops the plural; Triceps Pushdowns is the smallest fix. |
| `incline-db-press` | Incline DB Press | Incline Dumbbell Press | Not wrong, a clearer name: the only title that shortens dumbbell. Searching "db" still finds it. |
| `cable-kickbacks` | Cable Kickbacks | Cable Glute Kickback | Not wrong, a clearer name: the library also has Cable Triceps Kickback, and the machine one says Glute. |
| `cable-wood-chop` | Cable Wood Chop | Horizontal Cable Wood Chop | Not wrong, a clearer name: the picture and the words show a level pull at shoulder height. A plain wood chop goes diagonally. |

Only uneven, so not in the table: plurals (Barbell Curls, Dumbbell Flyes, Face Pulls, Pull-Ups, Calf Raises, Skullcrushers) beside singulars (Chin-Up, Dumbbell Curl), and titles with no equipment in them (Lateral Raise, Overhead Press, Seated Row, Sumo Squat). Add a row above to change any.

# No change

Listed so all 211 are here. The box matters only if you edit a Proposed cell below.

- [x] Approved

### Hip thrusts, bridges, hinges and kickbacks: Hip Extension (16)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Stiff-Legged Deadlift | `stiff-legged-deadlift` | Hamstrings | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Barbell Hip Thrust | `barbell-hip-thrust` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Romanian Deadlift | `romanian-deadlift` | Hamstrings | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Cable Kickbacks | `cable-kickbacks` | Glutes | Hip Extension | Hip Extension | New: Cable Glute Kickback | Glutes or Hamstrings move the hip. |
| Cable Pull-Through | `cable-pull-through` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Dumbbell Romanian Deadlift | `dumbbell-romanian-deadlift` | Hamstrings, Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Barbell Good Morning | `barbell-good-morning` | Hamstrings, Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Machine Hip Thrust | `machine-hip-thrust` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Bodyweight Glute Bridge | `bodyweight-glute-bridge` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Barbell Glute Bridge | `barbell-glute-bridge` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Smith Machine Hip Thrust | `smith-machine-hip-thrust` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Machine Glute Kickback | `machine-glute-kickback` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Reverse Hyperextension | `reverse-hyperextension` | Glutes, Hamstrings | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Single-Leg Dumbbell Romanian Deadlift | `single-leg-dumbbell-romanian-deadlift` | Hamstrings, Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Smith Machine Romanian Deadlift | `smith-machine-romanian-deadlift` | Hamstrings, Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |
| Dumbbell Hip Thrust | `dumbbell-hip-thrust` | Glutes | Hip Extension | Hip Extension | ok | Glutes or Hamstrings move the hip. |

### Leg extensions: Knee Extension (3)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Leg Extension | `leg-extension` | Quads | Knee Extension | Knee Extension | ok | Quads, your definition. |
| Single-Leg Extension | `single-leg-extension` | Quads | Knee Extension | Knee Extension | ok | Quads, your definition. |
| Standing Cable Knee Extension | `standing-cable-knee-extension` | Quads | Knee Extension | Knee Extension | ok | Quads, your definition. |

### Leg curls: Knee Flexion (7)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Lying Leg Curl | `lying-leg-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |
| Seated Leg Curl | `seated-leg-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |
| Nordic Hamstring Curl | `nordic-hamstring-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |
| Kneeling Machine Leg Curl | `kneeling-machine-leg-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |
| Standing Cable Leg Curl | `standing-cable-leg-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |
| Sliding Leg Curl | `sliding-leg-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |
| Standing Machine Leg Curl | `standing-machine-leg-curl` | Hamstrings | Knee Flexion | Knee Flexion | ok | Hamstrings bend the knee. |

### Hip abduction: Hip Abduction (4)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Hip Abduction Machine | `hip-abduction-machine` | Abductors | Hip Abduction | Hip Abduction | ok | Left blank in your note. Proposed: the leg moves away from the other leg, abductors. |
| Standing Cable Hip Abduction | `standing-cable-hip-abduction` | Abductors | Hip Abduction | Hip Abduction | ok | Left blank in your note. Proposed: the leg moves away from the other leg, abductors. |
| Side-Lying Hip Abduction | `side-lying-hip-abduction` | Abductors | Hip Abduction | Hip Abduction | ok | Left blank in your note. Proposed: the leg moves away from the other leg, abductors. |
| Multi-Hip Machine Abduction | `multi-hip-machine-abduction` | Abductors | Hip Abduction | Hip Abduction | ok | Left blank in your note. Proposed: the leg moves away from the other leg, abductors. |

### Hip adduction: Hip Adduction (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Hip Adduction Machine | `hip-adduction-machine` | Adductors | Hip Adduction | Hip Adduction | ok | Adductors, your definition. |
| Standing Cable Hip Adduction | `standing-cable-hip-adduction` | Adductors | Hip Adduction | Hip Adduction | ok | Adductors, your definition. |

### Hip flexion: Hip Flexion (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Standing Cable Hip Flexion | `standing-cable-hip-flexion` | Hip Flexors | Hip Flexion | Hip Flexion | ok | Hip Flexors lift the knee. |
| Multi-Hip Machine Hip Flexion | `multi-hip-machine-hip-flexion` | Hip Flexors | Hip Flexion | Hip Flexion | ok | Hip Flexors lift the knee. |

### Calf raises: Plantar Flexion (11)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Seated Calf Raise | `seated-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Calf Raises | `calf-raises` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Machine Standing Calf Raise | `machine-standing-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Dumbbell Seated Calf Raise | `dumbbell-seated-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Barbell Standing Calf Raise | `barbell-standing-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Barbell Seated Calf Raise | `barbell-seated-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Machine Donkey Calf Raise | `machine-donkey-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Cable Standing Calf Raise | `cable-standing-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Leg Press Calf Raise | `leg-press-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Smith Machine Calf Raise | `smith-machine-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |
| Dumbbell Single-Leg Calf Raise | `dumbbell-single-leg-calf-raise` | Calves | Plantar Flexion | Plantar Flexion | ok | Not in your note. The heel lifts, calves. |

### Tibialis raises: Dorsiflexion (3)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Wall Tibialis Raise | `wall-tibialis-raise` | Tibialis Anterior | Dorsiflexion | Dorsiflexion | ok | Not in your note. The toes lift, shin. |
| Cable Ankle Dorsiflexion | `cable-ankle-dorsiflexion` | Tibialis Anterior | Dorsiflexion | Dorsiflexion | ok | Not in your note. The toes lift, shin. |
| Machine Tibialis Raise | `machine-tibialis-raise` | Tibialis Anterior | Dorsiflexion | Dorsiflexion | ok | Not in your note. The toes lift, shin. |

### Lateral raises: Shoulder Abduction (3)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Lateral Raise | `lateral-raise` | Side Delts | Shoulder Abduction | Shoulder Abduction | ok | Side Delts, your definition. |
| Single-Arm Cable Lateral Raise | `single-arm-cable-lateral-raise` | Side Delts | Shoulder Abduction | Shoulder Abduction | ok | Side Delts, your definition. |
| Machine Lateral Raise | `machine-lateral-raise` | Side Delts | Shoulder Abduction | Shoulder Abduction | ok | Side Delts, your definition. |

### Front raises: Shoulder Flexion (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Cable Front Raise | `cable-front-raise` | Front Delts | Shoulder Flexion | Shoulder Flexion | ok | Front Delts. The straight arm lifts forward, not out to the side (call 11). |
| Dumbbell Front Raise | `dumbbell-front-raise` | Front Delts | Shoulder Flexion | Shoulder Flexion | ok | Front Delts. The straight arm lifts forward, not out to the side (call 11). |

### The one-arm cable row: Shoulder Extension (1)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Single-Arm Cable Row | `single-arm-cable-row` | Lats | Shoulder Extension | Shoulder Extension | ok | Lats listed first. The elbow travels from in front of you to behind you (call 1). |

### Chest flyes: Horizontal Adduction (5)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Dumbbell Flyes | `dumbbell-flyes` | Chest | Horizontal Adduction | Horizontal Adduction | ok | Not in your note. The arms come together in front of the chest. |
| Pec Deck Fly | `pec-deck-fly` | Chest | Horizontal Adduction | Horizontal Adduction | ok | Not in your note. The arms come together in front of the chest. |
| Standing Cable Fly | `standing-cable-fly` | Chest | Horizontal Adduction | Horizontal Adduction | ok | Not in your note. The arms come together in front of the chest. |
| Incline Dumbbell Fly | `incline-dumbbell-fly` | Upper Chest | Horizontal Adduction | Horizontal Adduction | ok | Not in your note. The arms come together in front of the chest. |
| High-to-Low Cable Fly | `high-to-low-cable-fly` | Chest | Horizontal Adduction | Horizontal Adduction | ok | Not in your note. The arms come together in front of the chest. |

### Rear delt flyes and face pulls: Horizontal Abduction (4)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Face Pulls | `face-pulls` | Rear Delts | Horizontal Abduction | Horizontal Abduction | ok | Not in your note. The arms open out and back, rear delts. |
| Reverse Pec Deck | `reverse-pec-deck` | Rear Delts | Horizontal Abduction | Horizontal Abduction | ok | Not in your note. The arms open out and back, rear delts. |
| Dumbbell Reverse Fly | `dumbbell-reverse-fly` | Rear Delts | Horizontal Abduction | Horizontal Abduction | ok | Not in your note. The arms open out and back, rear delts. |
| Cable Rear Delt Fly | `cable-rear-delt-fly` | Rear Delts | Horizontal Abduction | Horizontal Abduction | ok | Not in your note. The arms open out and back, rear delts. |

### Rows that list Upper Back first: Scapular Retraction (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Chest-Supported Machine Row | `chest-supported-machine-row` | Upper Back | Scapular Retraction | Scapular Retraction | ok | Not in your note. The shoulder blades squeeze together, upper back. |
| Bent-Over Barbell Row | `bent-over-barbell-row` | Upper Back | Scapular Retraction | Scapular Retraction | ok | Not in your note. The shoulder blades squeeze together, upper back. |

### Shrugs: Scapular Elevation (4)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Barbell Shrug | `barbell-shrug` | Upper Back | Scapular Elevation | Scapular Elevation | ok | Not in your note. The shoulders lift, upper back. |
| Cable Shrug | `cable-shrug` | Upper Back | Scapular Elevation | Scapular Elevation | ok | Not in your note. The shoulders lift, upper back. |
| Machine Shrug | `machine-shrug` | Upper Back | Scapular Elevation | Scapular Elevation | ok | Not in your note. The shoulders lift, upper back. |
| Dumbbell Shrug | `dumbbell-shrug` | Upper Back | Scapular Elevation | Scapular Elevation | ok | Not in your note. The shoulders lift, upper back. |

### Curls: Elbow Flexion (14)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Barbell Curls | `barbell-curls` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Machine Preacher Curl | `machine-preacher-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Cable Curl | `cable-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Dumbbell Hammer Curl | `dumbbell-hammer-curl` | Forearms, Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Dumbbell Curl | `dumbbell-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Cable Bayesian Curl | `cable-bayesian-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Rope Hammer Curl | `rope-hammer-curl` | Forearms, Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Reverse Cable Curl | `reverse-cable-curl` | Forearms | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Reverse Barbell Curl | `reverse-barbell-curl` | Forearms | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Barbell Preacher Curl | `barbell-preacher-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Incline Dumbbell Curl | `incline-dumbbell-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Dumbbell Concentration Curl | `dumbbell-concentration-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Dumbbell Preacher Curl | `dumbbell-preacher-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |
| Overhead Cable Curl | `overhead-cable-curl` | Biceps | Elbow Flexion | Elbow Flexion | ok | Biceps or Forearms bend the elbow, your definition. |

### Triceps work: Elbow Extension (11)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Skullcrushers | `skullcrushers` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Tricep Pushdowns | `tricep-pushdowns` | Triceps | Elbow Extension | Elbow Extension | New: Triceps Pushdown | Triceps, your definition. |
| Overhead Cable Triceps Extension | `overhead-cable-triceps-extension` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Dumbbell Overhead Triceps Extension | `dumbbell-overhead-triceps-extension` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Dumbbell Triceps Kickback | `dumbbell-triceps-kickback` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Single-Arm Cable Triceps Pushdown | `single-arm-cable-triceps-pushdown` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Cable Triceps Kickback | `cable-triceps-kickback` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Cross-Body Cable Triceps Extension | `cross-body-cable-triceps-extension` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Machine Overhead Triceps Extension | `machine-overhead-triceps-extension` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Standing Barbell Triceps Extension | `standing-barbell-triceps-extension` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |
| Dumbbell Lying Triceps Extension | `dumbbell-lying-triceps-extension` | Triceps | Elbow Extension | Elbow Extension | ok | Triceps, your definition. |

### Wrist curls: Wrist Flexion (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Barbell Wrist Curl | `barbell-wrist-curl` | Forearms | Wrist Flexion | Wrist Flexion | ok | Not in your note. Forearms, palm side. |
| Cable Wrist Curl | `cable-wrist-curl` | Forearms | Wrist Flexion | Wrist Flexion | ok | Not in your note. Forearms, palm side. |

### Wrist extensions: Wrist Extension (3)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Cable Wrist Extension | `cable-wrist-extension` | Forearms | Wrist Extension | Wrist Extension | ok | Not in your note. Forearms, back of the hand. |
| Dumbbell Wrist Extension | `dumbbell-wrist-extension` | Forearms | Wrist Extension | Wrist Extension | ok | Not in your note. Forearms, back of the hand. |
| Barbell Wrist Extension | `barbell-wrist-extension` | Forearms | Wrist Extension | Wrist Extension | ok | Not in your note. Forearms, back of the hand. |

### Grip: Finger Flexion (1)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Plate-Loaded Gripper | `plate-loaded-gripper` | Forearms | Finger Flexion | Finger Flexion | ok | Not in your note. Forearms close the hand. |

### Crunches: Trunk Flexion (4)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Cable Crunch | `cable-crunch` | Abs | Trunk Flexion | Trunk Flexion | ok | Not in your note. The ribs and pelvis come together, abs. |
| Machine Ab Crunch | `machine-ab-crunch` | Abs | Trunk Flexion | Trunk Flexion | ok | Not in your note. The ribs and pelvis come together, abs. |
| Cable Reverse Crunch | `cable-reverse-crunch` | Abs | Trunk Flexion | Trunk Flexion | ok | Not in your note. The ribs and pelvis come together, abs. |
| Reverse Crunch | `reverse-crunch` | Abs | Trunk Flexion | Trunk Flexion | ok | Not in your note. The ribs and pelvis come together, abs. |

### Planks and rollouts: Trunk Anti-Extension (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Front Plank | `front-plank` | Abs | Trunk Anti-Extension | Trunk Anti-Extension | ok | Not in your note. The abs stop the back arching. |
| Barbell Rollout | `barbell-rollout` | Abs | Trunk Anti-Extension | Trunk Anti-Extension | ok | Not in your note. The abs stop the back arching. |

### Rotations: Trunk Rotation (3)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Cable Wood Chop | `cable-wood-chop` | Obliques | Trunk Rotation | Trunk Rotation | New: Horizontal Cable Wood Chop | Not in your note. Obliques turn the torso. |
| Machine Rotary Torso | `machine-rotary-torso` | Obliques | Trunk Rotation | Trunk Rotation | ok | Not in your note. Obliques turn the torso. |
| Landmine Rotation | `landmine-rotation` | Obliques | Trunk Rotation | Trunk Rotation | ok | Not in your note. Obliques turn the torso. |

### Pallof press: Trunk Anti-Rotation (1)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Cable Pallof Press | `cable-pallof-press` | Obliques | Trunk Anti-Rotation | Trunk Anti-Rotation | ok | Not in your note. Obliques stop the torso turning. |

### Side bends: Trunk Lateral Flexion (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Dumbbell Side Bend | `dumbbell-side-bend` | Obliques | Trunk Lateral Flexion | Trunk Lateral Flexion | ok | Not in your note. Obliques bend the torso sideways. |
| Cable Side Bend | `cable-side-bend` | Obliques | Trunk Lateral Flexion | Trunk Lateral Flexion | ok | Not in your note. Obliques bend the torso sideways. |

### Side plank: Trunk Anti-Lateral Flexion (1)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Side Plank | `side-plank` | Obliques | Trunk Anti-Lateral Flexion | Trunk Anti-Lateral Flexion | ok | Not in your note. Obliques stop the torso dropping. |

### Back extensions: Trunk Extension (2)

| Exercise | Id | Primary muscles | Now | Proposed | Title | Reason |
| --- | --- | --- | --- | --- | --- | --- |
| Machine Back Extension | `machine-back-extension` | Lower Back | Trunk Extension | Trunk Extension | ok | Not in your note. Lower Back straightens the spine. |
| Prone Trunk Extension | `prone-trunk-extension` | Lower Back | Trunk Extension | Trunk Extension | ok | Not in your note. Lower Back straightens the spine. |

# How many exercises each filter has

| Joint action | Now | After |
| --- | --- | --- |
| Dorsiflexion | 3 | 3 |
| Elbow Extension | 34 | 15 |
| Elbow Flexion | 35 | 15 |
| Finger Flexion | 3 | 2 |
| Forearm Pronation | 1 | 0 |
| Forearm Supination | 1 | 0 |
| Hip Abduction | 4 | 5 |
| Hip Adduction | 6 | 3 |
| Hip Extension | 53 | 23 |
| Hip External Rotation | 1 | 0 |
| Hip Flexion | 3 | 3 |
| Horizontal Abduction | 7 | 6 |
| Horizontal Adduction | 21 | 14 |
| Knee Extension | 39 | 31 |
| Knee Flexion | 8 | 8 |
| Plantar Flexion | 12 | 11 |
| Scapular Elevation | 7 | 4 |
| Scapular Retraction | 14 | 9 |
| Shoulder Abduction | 8 | 13 |
| Shoulder Adduction | 3 | 11 |
| Shoulder Extension | 18 | 6 |
| Shoulder Flexion | 14 | 8 |
| Trunk Anti-Extension | 2 | 2 |
| Trunk Anti-Lateral Flexion | 4 | 2 |
| Trunk Anti-Rotation | 1 | 1 |
| Trunk Extension | 2 | 2 |
| Trunk Flexion | 5 | 4 |
| Trunk Lateral Flexion | 2 | 2 |
| Trunk Rotation | 3 | 3 |
| Wrist Extension | 3 | 3 |
| Wrist Flexion | 2 | 2 |

The two retired pages, Assisted Dip and Assisted Pull-Up, are not in the library or in this table. Their pages use the new layout and keep their old actions.
