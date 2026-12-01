# Validation at handoff

Packaging date: November 21, 2026 (America/Chicago).

## Checks performed for this package

`node tools/verify-project.cjs` passed:

- 47 unique catalog-linked profiles exist.
- 885 local references resolve across root HTML/CSS/JS (HTML src/href references and literal JavaScript PNG references).
- Root JavaScript and the included Node helper scripts parse successfully.
- Every linked profile has rotation markup, required script order for its generated/static frame mode, and valid anatomy/history JSON where declared.

The generated exercise inventory confirms 46 generated turntables and one hand-authored template; 45 profiles have explicit empty history, one inline sample history, and one uses the default sample history.

The included local server successfully started on 127.0.0.1:8000 and was stopped after the check. An HTTP request smoke check could not run because this environment denied the connection (`EACCES`). Server startup does not establish successful HTTP responses or browser rendering.

The archive is checked entry by entry against the original snapshot's byte lengths and SHA-256 hashes. `FILE_MANIFEST.json` contains the file hashes; the manifest excludes itself. The ZIP contains no ZIP recursion. No app source or original image was modified during packaging; only handoff documents and local helper tools were added.

## Prior development evidence

The final rotation-rollout response in the exercise-library chat reported automated checks for profile links, responsive alignment, rotation, and tooltips, and explicitly stated that live rendering remained unverified. These are prior reported results, not browser checks rerun while packaging. Those earlier ad hoc checks were not committed as a test suite in the original project.

## Recommended visual review before further release

- Open the library over local HTTP; visit several profiles with different image aspect ratios (including Stiff-Legged Deadlift, Hip Thrust, Incline DB Press, and Romanian Deadlift).
- At desktop widths, inspect equal visible figure heights, baseline alignment, balanced spacing, action captions, and tooltip placement. At 320, 375, and 430px, inspect stacking, horizontal overflow, and hotspot placement.
- Drag through all eight angles, tap muscles, hover, focus with Tab, rotate with arrow keys, and dismiss with Escape/outside interaction. Confirm one tooltip at a time and no accidental selection after dragging. Check vertical page scrolling on touch devices.
- Confirm generated overlays fit the intended muscles across views; percentage geometry and silhouette-center checks do not prove anatomical accuracy.
- Test sidebar AND filters, primary-only muscle tag links, joint-action links, breadcrumb truncation, and browser back/forward. For example, sidebar Glutes + Hip Extension includes Stiff-Legged Deadlift and Hip Thrust; direct Glutes excludes Stiff-Legged Deadlift as it lists Glutes as secondary.
- On the two sample-history profiles, check lb/kg, Week/Month/Year, volume/strength, chart/table period drill-down, last-session links, and daily set cards. Confirm the other profiles show empty history.

No deployment, external upload, authentication, or real-workout persistence was performed as part of this handoff. The package is ready for continued development; it is not a claim that every user flow has been visually verified.
