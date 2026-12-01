# Interface critique and refinement

Reviewed November 21, 2026. Scope: the current 47-profile exercise reference, its shared anatomy/history interactions, and the product vision board. This does not rate the completeness of a future workout logging product.

## Assessment

The original interface had a strong anatomy concept and consistent dark palette, but mobile discovery was buried under filters, some controls and labels were small, and layout/navigation rules needed a clearer shared foundation. The weighted design assessment improved from **73 to 91.5 out of 100** after the changes below. These are reviewer judgments against the user's 90-point target, not certification of accessibility, anatomy or production readiness.

| Dimension | Weight | Before | After | Basis |
| --- | ---: | ---: | ---: | --- |
| Usability | 25 | 17 | 22.5 | Results first on mobile, clear filter controls, larger anatomy when stacked |
| Visual clarity | 25 | 19 | 23 | Legible labels, consistent controls/surfaces, action captions clear of artwork |
| Accessibility | 20 | 14 | 18 | Skip navigation, focus recovery, keyboard anatomy, 44px standard controls |
| Consistency | 15 | 12 | 14 | Shared brand navigation, tags, figure alignment and component tokens |
| Maintainability | 15 | 11 | 14 | Documented patterns and stronger catalog/profile checks without added dependencies |

Every dimension meets at least 90% of its available points within this review scope. Real-device, assistive-technology and muscle-placement work remains explicitly open rather than being treated as passed.

## Changes made

- Mobile catalog filters previously occupied about 1,018px at a 320px viewport, putting the first result at approximately 1,262px. Filters now start collapsed on phones, with an explicit toggle, active-filter count and clear action. Grouped filters remain visible on desktop. Primary-only tag links and either-role sidebar matching remain distinct.
- Increased core labels, tags, muscle tooltip text and history controls. Standard controls are at least 44px high. Introduced shared spacing, radius, color, label and button tokens. The existing role and group colors remain intact.
- Moved action captions above the visible movement artwork. Incline DB Press previously placed its action label over the head. Figures remain unframed and retain their image-specific alignment values.
- Set a 280px minimum anatomy height when figures are stacked. Leg Press previously reduced its anatomy to about 170px at 320px because the wide movement illustration controlled both figure sizes. Desktop figures keep matching heights and baselines.
- Brand links on all profiles now return to the library. All 48 catalog/profile pages have skip links and a focusable main landmark. Clearing filters restores focus to a useful visible control or heading.
- The structural verifier now discovers the catalog count and checks profile/card tag links, text, roles and ordering, as well as skip navigation. It checks the planning HTML/CSS/JS references too. It retains the existing asset, syntax, frame, script-order and JSON checks.
- Added a separate interactive vision board and design-system notes. Future logging, routines, storage, backup and offline features are proposals. They were not implemented as part of this polish pass.

## Browser checks

- **235 profile/width checks:** all 47 profiles at 320, 375, 430, 768 and 1280 CSS pixels. No horizontal overflow, missing turntable frame sets or broken movement/turntable images were reported. Desktop figure-container heights and baselines match. Final stacked anatomy is at least 280px tall at the phone widths.
- **47 keyboard anatomy checks:** cycle through all eight angles and wrap to the starting angle. Focus a muscle, select it with Enter, confirm one tooltip, then rotate and confirm tooltip dismissal and stage focus restoration.
- **131 movement tooltip checks at 320px:** activate each movement hotspot with the keyboard. Exactly one tooltip is visible and its bounds stay within the page. Escape dismisses it.
- **Selected visual checks:** catalog on phone/desktop, Stiff-Legged Deadlift, Incline DB Press and Leg Press. Checked the label correction and enlarged stacked anatomy. This is not a visual inspection of every muscle at all eight angles.
- **Direct pointer check on the template:** drag changed the frame from Rear left to Front left without opening a tooltip. Direct mouse selection opened one muscle tooltip, and outside interaction dismissed it. This is mouse evidence, not proof of touch behavior.
- **Library flows:** AND filtering, primary-only Glutes links versus either-role sidebar Glutes, breadcrumb truncation, back/forward, clear-focus behavior, zero results, and responsive filter visibility. The direct Glutes link returns two primary-target profiles. Either-role Glutes plus Hip Extension returns six.
- **History:** 24 combinations across the two sample profiles (lb/kg, volume/strength, Week/Month/Year). Observed 7/4/12 table rows as expected. Last-session links opened three square daily set cards. Values-table periods opened workouts, and workouts opened daily sets. A direct chart click opened an empty January period with its empty-state message. No browser error logs appeared during these flows.
- **Vision board:** no horizontal overflow at the same five widths. Horizon buttons update the visible chapter and pressed state. Disclosure controls reveal the proposed decisions.
- **Structural verifier:** passed with 47 profiles and 938 local references, plus JavaScript syntax, synchronized tags, skip links, turntable inputs and script-order checks.

## Open concerns

1. **Anatomical precision:** percentage-based generated overlays require a dedicated per-muscle, per-angle visual review. Geometry and working tooltips do not establish anatomical accuracy. Organizer R02 remains open.
2. **Physical mobile behavior:** iOS Safari, Android hardware, vertical touch scrolling, pinch zoom and nearest-target selection for overlapping touch targets need real-device checks. Organizer R27 captures these.
3. **Assistive technology:** keyboard checks pass, but a full screen reader and accessibility audit has not been completed. R07 and R27 remain open.
4. **Data architecture:** profile/catalog data is still duplicated in HTML. The stronger verifier catches drift, but R18's shared exercise definition is still proposed. Choose stable exercise IDs before adding persistent logs.
5. **Product decisions:** Month currently means four weekly buckets, and strength means the heaviest set with reps breaking ties. These definitions need a decision before real history is introduced. No account, persistent logging, routine builder or backup flow exists yet.

The organizer records the fixed findings, the partial exercise review status, and the open work. Future implementation should start from a named organizer item and reuse `planning/DESIGN_SYSTEM.md` and `AGENTS.md`.
