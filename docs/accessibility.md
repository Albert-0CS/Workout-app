# Accessibility rules

The workout side (logger, library, profiles, Program page and setup, History) was checked against the accessibility tree on 2026-12-03.
Keep these rules: every control has a name that starts with its visible words, and a link repeated on a screen (such as "View exercise guide" on each card) names its exercise;
an arrow in a link's text stays on screen but out of its name (`aria-label` with the words alone, or an `aria-hidden` span such as the summary's chevron);
each screen has one h1;
every field has a label, and the editor's per-set fields add the exercise and set after the visible word in hidden text (`logger-sr`: "Weight, Barbell Back Squat set 1");
a muscle drawn twice on one figure is named and reached by Tab once, its second area touch only (`aria-hidden`, `tabIndex -1`, the press state shown on the named one);
status lines are live regions that stay on the page and speak once (the rest timer counts silently and says "Rest over." once; the picker's count waits for a pause in typing);
focus never falls to the page itself when content is redrawn, a dialog closes or Enter closes the keyboard in a note;
the picker is a modal `<dialog>` (focus inside, Escape closes, focus back to its button), and so are the logger's exercise pop-ups and its own yes-or-no question (an `alertdialog` that opens on Cancel);
at the start of a program day the open exercise's table is brought into view and focus goes to a question's first answer, never to the coach's line;
touch targets are at least 44 px on a phone;
text is at least 4.5:1 (3:1 large) and field outlines (`--field-border`) at least 3:1 on the dark theme;
under reduced motion nothing slides, grows or springs: page moves, sheets and the summary moment become fades of 150 ms at most, or show their still state.
`Workout-app.tools/browser-checks/s-a11y.cjs` checks the main ones for each screen and state and throws on a failure; run it after changing any of these pages.
It cannot replace VoiceOver on the iPhone, and it can't hear whether a message is actually spoken.
