# Project context

## Product and current state

Workout Optimizer is a dark-themed exercise library and profile prototype. `library.html` is the catalog; `stiff-legged-deadlift.html` is the Stiff-Legged Deadlift profile, not the catalog homepage. The catalog currently links 47 unique exercise profiles. It supports stackable tag filtering and breadcrumb navigation. Profiles show instructions, interactive muscle anatomy, optional form cues, and exercise history.

The user wanted Claude to share the development load, and explicitly waited for the library rotation work to finish before packaging. No particular follow-up implementation task was assigned in this handoff.

## Latest approved design decisions

The exercise-library chat was checked for the most recent user decisions. The user approved replacing separate front/back diagrams with one rotatable anatomy figure next to the exercise movement illustration. They asked for intentional spacing, equal visual size, a common plane/baseline, and no arrows or visible rotation controls. They then approved applying the preview to the rest of the library. The rollout is complete across 47 linked profiles.

Use the current `stiff-legged-deadlift.html` as the layout template. The two figures use equal columns on wide screens and stack at narrow widths (normally at 520px; wide movement art can stack at 720px). Visible silhouette height, rather than transparent PNG canvas size, determines alignment. Per-profile `--movement-ratio`, `--movement-content`, and `--movement-bottom` values account for transparent padding. Preserve those values when replacing images, or recalculate them from the new artwork.

Keep the same grayscale anatomy model. There are eight discrete turntable views, not a continuous 3D model: five source views plus mirrored quarter/side views. Users drag horizontally, or focus the stage and use left/right arrow keys. Vertical scrolling and pinch zoom remain available. Muscle details show on hover, tap, and keyboard focus; only one tooltip is open across figures. Escape, outside interaction, or rotation dismisses it. Primary muscles are amber; secondary muscles cyan. Individual anatomy names such as Traps and Rhomboids remain on hotspots, while their search tag is Upper Back.

Keep tags above titles: joint action first (purple), primary muscles next, secondary muscles last. Full profile primary tags are orange/amber and secondary tags cyan; catalog muscle tags use sidebar group colors. Use Front Delts, Side Delts, Rear Delts, Lats, and Upper Back as instructed in `AGENTS.md`.

## File map

| Files | Responsibility |
| --- | --- |
| `library.html`, `library.css`, `library.js` | Catalog cards, body-section sidebar, AND filters, ordered breadcrumbs, count and empty states |
| `stiff-legged-deadlift.html` | Stiff-Legged Deadlift template; hand-authored eight-view anatomy with painted highlights |
| Other catalog-linked `*.html` | Exercise-specific tags, form, movement artwork/hotspots, anatomy targets, history inputs |
| `styles.css` | Shared dark theme, header, tags, figures, hotspots, tooltips, responsive base layout |
| `anatomy-rotation.css` | Two-figure sizing/alignment, rotation stage, generated highlights and tooltips |
| `anatomy-turntable.js` | Builds eight views from a muscle atlas and each stage's `data-anatomy-muscles` JSON |
| `anatomy-rotation.js` | Pointer drag, frame switching, keyboard rotation, tooltip reset and click suppression after drag |
| `anatomy.js` | Shared hover/tap/focus selection and tooltip state, closest hit selection for overlapping touch targets |
| `history.js`, `history.css` | Sample/empty history, daily square set cards, trend canvas, values table and workout drill-down |
| `anatomy-model-front.png`, `deadlift-rotation-*.png` | Shared neutral/turntable reference views; preserve them |
| Exercise movement PNGs | Profile art and catalog thumbnails; keep matching dimensions/hotspots |
| `anatomy-rotation-preview.html` | Approved rotation prototype retained for reference |
| `Open Exercise Preview.html` | Older self-contained preview with inline assets; retained, not the current template |
| `exercise.js` | Earlier history implementation, not loaded by the current linked profiles; retained |
| Other PNG variants/previews | Previous/reference art retained for continuity; inventory identifies actual page references |

Deferred profile script order matters: `anatomy-turntable.js`, `anatomy-rotation.js`, `anatomy.js`, then `history.js`. Generated frames must exist before rotation and tooltip handlers initialize. The template has manually defined frames and omits the generator; the other 46 profiles declare target `[name, role]` pairs in `data-anatomy-muscles`. Atlas aliases include Glutes to Gluteus maximus and Lower Back to Erector spinae. Atlas regions are percent-based ellipses, with larger touch regions. Generated highlights use grayscale images and CSS color overlays; verify visual anatomical fit rather than assuming the overlays are precise painted anatomy. The initial frame is front or back depending on which shows more primary targets (back wins ties).

## Filtering behavior

On `stiff-legged-deadlift.html`, the frames are already in the HTML, so `anatomy.js` loads before `anatomy-rotation.js`; this is valid for the static-frame template. The generator-first order above applies to generated profiles.

Cards are the catalog's data source. Their `data-tag` values drive filter choices. `movement-action:` matches the joint action. Direct `muscle-group:` links match primary targets, even when clicked from a secondary tag. Sidebar filters use `any-muscle-group:` and match either role. `secondary-muscle-group:` is also understood internally. Multiple selections match every active filter. Selection order forms the slash-delimited hash breadcrumb; clicking an earlier step removes only later filters. Direct `?tag=...` links work; a hash takes precedence. Old shoulder and traps/rhomboids/back links have compatibility mappings in `library.js`.

## History behavior and limits

History is illustrative, not real logged user data. Stiff-Legged Deadlift has default sample sessions in `history.js`; Barbell Hip Thrust has inline sample JSON. The other 45 profiles explicitly declare empty `history-sample-sessions` arrays. Input shape is `[{"date":"YYYY-MM-DD","sets":[[pounds,reps],...]}]`, expected in chronological order. An explicit empty array is important: omitting it invokes the default sample sessions.

Volume is sum of weight times reps. Strength is the heaviest set with reps breaking equal-weight ties, not estimated one-rep max. Week shows seven daily buckets; Month four weekly buckets; Year twelve monthly buckets, anchored on the last session. Weight units can switch lb/kg. The last-session summary opens its daily sets. Chart periods and the values table open that period's workouts, then a selected workout opens its daily sets. There is no backend, persistent storage, workout-entry flow, authentication, deployment configuration, or dependency manifest in this snapshot.

## Continue carefully

Follow `WORKOUT_LIBRARY_HANDOFF.md` when adding exercises, including synchronizing profile/card tags, image coordinates, and sidebar group definitions for new muscles. Keep all assets local and preserve filenames. Do not introduce a framework migration or invent a feature roadmap without a user request. The original development chat reported automated rotation and alignment checks, but explicitly left live rendering unverified. See `VALIDATION.md` for the exact packaging checks and remaining visual review.
