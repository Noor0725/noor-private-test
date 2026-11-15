# Workflow Case Transitions

The workflow chapter uses the supplied `case-transitions` WebGL renderer and the existing workflow DOM/data. Cards form a finite vertical document column; wheel and touch scrolling stay native. Each existing panel is snapshotted from its DOM and computed styles into a high-resolution texture (up to 2048 px). The published Apple-style typography, spacing, original SVG document icon, blue link, green rounded progress bar and six-column steps are preserved. Only the surrounding carrier, ordinal and chapter atmosphere are added. Picking renders link IDs through the same deformed meshes, so clicks open the existing node inspector.

## Source and integration

`vendor/case-transitions` contains the supplied engine, all shaders, data constants, background looks and SCSS without edits. `scripts/build-workflow-cases.mjs` compiles the production module. All four shader strings and the source digests are checked by `workflow-case-source.test.mjs`. SLIDER/OPEN/CASE animation constants, easing functions, entry (1800 ms / 129 px), curl and hover equations stay in the original source.

The build script injects the native mount boundary: project count from live cards, absolute page position instead of the demo's wheel accumulator, finite bounds instead of infinite wrap, no internal snap (native page position is authoritative), high DPI raster output, measured panel aspect ratio, inactive-card grayscale, GPU link picking, and visibility/context lifecycle. The plane takes the measured panel width while its vertical projection and all bend/timing parameters remain original. The original click-to-open case transition is present in the source but is not bound by the mount. The existing node inspector handles clicks.

A comparison of 15 panel elements at 1440 × 900 and 390 × 844 verified the original computed typography, colors, dimensions and relative positions. WebKit foreignObject corner clipping is restored from the original DOM progress geometry/colors.

The drawing surface is fixed and clipped to the chapter; the chapter and its cards remain in document flow. No horizontal rail, scroll interception, section pin, React mount, new GSAP or second scroll engine is introduced. Reduced motion, keyboard navigation and unavailable WebGL use the semantic DOM cards. The app's other existing animation dependencies and chapters retain their own behavior.

## Assets

`public/assets/workflow/mars-backlight.jpg` is an edited derivative of the user's supplied back-view MV still. OpenAI image editing removed the bottom subtitle and faint bottom-left text, then the result was resized to 1600 px and encoded as JPEG. Prompt: remove only those text regions, preserve the woman from behind, pose, hair, dress, landscape and warm orange lighting. The generative edit can change small image details; it is used as a dim atmosphere layer. `cabin-film.jpeg` is the user's unwatermarked monochrome cabin still, used at very low opacity. References containing creator signatures or Xiaohongshu watermarks are not included.

## Validation

Run `node --test tests/platform/workflow-case-source.test.mjs tests/platform/workflow-drawer-history.test.mjs tests/platform/workflow-drawer-renderer.test.mjs tests/closure/dynamic-scroll.test.mjs` (34 checks). Build with the existing `npm run build:showcase`; the compiled engine is committed and can be regenerated with `node scripts/build-workflow-cases.mjs`.

Local browser checks cover Chrome 1440 × 900 and 390 × 844, WebKit 390 × 844, GPU link picking into the current-node inspector, native vertical scrolling, and reduced motion. WebKit emulation is not a physical iOS device test. Cloudflare preview and production results are recorded in the PR and delivery record.

Initial production rollback target: Pages project `noor-private-test`, deployment `461cfa79-22e2-41c8-90cc-4500e4aafef4`, commit `e18dd01bbeb08e8151c0a3c09b50fee2567ddc76`. Recheck the current production deployment immediately before merging.
