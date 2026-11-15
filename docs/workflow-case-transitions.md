# Workflow Case Transitions

The workflow uses the supplied Case Transitions WebGL engine with a native DOM host. `vendor/case-transitions/` retains the archive bytes; `scripts/build-workflow-cases.mjs` applies explicit integration patches and produces `public/js/workflow-case-engine.js`. SLIDER/OPEN/CASE parameter objects remain original. `src/workflow/shaders.ts` explicitly disables hover bulge and brightness dither, and adds a flat-surface handover for expansion. Digest tests distinguish these approved changes from the preserved archive.

## Scroll and rendering

- A 480vh document track contains a 100vh sticky stage. Native wheel/touch update `targetProgress`, never the rendered position. Original frame-normalized 0.1 damping computes output and velocity. No React, GSAP, Lenis or second scrolling engine is added.
- First entrance calls original `playEntry`: 1800ms, exponential easing, 129px start. Responsive rebuilds retain the entered state.
- After 120ms without input, the native adapter rounds the target to the nearest real project. Damping settles it; the browser offset is synchronized inside the sticky interval. Centered progress, velocity and bending reach exactly zero.
- Desktop planes are 440×540 CSS pixels. A host model matrix keeps the folded path in the viewport. Original cylindrical bend equations remain; post-entry curve strength is multiplied by 0.65. Grayscale follows distance from center and reaches zero at rest.
- Stationary cards have zero mouse Z displacement, ripple and scale bulge. Hover only lights a separate CSS border, leaving texture pixels unchanged.
- Real panels are rasterized at up to 2× resolution. Text-motion pseudo-elements are flattened to source text; transient focus paint is excluded. Picking replaces link ID rectangles instead of alpha-blending IDs over the full-card hit target, and spaces alpha codes to tolerate WebKit's one-byte sampling quantization. Title, current node, six stage links and blank card space are clickable.
- Progress is `(currentIndex + 1) / 6`, including a visible 1/6 at stage one.
- Reduced motion and lost WebGL context expose semantic cards in normal document flow. Keyboard focus exposes the selected semantic card and links. Hidden/offscreen rendering pauses; textures and listeners are released on disposal.

## Expanded project stage

`workflow-case-stage.js` replaces the React shell. Original engine Track machinery drives the native branch of `startOpenTimeline` (OPEN.zoomMs, 1000ms, easeInOutExpo) and `beginHeaderClose` (OPEN.closeMs, 1500ms, easeOutExpo). The selected WebGL plane scales from its portrait rectangle to a centered stage; other planes stay hidden until close completes. A lifted texture omits title/stage lettering while those live elements FLIP to the expanded header, preventing duplicate glyphs.

A native modal dialog supplies focus containment, Esc handling and ordinary overflow scrolling. The circular scroll dial transforms into the close control. Closing restores the same project, browser scroll position and trigger focus. Reduced motion opens/closes immediately. NXT PROJ follows the existing project order.

`workflow-case-content.js` reads the workspace model: owner, actor, state, description, six stages, referenced input versions, output versions and handoffs. Preview/download reuse existing handlers and exact file/version identifiers. No project data or backend operations are introduced. The detail-inspector bridge intercepts workflow routes only while this host is mounted; other chapters and the static fallback retain their handlers.

## Photos and typography

Base: #0B1016. Text: #DCE8F2. The entrance uses the approvals chapter's Cosmic Solace typeface, monospace eyebrow and system Chinese type. Three framed photos retain their aspect ratios without cropping. Orange #E87A3D is confined to card progress, active node and current-node link.

All nine references remain under `public/assets/workflow/`:

| Reference | File | Placement |
| --- | --- | --- |
| 1 | ref-01-red-desert.jpg | Project 1 watercolor desert |
| 2 | ref-02-light-door-native-v4.jpg | Entrance and project 2 light door |
| 3 | ref-03-cabin-film.jpg | Project 3 cabin astronaut |
| 4 | ref-04-mars-scenes.jpg | Project 3 paired Mars scenes |
| 5 | ref-05-film-portrait.jpg | Project 4 monochrome portrait |
| 6 | ref-06-cabin-portrait.jpg | Project 5 cabin portrait |
| 7 | ref-07-cabin-backlight.jpg | Entrance and project 5 backlight |
| 8 | ref-08-industrial-door.jpg | Project 6 industrial door |
| 9 | ref-09-desert-back.jpg | Entrance desert back view |

Cleaned references are derivative assets; originals are untouched. Reference 2 was re-edited from the supplied original, removing lettering while retaining native cyan/orange lighting and the complete door/people composition. The old warm-toned URL is not overwritten. Other cleaned images retain existing URLs. Photos render at full opacity with no CSS tint, sepia or grain overlay. Scene layers crossfade over 750ms; gradient edge masks merge into the common black base and a small central vignette supports card readability.

## Validation

Run source/shader digests, real-content rendering, drawer-history and native-scroll tests. Cloudflare preview acceptance uses 1440×900 Chrome and 390×844 WebKit before merge: stable hover pixels, GPU targets, intermediate opening frames, all six timeline stages, exact-version preview/download, next project, close/return, reduced motion, resize and nine image loads. Physical iPhone/iPad hardware performance is a separate check from WebKit emulation.

Pre-v4 production rollback target: `27da1156-e1c5-44d1-a46e-150d030b04af` (base commit `814a8423d90e6c03a709b911a29f7ba47cdfce29`).
