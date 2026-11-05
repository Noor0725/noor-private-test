# NOOR Business motion reference implementation — 2026-11-05

Implemented in an isolated work copy. Integration base: `0921c55ef43b6a2b2dafbffd19eb32adc9cf195e` on `cf-public-showcase`; the original centered-film signature integration was preserved before the user's subsequent marker/position refinement. No original video, poster, font or image file was edited (89 files compared byte-for-byte with the initial snapshot).

## Reference mapping and actual behavior

| User reference | Implementation | Verification |
| --- | --- | --- |
| 17.45.04, 6.863s | Activity uses four staggered card columns, curved top-to-bottom image reveal (~900ms), upward retraction, stable metadata, complete record/filter/project/version links. Touch uses two columns and visible imagery. | Hover intermediate/full frames, expand/collapse, escaped raw data, all records retained. |
| 17.34.54, 4.753s | Real agent cards unfold from a stack into a fan (~650ms). Selected agent details retain the original agent movie; the personal text workspace entry appears immediately below it. | Desktop fan, all three genuine roles, touch links, video readyState 4, workspace below media, zero horizontal page overflow. |
| 17.33.53, 9.683s | Only the workflow progress section owns a horizontal sticky interval. Original four media DOM nodes move into the six-node track; adjacent artifacts and library remain vertical. | 1440×900 and 1280×800 entry/middle/exit, route deep links, drawer and position restoration, keyboard End to node six, 390×844 native horizontal scrolling, reduced motion. |
| 17.31.05, 4.830s; 17.31.29, 7.067s | Label glyphs roll up on enter and down on leave, left-to-right stagger 20ms, duration 480ms. Icons and emoji remain still; existing outer lighting remains. | 33 fixture checks + 5 real animation checks; button width unchanged at 260.265625px; quick reversal settles correctly. |
| 17.30.45, 5.600s | Settings leaves the vertical stream and is available from the expanded chapter menu. Independent full-screen curved cover enters in 340ms, content reveals in order, reverse content exit precedes a 240ms cover exit. | 1440×900 and 390×844: opening, tabs, Escape/close, focus trap/return, scroll lock, interrupted animations, reduced motion. Integrated tab-switch + close returns exactly to y=9918 and content top=20.1796875. |
| 17.33.33, 7.292s | The specified overview summary is removed. Opening/signature leads directly to projects. Per-line blocks grow left-to-right and clear left-to-right; line stagger 170ms, 380ms fill and 400ms clear. | Entry/mid/completion screenshots. All four masks finish at scaleX=0. No title remains obscured. |

The latest signature request preserves the original bitmap and exact reveal path, centers it on the film, gently widens/flattens the display to 8:5 and fills sparse ink for an oil-marker appearance. Desktop center error <0.001px at 1600×1000; touch center error 0px at 390×844. The film, its transforms, scroll scale and writing order remain unchanged.

## Preserved activity list

`public/js/legacy/night-business-list.js` and `public/css/legacy/night-business-list.css` preserve the prior functional presentation. `#/activity?view=list` invokes it, including filters, three-item preview, remaining-record drawer, expanded records and raw JSON. The default activity page uses the new cards. The original list regression suite runs against this preserved module.

## Tests and build

- Initial baseline: 423 tests, 391 passed, 32 failed.
- Final full suite after navigation regression fixes: 444 tests, 412 passed, the same 32 failures by test name; no newly failing test.
- New reference + stream-route + preserved activity regression set: 33/33 passed.
- Workflow/related behavior set: 39/39 passed; media playback/overlay behavior: 46 passed.
- Settings standalone browser checks: 12 per viewport, both desktop and touch passed.
- Scoped ESLint: zero errors and zero warnings.
- `node scripts/build-showcase.mjs`: passed.
- Existing test expectations were updated only for intentionally changed activity markup, removed settings stream behavior, and the added cleanup lifecycle. Unrelated legacy layout failures and backend fixture failures remain recorded rather than hidden.

## Boundaries of the supplied evidence

The agent reference does not show detail-click behavior, so the site's existing detail navigation and business operations remain. Three real agent roles are shown, rather than fabricating seven cards to match the reference's count. The workflow reference does not show the following section's final transition; the implementation releases back into ordinary vertical flow. Touch and reduced-motion variants are usability adaptations, not claimed as frames shown by the desktop references. Long wrapped prose, timestamps and status text do not receive glyph rolling; concise interactive labels do. System screenshot overlays at the end of several reference movies were excluded from the intended motion.

Local visual evidence is in `output/playwright/`; the research recordings were neither modified nor uploaded. This implementation changes presentation and navigation only; the existing authentication and private text-workspace API remain unchanged.

## Production verification and navigation refinements

The initial implementation was deployed as `690025d992acd01c9d038346b97093fa9aa73838`; Cloudflare reported success and ethansilas.com served content hash `04333adbe6738756401a7b54`. All 40 uploaded file blobs matched the reviewed payload, and all 436 pre-existing blob paths outside that payload remained unchanged.

Production checks verified the activity reveal and legacy list, three-agent fan, original agent film with workspace entry below, 14 hover/lighting checks, seven project-reveal checks, desktop horizontal workflow and vertical neighbors, touch scrolling, and centered desktop/mobile signature. Tests used isolated browser profiles and made no business-data writes.

Real navigation testing found two position-restoration cases: native touch workflow scrolling reset after a drawer rerender; browser Back left an old settings return position for the next opening. Both received narrowly scoped fixes. The workflow now restores native horizontal reading position for the same workflow ID on remount; switching workflows does not inherit it. Leaving settings through chapter navigation clears the stale return position. The added workflow regression passes; the complete local browser settings regression passes 15/15, including Back, scrolling to a new location, reopening and Escape. Mobile settings film playback reached readyState 4 with nonzero dimensions. Evidence is under `output/playwright/online-*`.
