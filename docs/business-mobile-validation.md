# Business mobile refinement, 2026-11-06

Based on published a718376. Applied the supplied mobile patch with SHA256 aa7ba6a8123cb97abf41d623b6dbb53c1ec276388d2b130abb7518e68e0dc4d6 after an exact baseline comparison and clean apply check. The original source and all 89 assets are retained in a local rollback archive; assets remain byte-identical.

Touch no longer disables the opening scroll clock. Compact composition uses stable viewport units, original uncropped video, a small scale change and no inner zoom; reduced-motion remains respected. Mobile settings centre their existing radio labels. Approval filenames have a separate line; artifact rows retain all five fields. Phone workflows hide artwork and offer all-project and current-project views while retaining scroll position. Reading pages and approval/workflow inspectors inherit their corresponding existing chapter palettes on both desktop and phone.

Actual browser checks exposed two inherited-style conflicts beyond the supplied patch: the current-project row reused an old artwork grid height, and generic button hover darkened the translucent view tabs. Both are corrected within the mobile workflow stylesheet. Current-project rows now measure 69px rather than retaining the artwork space.

Validated in visible Chrome on macOS 27.0.1 and in Chromium and WebKit 26.5 using iPhone 15 emulation. Checked 375/390/430px portrait and 844x390 landscape, opening progress 0 to 1 and scale 1 to .92, video readiness/playback, all six centred settings options, approvals, five artifact fields, both workflow views, dialog return, unchanged all-project X=288, and corresponding project/artifact/library palettes. Both browser engines reported no application JavaScript exceptions. Mac wheel scrolling moved the document and reading background by 400px. Desktop rounded workflow and phone drawer regressions passed.

Production build with complete original assets succeeded. Full suite: 477 tests, 447 pass, 30 existing failures, no newly failing names against the prior published baseline. Changed JavaScript lint: zero errors, one existing unused-variable warning.

No physical iPhone was connected and no iOS Simulator device was available. WebKit phone emulation does not certify Safari toolbar collapse, safe-area behaviour on a physical device, rubber-band scrolling or frame pacing on iPhone hardware. Performance has not been re-certified as stable 120fps. Browser evidence remains local and is not uploaded with source.
