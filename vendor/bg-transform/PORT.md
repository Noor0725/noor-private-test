# Background Transform project chapter port

Source: user attachment `6353c53c6641cc3ac834cd4afc75de3b.zip`, `bg-transform/src/demo/LiamHome.tsx` and `Liam.scss`. Both files remain byte-for-byte copies for review. Reference: https://createmategroup.com/#/bg-transform.

`public/js/project-background-transform.js` ports active-row state, stacked/preloaded backgrounds, scroll/resize band positioning and cleanup to the site's existing DOM renderer. `public/css/project-background-transform.css` retains the source row grid, 13–15px text, spacing, image opacity 0.4s ease, scale(1.045) → scale(1) in 0.85s ease, veil 0.35s, 18px band, band opacity 0.18s, and fade-up 0.7s cubic-bezier(0.22,1,0.36,1).

User-directed adaptations (latest revision supersedes initial port):
- Read the existing `d.projects`/filtered list. Title = name, middle = description, right = category and the original detail action. No attachment demo names or imagery are shipped in the app.
- Restore the production PROJECTS heading markup, Cosmic Solace typography, Chinese heading and intro. List follows the heading in normal flow.
- Idle/restored background is the original project theatre photo. Known photographic project cover paths take precedence; otherwise use `WORKFLOW_BG_POOL` in full-dataset order, stable under filtering. Never infer that an arbitrary image attachment, file URL or previewImage is a photograph. Currently verified photography paths are the existing ten-image pool and original project photo; no schema/data/API change or generated images.
- Replace the original white difference band with blur(14px) saturate(1.15) brightness(1.2) plus white at 12%. Text is white with a subtle shadow, above the band. Preserve the original 18px/0.18s geometry/timing and 0.16 active veil. Hide the band at <=900px; keep photo switching on touch.
- Mouse enter previews; row leave restores. Touch tap toggles, same-item/outside tap restores. Detail navigation remains an explicit link. Escape, focus, cleanup and reduced motion are supported.
- Move project filter/action controls into the existing top chapter menu, reusing its buttons/surface. No standalone filter button. Controls are visible only while the menu's active chapter is projects. Existing delegated filter/search/new-project handlers and permissions remain unchanged.
- Fixed layers are clipped at project chapter edges and cleared/hidden on leaving the chapter or unmounting. Project text opts out of unrelated site-wide text animation. Other chapters and the original detail view remain intact.

Preview evidence: [validation](../../docs/project-background-transform-validation.md). Do not merge PR #15 into `cf-public-showcase` until Ethan explicitly approves.
