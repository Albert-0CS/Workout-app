# Four new exercises: picture briefs and draft data

Written 2026-12-17 (step D). **None of these is in the library, and none is added until its movement picture exists.** No picture has been made. The drafts follow the one-joint-action rule in `JOINT_ACTIONS_2026-12-17.md`.

## The owner's answers (2026-12-17)

1. **Recline Curl:** dumbbell. The text does not say one arm or both, or seated or standing: the user decides.
2. **Single-Arm Lat Pulldown:** the seated version, as drafted.
3. **Kelso Shrug:** a horizontal shrug that performs scapular retraction for the upper back. Not the incline-bench dumbbell version first drafted.

Still the lead's choice, for the owner to see: the Kelso Shrug is drawn at a seated cable row station, because the pull there is horizontal. The text names no station.

## Data

| Field | Single-Arm Lat Pulldown | JM Press | Recline Curl | Kelso Shrug |
| --- | --- | --- | --- | --- |
| Id and file | `single-arm-lat-pulldown` | `jm-press` | `recline-curl` | `kelso-shrug` |
| Equipment (`equipment.js`) | cable | barbell | dumbbell | cable (lead's choice, from the picture) |
| Joint action | Shoulder Adduction | Elbow Extension | Elbow Flexion | Scapular Retraction |
| Primary | Lats | Triceps | Biceps | Upper Back |
| Secondary | Biceps, Upper Back | Chest, Front Delts | Forearms | none |
| `data-anatomy-muscles` | Lats Primary; Biceps, Rhomboids Secondary | Triceps Primary; Chest, Front Delts Secondary | Biceps Primary; Forearms Secondary | Traps, Rhomboids Primary |
| Picture | `single-arm-lat-pulldown-movement.png` | `jm-press-movement.png` | `recline-curl-movement.png` | `kelso-shrug-movement.png` |

**Single-Arm Lat Pulldown**
- Caption: Sit with your thighs under the pads and one handle overhead. Pull your elbow down toward your hip, then let your arm reach back up under control.
- Cues: Keep your chest up and your hips square to the machine. Start each rep by drawing the shoulder down. Stop when your elbow reaches your side.
- Alt: Rear view of a seated single-arm pulldown, the elbow drawn toward the hip.

**JM Press**
- Caption: Lie on a flat bench with a close grip. Bend your elbows and lower the bar toward your chin or upper chest, then straighten your arms.
- Cues: Set the safeties just below your lowest point. Keep your elbows pointing forward, not out. Start lighter than your close-grip bench press.
- Alt: Side view of a JM press halfway down, the bar above the upper chest and the elbows pointing forward.

**Recline Curl**
- Caption: Set your body in front of a sloped pad, with the upper arm lying back on it. Curl the dumbbell without lifting your upper arm off the pad, then lower it slowly.
- Cues: Keep the whole upper arm on the pad. Keep your shoulder down and back. Lower until your arm is nearly straight.
- Alt: Side view of a recline curl, the upper arm lying on a pad behind the body.
- How it differs: in a preacher curl the pad and your arm are in front of you. In the Incline Dumbbell Curl your back is supported and your arm hangs free. Here the arm itself is supported, behind you.

**Kelso Shrug**
- Caption: A horizontal shrug. With your arms straight in front of you, pull your shoulder blades back and together, then let them glide forward.
- Cues: Keep your elbows straight; this is not a row. Move only your shoulder blades, straight back and not up toward your ears. Pause for a moment at the squeeze.
- Alt: Rear three-quarter view of a Kelso shrug, arms straight out in front and shoulder blades drawn together.
- How it differs: the other shrugs lift the shoulders toward the ears (Scapular Elevation). This one pulls the shoulder blades together (Scapular Retraction).

## Picture briefs

The wording follows the prompts in `exercise-expansion.json`, so the new pictures match the 159 made from it. The rules under "What's needed to do them" in `ANATOMY_REVIEW.md` hold too: amber `#ffb34d` for the main muscle, cyan `#4dc7f5` for a helper, the gray shading still showing through.

Every brief ends with this shared part:

> Scientific exercise-app illustration on true transparent background. Use the SAME bald smooth gray anatomy teaching mannequin style, no distinct face or hair, fitted charcoal shorts, barefoot, anatomically proportional muscles. Neutral gray equipment. Color only the named muscles. One full pose and all necessary equipment, restrained clean alpha, no floor, images in background, text, marks, arrows, sweat, noise or glow.

**N1. `single-arm-lat-pulldown-movement.png`**, about 1200 x 1312
> Rear three-quarter view of a seated single-arm lat pulldown. Both thighs held under the roller pad of a cable pulldown station with a slim weight stack. The right hand holds one D handle, palm turned in, and the right elbow is drawn down toward the right hip. The left hand rests on the left thigh. One taut straight cable runs from the handle up to the overhead pulley. Torso upright, hips square. Amber right latissimus. Cyan right biceps on the front of the upper arm only, and cyan rhomboids between the shoulder blades.

Check: one hand on one handle, thighs under the pad, the cyan not on the back of the arm (the fault in finding A9).

**N2. `jm-press-movement.png`**, about 1312 x 1200
> Side three-quarter view of a JM press on a flat bench inside a rack with safeties, at the lowest point. Lifter lying flat, feet planted. Both hands hold one straight barbell with a close overhand grip, wrists straight. The elbows point forward toward the feet and are bent well past ninety degrees, so the bar sits just above the upper chest and chin and the forearms tip back toward the head. Upper arms about halfway between pointing straight up and lying beside the ribs. Amber triceps on both upper arms. Cyan chest and cyan front delts.

Check: it must not look like a close-grip bench press (bar over the lower chest, forearms upright) or a skullcrusher (upper arms straight up).

**N3. `recline-curl-movement.png`**, about 1200 x 1312.
> Side three-quarter view of a one-arm recline curl. The lifter is in front of a sloped pad, facing away from it, torso upright. The working upper arm extends back and down behind the torso and lies along the pad from armpit to elbow. One dumbbell held palm up, the elbow bent about ninety degrees, the forearm clear of the pad. The other arm rests at the side. Amber working biceps. Cyan working forearm.

Check: the pad is behind the body and under the arm. A pad in front is a preacher curl. The picture has to show one pose, but the text leaves one arm or both, and seated or standing, to the user.

**N4. `kelso-shrug-movement.png`**, about 1200 x 1200
> Rear three-quarter view of a Kelso shrug at a seated cable row station. Lifter sits upright, feet braced, knees slightly bent. Both arms reach straight forward at lower-chest height, elbows completely straight, hands on one close neutral handle. One taut straight horizontal cable runs from the handle to the pulley. The shoulder blades are squeezed together toward the spine, shoulders level and away from the ears. Amber middle trapezius and rhomboids only. Upper trapezius, lats, rear delts and arms stay gray.

Check: elbows straight, since bent elbows make it a row. Shoulders down, since raised shoulders make it an ordinary shrug. The cable is level.

## When a picture is ready

1. Put the PNG in the project folder and run `node tools/make-images.cjs`.
2. Make the profile from `dumbbell-preacher-curl.html` (the same layout) and the library card, with the data above. The tags above the name are muscles only. What the joint action needs is below.
3. Place the muscle hotspots and work out the three `--movement-` values from the picture.
4. Add the name to `equipment.js`, then run `node tools/build-exercise-catalog.cjs`, `node tools/exercise-lock.cjs --update`, `node tools/stamp-offline.cjs` and `node tools/verify-project.cjs`. The exercise count in `README.md` and `CLAUDE.md` goes up.

## What every new exercise needs for its joint action

- **Exactly one joint action.** Once the approved table is applied, `node tools/verify-project.cjs` stops at an exercise with none or with two.
- **The same line right under the name on the card and on the profile**, with the filter's key in lower case and hyphens. Use a name the library already has, so it joins that filter. For the Kelso Shrug:
  - Card, after the `<h2>`: `<p class="joint-actions"><a href="library.html?tag=movement-action:scapular-retraction" data-tag="movement-action:scapular-retraction" aria-label="Scapular Retraction, joint action">Scapular Retraction</a></p>`
  - Profile, after the `<h1>`: the same line without `data-tag`.
- **The same words as the caption of the movement picture:** `<figcaption class="movement-action">Scapular Retraction</figcaption>`.
- **No row in `JOINT_ACTIONS_2026-12-17.md`.** That table covers the first 211 exercises. Add these four after it has been applied: the script refuses to run while the library holds an exercise the table does not list.

# The 24 pictures that still need fixing

Checked 2026-12-17: **none is done.** All 16 paint covers are still in the pages and the three new files of B13 do not exist. The 21 pictures to edit are in the main project folder on this Mac. The briefs are complete and ready in `planning/ANATOMY_REVIEW.md`, under "Artwork to regenerate". What is missing is a choice of who or what makes them: a person with an image editor, or an AI tool used only to repaint a marked area.

| Order | Brief | Pictures | What is wrong |
| --- | --- | --- | --- |
| 1 | B21 | Neutral-Grip Lat Pulldown | Color on the back of one arm. A small code step comes first |
| 2 | B13 | Three new plain views of the rotating figure: rear, rear quarter, side | Light patches show on 210 exercises |
| 3 | B14 | Deadlift rotation: rear, rear quarter, side | Hamstring and glute color |
| 4 | B9 | Romanian Deadlift, Stiff-Legged Deadlift | Lower back and glute color |
| Then | B1 to B6 | Barbell Back Squat, Goblet Squat, Hack Squat, Leg Press, Smith Machine Split Squat, Barbell Hack Squat | Glutes the wrong color, or colored where they can't be seen |
| | B7 | Hip Abduction Machine | The muscle hardly shows |
| | B8 | Lat Pulldown, Pull-Ups, Chest-Supported Machine Row, Machine High Row, Bent-Over Barbell Row | Biceps color on the back of the arm |
| | B11 | Seated Calf Raise | The lever would lift the pad. The largest redraw |
| | B20 | Standing Cable Hip Abduction, Cable Front Raise | Off-tone amber |

That is 21 edits and 3 new files. Six more (B15 to B19) are marked for later.
