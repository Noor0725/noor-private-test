# Magazine Timeline source port

Source: user attachment `8cb1cd71073e50a18343838a49890736.zip`, `magazine-timeline/src/timeline/`.
The five source files in this directory are byte-for-byte originals. Their demo data is reference material only and is never imported into the site.

The build script extracts the original motion constants, damping function and text scramble into `public/js/activity-timeline-physics.js`. Run `node scripts/build-activity-timeline.mjs` after updating those reference sources.

The NOOR adapter in `public/js/activity-timeline-engine.js` uses one native horizontal scroll track for the actual event cards. Desktop wheel navigation uses the source damping. Touch scrolling uses browser momentum and scroll snap. The ruler projects the full chronological range onto its visible width. Its cursor and the selected dossier both follow the card track's scroll position.
