# Workflow Case Transitions

The workflow uses the supplied Case Transitions WebGL engine with a native DOM host. `vendor/case-transitions/` retains the archive bytes; `scripts/build-workflow-cases.mjs` applies explicit integration patches and produces `public/js/workflow-case-engine.js`. SLIDER/OPEN/CASE parameter objects remain original. `src/workflow/shaders.ts` explicitly disables hover bulge and brightness dither, removes Z-axis rotation and back faces, bounds curved depth, and adds a flat-surface handover for expansion. Digest tests distinguish these approved changes from the preserved archive.

## Scroll and rendering

- A 480vh document track contains a 100vh sticky stage. Native wheel/touch update `targetProgress`, never the rendered position. Original frame-normalized 0.1 damping computes output and velocity. No React, GSAP, Lenis or second scrolling engine is added.
- First entrance calls original `playEntry`: 1800ms, exponential easing, 129px start. Responsive rebuilds retain the entered state.
- After 100ms without input, the native adapter rounds the target to the nearest real project. Damping settles it; the browser offset is synchronized inside the sticky interval. Centered progress, velocity and bending reach exactly zero.
- Desktop planes are 440×540 CSS pixels. A host model matrix keeps the folded path in the viewport. Original cylindrical bend equations remain; post-entry curve strength is multiplied by 0.65. Grayscale follows distance from center and reaches zero at rest. Each card has one front mesh. The shader bounds local Z to ±0.2; adjacent model depth bands are 0.55 apart so moving surfaces stay separate.
- Stationary cards have zero mouse Z displacement, ripple and scale bulge. Hover only lights a separate CSS border, leaving texture pixels unchanged.
- Real panels are rasterized at up to 2× resolution. Text-motion pseudo-elements are flattened to source text; transient focus paint is excluded. Picking replaces link ID rectangles instead of alpha-blending IDs over the full-card hit target, and spaces alpha codes to tolerate WebKit's one-byte sampling quantization. Title, current node, six stage links and blank card space are clickable.
- Progress is `(currentIndex + 1) / 6`, including a visible 1/6 at stage one.
- Reduced motion and lost WebGL context expose semantic cards in normal document flow. Keyboard focus exposes the selected semantic card and links. Hidden/offscreen rendering pauses; textures and listeners are released on disposal.

## Expanded project stage

`workflow-case-stage.js` replaces the React shell. Original engine Track machinery drives the native branch of `startOpenTimeline` (OPEN.zoomMs, 1000ms, easeInOutExpo) and `beginHeaderClose` (OPEN.closeMs, 1500ms, easeOutExpo). The selected WebGL plane scales from its portrait rectangle to a centered stage; other planes stay hidden until close completes. A lifted texture omits title/stage lettering while those live elements FLIP to the expanded header, preventing duplicate glyphs.

A native modal dialog supplies focus containment, Esc handling and ordinary overflow scrolling. The circular scroll dial transforms into the close control. Closing restores the same project, browser scroll position and trigger focus. Reduced motion opens/closes immediately. NXT PROJ follows the existing project order.

`workflow-case-content.js` reads the workspace model: owner, actor, state, description, six stages, referenced input versions, output versions and handoffs. Preview/download reuse existing handlers and exact file/version identifiers. No project data or backend operations are introduced. The detail-inspector bridge intercepts workflow routes only while this host is mounted; other chapters and the static fallback retain their handlers.

## Photos and typography

Base: #100e0c; expanded panel: #17130f; card: deep warm brown-black with a soft upper-right amber light. Cream text and #E87A3D progress/link accents apply to both states. Static seeded card grain does not flicker. The entrance matches the approvals chapter's actual Cosmic Solace/monospace/Chinese typography, including responsive sizes. Expanded controls reuse `mountReferenceTextMotion`; hover changes a fine border/row light without a solid sliding fill.

Every background slot contains exactly one original photo, full viewport width, `object-fit: cover`, with no duplicate blurred layer or background collage. After the 750ms crossfade, only the selected slot has nonzero opacity. Reference 2 and reference 4 appear only in the expanded reference gallery, separately from real project outputs. Reference 4 is presented through a 3:2 horizontal crop of its cabin scene, without stretching or repainting the source.

| Reference | File | Placement |
| --- | --- | --- |
| 1 | ref-01-red-desert.jpg | Card 1 background |
| 2 | ref-02-light-door-native-v4.jpg | Expanded gallery, complete door composition |
| 3 | ref-03-cabin-film.jpg | Card 2 background |
| 4 | ref-04-mars-native.jpg | Expanded gallery, horizontal cabin crop |
| 5 | ref-05-film-portrait.jpg | Card 3 background |
| 6 | ref-06-cabin-portrait.jpg | Card 4 background |
| 7 | ref-07-cabin-backlight.jpg | Card 5 background |
| 8 | ref-08-industrial-door.jpg | Card 6 background |
| 9 | ref-09-desert-back.jpg | Single entrance background |

All nine cleaned derivatives remain under `public/assets/workflow/`; originals are untouched. Photos use their native color and contrast with no CSS tint, blur or sepia. A local text-side vignette supports the entrance copy; a central radial vignette supports the card. Top and bottom edge masks blend scenes into the warm base. The final edge blends to SOURCE BOOK's existing background without changing that chapter.

## Validation

Run source/shader digests, real-content rendering, drawer-history and native-scroll tests. Cloudflare preview acceptance uses 1440×900 Chrome and 390×844 WebKit before merge: stable hover pixels, GPU targets, intermediate opening frames, all six timeline stages, exact-version preview/download, next project, close/return, reduced motion, resize and nine image loads. Physical iPhone/iPad hardware performance is a separate check from WebKit emulation.

Pre-v5 production rollback target: `daba4c13-4ff0-4d23-b444-ff3d87c64b20` (base commit `b588eb22767f82582cdd4df5e800f42daefa5d1e`).
