# Magazine Timeline source port

Source: user attachment `8cb1cd71073e50a18343838a49890736.zip`, `magazine-timeline/src/timeline/`.
The five source files in this directory are byte-for-byte originals. Their demo data is reference material only and is never imported into the site.

The build script extracts the original motion constants, damping function and text scramble into `public/js/activity-timeline-physics.js`. Run `node scripts/build-activity-timeline.mjs` after updating those reference sources.

The NOOR adapter in `public/js/activity-timeline-engine.js` places the cards, ruler and gutters in one native horizontal scrollport. Touch and horizontal trackpad gestures use browser momentum. Mouse wheel deltas accumulate in pixels with the original damping, and mouse drags use the original desktop gain. The moving scale uses the source tick spacing and subdivisions. A tap selects the event under the tick, and dragging the playhead traverses the full event range. The playhead, active card and dossier all read the same scroll position.
