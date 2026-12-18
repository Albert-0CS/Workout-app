# Step D (Library, joint actions): review 1

Written 2026-12-17 by reviewer 1. Focus: use on a phone, the owner's request, the design principles and accessibility. The work reviewed is the uncommitted change in this worktree against `086b697`. No app file was edited.

## How it was checked

Headless Chrome with real touch taps and real Tab presses, at 375 x 812 and 320 x 568, on port 8413. Three copies were compared:

- **today**: this worktree as it is (86 exercises still have two to four joint actions).
- **applied**: a scratch copy with every box in the table ticked and `tools/apply-joint-actions.cjs --apply` run (93 actions and 4 titles changed, 101 files).
- **before**: commit `086b697`, for row and card sizes.

The builder's own check (`d-joint-actions.cjs`) was run again first: 58 of 58 pass on today's data and 58 of 58 on the applied copy. No page error appeared in any run. `tools/verify-project.cjs` stops in both copies at `history.html: missing offline dependency progress-body.css` (`tools/test-offline.cjs:300`), which is step A's; the 8 joint action tests and everything before that line pass.

Scripts, results and pictures are in `/private/tmp/claude-501/s/432179624025/scratchpad/d-rev1` (`r1-*.cjs`, `r1-*.txt`, `shots/`). That folder is temporary.

## What works

- Cards and profiles: muscle tags, then the name, then the teal joint action. Teal on the card is 9.45:1. Every link is 44 px tall. No sideways scroll at either size, and none at 1280 px.
- A tap on the joint action filters; a tap in the middle of the name opens the exercise.
- The library is shorter than before, not longer: the card list at 375 px is 38,138 px before, 36,183 px today, 33,830 px applied. At 320 px: 44,087, 42,797, 38,159.
- Sidebar: the Joint action group is teal, the picked one has a teal wash and border. After the table is applied, picking a second action swaps the first (23 for Hip Extension, not 0).
- Old links: Knee Extension plus Hip Extension reads "Knee Extension → or Hip Extension", 54 exercises. Hip External Rotation opens Hip Abduction (5). Forearm Supination opens Elbow Flexion (15).
- Menu sheet (not checked by anyone before): each joint action is a 44 px link with the name "…, joint action". A real tap opens the library with that filter. Going back returns to the workout with the sheet still open, and a set typed but not logged (95 x 5) was still in the row.
- Filtering while swapping (not checked before): the list keeps its groups ("Same main muscle: 31" for Knee Extension on the applied copy; "37" and "Other exercises: 1" today), the count is spoken ("31 exercises"), focus goes to the filter button, every row has the action, clearing gives all 207 back, picking with the filter on shows "Swap Barbell Power Clean for Barbell Back Squat?", and the filter is gone when the list is opened again. Escape closes it and focus returns to the exercise.
- Keyboard: Tab goes tags, name, joint action. Both have a visible 2 px teal ring.

## Must

### M1. In Add exercise, a tap in the middle of a row filters the list instead of adding the exercise
`workout-sheets.js:349-358` (the filter button in each row), `workout.css:386-396`, `workout.js:1865-1873`.

What happens: the joint action is a 44 px tall button under the name, on top of the row's own button. The point at the centre of the row is on that button in 190 of 211 rows at 375 px and 202 of 211 at 320 px (applied copy; 190 and 211 today). A real tap in the dead centre of "Barbell Box Squat" at 375 px left the list open, filtered to Knee Extension, with nothing added. The band also covers the bottom 7 px of the name. Before this change the whole row added the exercise. This is the screen used mid-workout with one hand.

The owner asked for the tap to filter "on cards and profiles". Add exercise was not in that sentence.

Fix: in Add exercise show the joint action as plain teal words, as the Now box already does (`actionLine`, `workout.js:1256`), and remove the button, `filterPicker` and the filter chip. Typing still filters by joint action: "knee extension" gives 31 rows and "hip ext" 23 on the applied copy. Checked in a scratch copy with CSS only: 0 of 211 row centres filter. If the owner wants the filter kept, it has to sit outside the row's tap area, for example as chips above the list.

## Should

### S1. The joint action's tap area reaches into the name above it, and into the muscle tags below it in the menu sheet
`styles.css:320` (`margin-block: -8px -10px`) and `styles.css:330` (`align-items: center`).

