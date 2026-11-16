# Magazine Timeline source port

Source: user attachment `8cb1cd71073e50a18343838a49890736.zip`, `magazine-timeline/src/timeline/`.
The five source files in this directory are byte-for-byte originals. Their demo data is reference material only and is never imported into the site.

`node scripts/build-activity-timeline.mjs` generates the browser engine from `engine.ts`, extracts the unchanged physics constants from `data.ts` and the unchanged `scrambleTo` function from `TimelineShell.tsx`. The single GSAP numeric wrap call is replaced by its equivalent modulo formula. No runtime dependency is added.

Adaptations: inject real activity count/date labels, use the existing chapter color for canvas, scope the full-screen layout to the activity chapter, use pointer capture for mouse/touch at every width, suppress clicks after drags, scope keyboard/wheel handlers, remove unused audio, clean up listeners/observers, retain position on rerender, and respect reduced motion. The DOM adapter repeats full sets for short lists and retains the original slide/content/media and canvas/labels hierarchy from `TimelineHomeView.tsx`.

`reference-activity.css` starts with the source noise, stage, slides and sticks SCSS compiled to CSS (10px per source rem), scoped to the activity chapter; explicit host overrides follow. Mobile title/date labels remain visible, unlike the attachment's mobile hiding rules. Source noise.png is copied unchanged. Only existing record/bound-version images are rendered; text-only records get a typographic face, and an empty list gets no carousel, noise or ruler. Image clicks use the existing artifact/version page. Text records retain the existing activity detail fields and links.
