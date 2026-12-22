# Backup, restore and what may be saved

At the foot of Home, `home-data.js` draws **Your data** (**Download backup** and **Restore from file**), hidden in `?preview=sample`.
Weigh-ins are logged on Progress, Body only since 2026-12-09; they stay in `localStorage`, one per date, through `workoutStorage.readBodyweight` / `saveBodyweight` / `removeBodyweight`.
Photos are named as being in "Progress, Body".
A backup (version 2 since 2026-12-03) holds workouts, program, answers, unit and weigh-ins, plus a `nutrition` part with the food log, and never the unfinished workout, a coach key or progress photos (with at least one photo, Your data and the Download message say so; the restore confirm always does).
`workout-storage.js` only passes the `nutrition` part through (`readBackup`; `exportAll` is unchanged and synchronous).
`home-data.js` reads the food part ahead of the tap (when Home opens, comes back into view or into focus, on a back/forward return, and after a restore), so Download makes the file with no wait.
A new read makes the part read before stale at once, so a Download during a read makes the file without food and says the food was still being read; if the food log cannot be read the backup is still made and says it has no food data.
Home's backup reminder counts food too: `nutritionData.foodBackupDue` (any food, meal, entry or measurement saved, or record deleted, after the last backup) joins `workoutStorage.backupReminder`, and the line says "...and you've added or changed data since."
Since 2026-12-05 `backupReminder` also counts a weigh-in added, changed or deleted and a change to the nutrition settings (calorie targets, goal weight, water and step goals, the profile): Download keeps fingerprints of both as the file held them (`backupMarks`, in `workout-optimizer:last-export-marks` with the export's time and a version, `v: 2` since 2026-12-07 when the body-fat goal joined the settings fingerprint, device state and never in a backup), and a different fingerprint later counts.
A file made without the nutrition part covers no setting, so any saved setting counts.
Marks of another version are not used.
Since 2026-12-05 (D108) the marks also keep `food`, the time of the latest backup that held the food part (`workoutStorage.lastFoodExport`), so a file made while the food part was still being read no longer counts the food log as backed up: `foodBackupDue` (given `foodExport`) then says "Your last backup has no nutrition data.
Download a new backup to include it." at once for food changed after that time; a deleted photo's tombstone never counts.
Since 2026-12-07 the marks also keep `foodSettings` (the settings fingerprint of that same backup, `workoutStorage.lastFoodSettings`), so after a backup without the food part `backupReminder` gives the same `no-food` reason at once for settings changed since (or any settings, when no backup held the food part).
A backup made before then has no marks, so a weigh-in dated on or after its day, a targets record made after it or a goal weight set or cleared on or after its day counts instead.
The size line counts the workouts (`localStorage`); the food log is in IndexedDB.
A restore merges: it adds what the browser lacks, deletes nothing, and replaces the program and unit only when asked and no workout is unfinished.
It runs the workout part first, then the food part (`nutritionStorage.restoreNutrition`, one transaction, worked out by `nutritionData.readNutrition` and `mergePlan`), and its message names what was and was not restored, including records the file holds that were deleted here.
A file's tombstone for a record live here is not taken: the live record wins (ruled 2026-12-03; photos too since 2026-12-07, D154: the restore reads the photo ids, never writes photos).
A version 1 file restores as before.
`node tools/test-backup.cjs` and `node tools/test-nutrition.cjs` cover it.

**Restore copies a workout field by field (security pass, 2026-12-18).**
`workout-storage.js` keeps the list of fields a saved workout, exercise and set may hold (`workoutFields`, `exerciseFields`, `setFields`, each with a type and a length) and drops anything else from a file.
**A new field saved with a workout (the logger's finish in `workout.js`, `readTypedSet` in `logger-extras.js`, `updateWorkout` and `editedSets`) must be added to those lists too**, or every restore drops it; `tools/test-backup.cjs` reads the writers and fails when one is missing.
A restore that would leave under 500 KB of the browser's 5 MB is refused before anything is written.
