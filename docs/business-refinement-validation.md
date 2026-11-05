# Business interaction refinement

The opening typography remains visible through the final video frame; only the signature retains its existing exit fade. This continues the independently published opening hotfix.

The workflow introduces original media vertically, then shows a compact project-by-stage matrix without images. Project rows come from the current data. Its scroll path has continuous quarter-circle entry and exit bends, and the next vertical section continues at the right endpoint. Mobile and oversized matrices retain native scrolling. Existing workflow dialogs preserve horizontal position, vertical position and keyboard focus.

The agent photographs unfold only after the foreground Codex card is fully visible. Kimi and DeepSeek remain on the sides. Selecting an exposed card lifts and straightens it; selection stays latched across the moving edge to avoid oscillation. Keyboard focus receives the same selection and touch retains direct navigation. Existing artwork is distinct across the six cards. The requested GENSPARK reading page and its links are retired; its earlier source remains recoverable in the preceding release history.

Activity starts with its original uncropped video, followed by the heading and compact staggered records. The prior three-image introduction is removed. Agents-to-activity covering uses native sticky geometry rather than asynchronous scroll compensation. The legacy activity list remains available at `#/activity?view=list`. The side menu uses translucent smoked glass. Task-entry hover retains its ink color and existing text/light motion.

Validation: production build succeeded; 463 tests ran, with 433 passing and 30 failures already present in the release baseline. There are no new failing test names. Changed JavaScript has zero lint errors and two existing unused-variable warnings. Desktop and phone workflow dialog returns preserve exact X/Y positions. Five remaining agent destinations were opened by exposed-card mouse clicks. Slow and fast synthetic wheel gestures in both directions produced zero measured displacement in the held chapter body. Further evidence remains local, outside the uploaded source.

Performance was measured on an Apple M5 Pro built-in 120 Hz display using visible Chrome 157. The warmed six-second run averaged 119.5 requestAnimationFrame callbacks per second, with a 34.2 ms maximum interval and three estimated missed 120 Hz intervals. A separate cold/concurrent run was slower. This is callback timing, not proof of stable 120 fps presentation. Original video frame rates and media bytes are unchanged.

Reference limits: the latest 2.38-second card recording demonstrates foreground switching and lift/straightening, but no destination page. Existing navigation therefore remains in place. Mobile uses readable paired cards rather than a clipped desktop fan. Reduced-motion preferences remain supported.
