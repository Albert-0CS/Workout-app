# The rules-only coach

**The code coach** (built 2026-11-28, off by default) is `coach.js`: pure like `progression.js`, it reads history only through `progression.js` (`sessions`, `nextTargets`, `stall`) and keeps every judgment number in its `settings`.
The owner turns it on with the last question of program setup's step 3 (until it is answered there it shows the stored switch and nothing is written; an answer given there is written when the new program is saved, so setup left halfway changes nothing), or in the **Coach** section of Edit program on the Program page (`program-setup.js`, saved at once), which also has **Export coach log**.
It moved there from Home on 2026-12-03 at the owner's direction; it only acts in program workouts, so there is no switch without a program.
With it on, `planFields` in `workout.js` asks `workoutCoach.advise` at Start, after the break check and the owner's answers.
A target it changes shows its reason on the card with **Use the rule's target instead**, and the coach's table then owns the stall question.
It may add a "Raise the top of the range?" question, which widens the range in the program.
Each exercise saves `targetSource` (`rules`, `coach`, `rule-chosen`, `back-off`) and `backedOff`.
The switch (`workout-optimizer:coach`) and the log (`workout-optimizer:coach-log`, newest 500) are never in a backup.
Every coach save fails quietly, and a draft or finish that doesn't fit drops the oldest coach log records first.
No AI call, key or network code.
That is the owner's decision after 6 to 8 weeks of log.
Spec: Coach Table and Coach Limits in the vault.
Tests: `node tools/test-coach.cjs`.
