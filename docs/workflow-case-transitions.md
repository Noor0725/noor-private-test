# Workflow Case Transitions

The workflow chapter uses the supplied Case Transitions WebGL engine with a native DOM host. `vendor/case-transitions/` retains the archive bytes; `scripts/build-workflow-cases.mjs` applies explicit integration patches and produces `public/js/workflow-case-engine.js`. All four GLSL strings and SLIDER/OPEN/CASE parameter objects remain unchanged. Source digest tests enforce this boundary.

## Scroll and rendering

- A 480vh document track contains a 100vh sticky stage. Wheel and touch remain native and passive; the chapter adds no scrolling library.
- Track progress updates `targetProgress` through `setProgress`. It never sets the rendered `outputY`. The engine's original 0.1 damping, frame-time normalization and interpolation precision produce the rendered position; its per-frame output delta is exposed as velocity for inspection.
- The first entrance calls the original `playEntry`, with 1800ms duration, exponential easing and 129px entry start. Subsequent responsive rebuilds retain the entered state.
- After 120ms without input, the native-track adapter rounds the target to the nearest real project. Original damping carries the rendered card to that target. The browser offset is synchronized once within the sticky interval, preventing the next gesture from jumping back to the fractional target. The original demo's 600ms snap remains unchanged in vendor data; 120ms is the explicitly requested host behavior.
- Portrait planes are 440×540 CSS pixels at full desktop size. The host model matrix contains the complete folded path within the viewport and shrinks departing cards to zero before hiding them. Shader arc/rotation equations remain original. This viewport-fitting path intentionally differs from the full-screen infinite reference layout.
- The original `grayscale` uniform follows the distance from the centered state and is exactly zero at rest. Hover bulge uses the original mouse damping, 0.2 strength and 0.9 radius on the centered card.
- Actual DOM panels are rasterized at 2× resolution. The real title, stage, progress and six step links come from existing workflow data. A second texture encodes link IDs; GPU picking applies the same deformed mesh and GLSL before invoking the corresponding DOM link.
- Texture snapshots flatten the site's pseudo-element text animation back to its source text and omit transient control focus paint. Live DOM controls retain their accessible names, focus rings and interaction. Regression acceptance includes opening/closing a node, toggling reduced motion off/on, and resizing before visually checking the rebuilt texture's current-node label.
- Reduced-motion preferences and context loss show all semantic cards in normal document flow. Keyboard focus exposes the selected semantic card and its real links. Offscreen and hidden-page rendering pauses; textures and handlers are released on unmount.

## Reference assets

All nine supplied references are stored under `public/assets/workflow/` with explicit names:

| Reference | File | Placement |
| --- | --- | --- |
| 1 | ref-01-red-desert.jpg | Card 1: red watercolor desert |
| 2 | ref-02-light-door.jpg | Entrance overlay and card 2: vertical light door |
| 3 | ref-03-cabin-film.jpg | Card 3: monochrome cabin astronaut |
| 4 | ref-04-mars-scenes.jpg | Card 3 paired Mars scenes |
| 5 | ref-05-film-portrait.jpg | Card 4: monochrome film portrait |
| 6 | ref-06-cabin-portrait.jpg | Card 5 paired warm cabin portrait |
| 7 | ref-07-cabin-backlight.jpg | Card 5 warm backlight |
| 8 | ref-08-industrial-door.jpg | Card 6: industrial door detail |
| 9 | ref-09-desert-back.jpg | Chapter entrance: subtitle-free desert back view |

References 1, 2 and 5–7 were edited with the built-in imagegen tool to remove bottom credits/watermarks; the door's cyan light was changed to warm amber. Reference 9 reuses the previously cleaned supplied MV frame. References 3, 4 and 8 contain no such overlay and are web-encoded from the supplied originals. Originals remain untouched. Prompts requested only the specified crops/cleanup and, for reference 2, warm lighting; generated edits are derivative assets.

Scene layers crossfade with the rendered active project over 750ms. Image layers use 16–18% opacity, warm toning, grain and amber edge light. The six-character entrance phrase uses a self-hosted Ma Shan Zheng handwriting subset, distributed under its included SIL OFL license: https://fonts.google.com/specimen/Ma+Shan+Zheng.

## Validation

Run the source/shader digest tests, workflow drawer renderer/history tests, and native-scroll tests. Browser acceptance additionally covers fractional-position snaps in both directions, all real node links, 1440×900 desktop and 390×844 WebKit, reduced motion, keyboard access, context loss, all nine image loads, hover response and edge containment during motion. Compare against the supplied demo in a synchronized recording. Physical iPhone/iPad performance still requires device hardware; WebKit emulation is reported separately.