What happens: the 44 px box is centred on an 18 px line and pulled 8 px up and 10 px down.
- Library card: the bottom 7 to 8 px of the name's line belongs to the joint action. A real tap 5 px above the bottom of "Barbell Hip Thrust" (on the base of the letters) opened the Hip Extension filter, not the exercise. Same at both sizes.
- Workout summary: a real tap 4 px above the bottom of the title "Lat Pulldown" opened the filter, not the exercise's history.
- Menu sheet: the top 10 px of the first muscle tags belong to the joint action. A real tap 4 px inside the top of "Lats" opened the Shoulder Adduction filter.
- Keyboard: the focus ring's top edge is drawn through the name (`shots/applied-375-lib-kbd-focus.png`).

Fix, checked in a scratch copy (`shots/fix-375-lib-kbd-focus.png`; card list height and profile layout unchanged to the pixel):
```css
.joint-actions { margin-block: 0 -18px; }
.joint-actions :is(a, button) { align-items: flex-start; padding-top: 5px; }
.joint-actions :is(a, button):focus-visible { outline-offset: 0; }
.sheet-figure .exercise-tags a { position: relative; z-index: 1; }
```
With it, the three taps above open the exercise, the history and the Lats filter. The box then hangs 2 px below the card into the 12 px gap, which is harmless.

### S2. Add exercise shows about half as many exercises per screen
`workout-sheets.js:343-360`, `workout.css:383-398`.

| | Rows on screen, 375 px | List length, 375 px | Rows on screen, 320 px | List length, 320 px |
| --- | --- | --- | --- | --- |
| Before | 8.7 | 13,579 px | 5.5 | 14,471 px |
| Today's data | 4.7 | 24,918 px | 2.7 | 29,475 px |
| Table applied | 5.4 | 21,838 px | 3.2 | 24,742 px |

The owner's complaint in step C was about scrolling a long way. Removing the button (M1) gives 5.8 and 3.5, so most of the height is the row of muscle chips. Fix: keep the row compact. One way: name, then one line "Knee Extension" in teal followed by the main muscles in muted words as before ("Quads · Glutes"), which is about the old 64 px row.

### S3. On today's data, two to four joint actions wrap with 44 px between the lines
`styles.css:316-344`. Gone once the table is applied.

What happens: 45 cards at 375 px and 85 at 320 px wrap; 9 and 20 of them have three or more lines (`shots/now-320-lib-powerclean.png`). The Barbell Power Clean menu sheet at 320 px has four lines and has to scroll. An Add exercise row reaches 229 px at 375 and 306 px at 320.

Fix: release these screens together with the applied table. If the owner approves only some groups, the rest keep this look until they are approved, so say that when asking.

### S4. Four documents still describe the purple tag and the old order
`AGENTS.md:13` and `:103`, `planning/DESIGN_SYSTEM.md:11`, `WORKOUT_LIBRARY_HANDOFF.md:21` and `:30`, `README.md:18`. `verify-project.cjs` now fails a profile built the way `AGENTS.md` says. Step A owns three of the files, so this is for the lead at merge: joint action is the teal line under the name; only muscle tags above the name; no violet.

### S5. No pressed state on the joint action (principles P6 and P9)
`styles.css:686` and `:707` give `.exercise-tags` links a pressed look; `.joint-actions` links and buttons have only hover (`styles.css:345`). Fix: add `.joint-actions :is(a, button)` to both rules (brightness only; a scale would move the dot).

## Could

- **C1. Now box.** The teal joint action is plain words between two teal things that are tappable (the name and "Why this target?"). It reads as a link. Kept as is by ruling 4 below; listed for the owner.
- **C2. Menu sheet alignment.** The joint action's words start at x 101, the muscle tags' words at 112, because the tags have padding with no visible pill on the sheet's background. `workout.css:273-275`.
- **C3. Add exercise wording, if the filter stays.** With only a filter on, the heading says "Search results" and the empty line "No exercises match your search." (`workout-sheets.js:32, 45, 46`). Clearing the filter jumps the list to the top.
- **C4. Screen readers in Add exercise.** A row was one button; it is now a button, a second button and a list of muscles, about six swipes a row. Main and helper muscles differ only by color there and in the Now box. Not tested with VoiceOver.
- **C5. Typed words for the three retired actions find nothing after the table is applied.** "supination" gives 0 in the library and in Add exercise (1 today). The links are redirected (`exercise-catalog.js:20-25`); typed words are not.
- **C6. Assisted Dip and Assisted Pull-Up** keep two actions each after the table is applied. They are retired pages, reachable from old workouts.
- **C7. `workout.css`** has two lines whose only change is the line ending (`.summary-actions .button[hidden]` and a closing brace). Noise in the diff.
- **C8. Profile.** The action is shown twice, under the name and over the picture, both teal. Fine: the second labels the line on the figure.

