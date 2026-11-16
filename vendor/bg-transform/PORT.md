# Background Transform project chapter port

Source: user attachment `6353c53c6641cc3ac834cd4afc75de3b.zip`, `bg-transform/src/demo/LiamHome.tsx` and `Liam.scss`. These two files are copied verbatim here for review. Reference: https://createmategroup.com/#/bg-transform.

`public/css/project-background-transform.css` copies the home, background, veil, band, rows, fade-up and responsive grid rules. Main padding comes from `.bt-main`. All selectors are scoped to `#chapter-projects`; colors inherit NOOR's palette. No React dependency was added to the existing vanilla DOM renderer.

`public/js/project-background-transform.js` ports active-row state, stacked background images, preloading via image elements, 18px band positioning and scroll/resize updates. Original timings: image opacity 0.4s ease; scale(1.045) → scale(1), 0.85s ease; veil 0.35s ease; band opacity 0.18s ease; entrance 0.7s cubic-bezier(0.22,1,0.36,1).

Required adaptations:
- Read the same `d.projects`/filtered list as the existing project view. Title = name, middle column = description, right column = category and existing detail link. No source demo data or imagery is shipped.
- Prefer existing project cover/background, then project image file's current version. Missing/failed images use the existing site image pool, keyed by the project's position in the full dataset (stable when filtered; distinct for the current six projects).
- Original always shows the first background when idle; NOOR restores the original chapter ground instead, as requested.
- Original hides background/band at <=900px or hover:none. Remove that disabling rule and use actual pointer events: touch tap toggles; repeat/outside tap resets; mouse enter/leave previews (reset on each row leave as requested, rather than only leaving the entire original home). Detail navigation stays an explicit separate link. Escape, focus, cleanup and reduced-motion are supported.
- Original is a standalone page. Here fixed layers are clipped at project chapter boundaries and cleared on navigation/unmount so other chapters are unaffected. Heading remains available to chapter navigation, visually hidden only in the new list view. Detail view is preserved. Project text opts out of the site-wide text-motion enhancement, so only the reference animation runs.

Preview acceptance evidence will be recorded in `docs/project-background-transform-validation.md`. Do not merge into `cf-public-showcase` until Ethan explicitly approves.