## Rulings on the builder's decisions

The builder's report was not given to me; these are the decisions visible in the code and the two planning files.

1. **Teal line under the name, a link, 44 px tall by negative margins.** Keep, with S1.
2. **One action each: a second pick in the sidebar swaps; two actions in an old link match either, shown as "or".** Agree.
3. **Old links to retired actions open the nearest one.** Agree.
4. **Now box: plain words, not a link.** Agree. It keeps the box short, as the owner asked on 2026-12-08, and the menu has the link.
5. **Add exercise rows rebuilt like library cards, with a filter button in each row.** Disagree: M1 and S2.
6. **Menu sheet: joint action above the muscle tags, as links to the library.** Agree. The tags were links there before. S1 for the overlap.
7. **Summary: the line under each title.** Agree. S1.
8. **Sidebar group and figure caption in teal, `--purple` removed.** Agree. Nothing else in the app uses it. S4 for the documents.
9. **Data untouched until the table is approved; the script applies ticked groups only.** Agree. On the applied copy all 211 exercises have one action and the first main muscle decides it, apart from the calls the table lists.
10. **Four new exercises drafted, none added.** Agree. `NEW_EXERCISES_2026-12-17.md` was read again after the owner's three answers went in, and it matches them: Recline Curl is a dumbbell exercise and its caption and cues name neither one arm or both nor seated or standing; Single-Arm Lat Pulldown is the seated one; Kelso Shrug is a horizontal shrug, Scapular Retraction, Upper Back as the only main muscle, with a line saying how it differs from the other shrugs. Two things in it are the lead's choice and not the owner's words, both already marked there: the Kelso Shrug is drawn at a seated cable row station and so is listed as cable equipment, and the Recline Curl picture shows one arm, because a picture has to show one pose.

## Decisions worth the owner's attention

1. **Add exercise.** Should a tap on the joint action there filter the list at all? My answer is no (M1). And should each row show muscle chips, at about half as many exercises per screen (S2)?
2. **Release order.** The new screens with today's data look loose on 86 exercises (S3). Approve the table first, or accept that look until it is approved.
3. **Call 1 in the table: rows that list Lats first.** The table recommends Shoulder Extension for 9 exercises. The owner's own words give lats one action, Shoulder Adduction, "elbow toward the hip", which is also the usual cue for a lat row. If the owner prefers that, 4 of the 9 are in the "No change" part and need their Proposed cell edited too.
4. **The other seven calls and the four titles** in `JOINT_ACTIONS_2026-12-17.md`. "Horizontal Cable Wood Chop" and "Incline Dumbbell Press" fit at 320 px.
5. **Teal now means two things:** something to tap, and a joint action. In the Now box and over the profile picture it is a joint action that cannot be tapped.
6. **Three filters disappear** after the table is applied: Hip External Rotation, Forearm Supination, Forearm Pronation. Old links still work; typing the words does not (C5).
7. **New exercises.** The owner's three answers are in. Two picture choices are left for the owner to see before any picture is made: the Kelso Shrug at a seated cable row station (it will then show under Cable in the equipment filter), and the Recline Curl drawn with one arm. The Recline Curl brief does not say seated or standing, so whoever makes the picture will pick one.

## Not checked

- A real iPhone, Safari, or VoiceOver. Everything here is headless Chrome with touch turned on.
- The installed home-screen app, which has no back button. The joint action in the menu sheet and in the summary leaves the workout page; returning was tested only with the browser's back.
- The swap list opened from a stall suggestion (only the Swap exercise button was used).
- Larger text sizes and zoom. Desktop had one look at 1280 px (no overflow, every joint action reachable).
- Offline use and the service worker.
- The table row by row, the apply script's safety, saved data and the unit tests: reviewer 2's part. I only mapped first main muscle to action on the applied copy.
- The new exercise drafts against the TikTok video, which has not been seen. The drafts were read against the owner's written answers only.

## State of this review

Finished. The review stopped once at a usage limit and was resumed; nothing was lost, and only `NEW_EXERCISES_2026-12-17.md` had changed in between (ruling 10 and decision 7 were updated for it). My server on port 8413 is stopped and I left no browser running. The other headless browsers on this Mac belong to other agents and were not touched.
