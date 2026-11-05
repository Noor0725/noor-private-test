# NOOR Business follow-up — 2026-11-05

Base: `460006a4dd0e5bf6a6839805fceabd34039d7879`, branch `cf-public-showcase`.

## Requested changes

- Projects use the selected original white-crowd still. The original project movie remains in the asset set; neighboring chapter movies are unchanged.
- Opening NOOR type continues following scroll even while the movie controls hold the movie's geometry. The centered real signature keeps its original bitmap, stroke sequence and timing; only its ink filter is thinner.
- Workflow has a separate title, a real project selector and a readable process panel. Once the full panel is visible, a quarter-circle mapping continuously changes vertical motion into horizontal travel. Native touch scrolling, keyboard browsing and drawer return positions remain supported.
- Activity uses smaller four-column cards with a fixed half-card stagger. Mobile uses two columns and clears the stagger for a full-width expanded record. The old functional list remains at `#/activity?view=list`.
- Projects, artifacts and library reading pages share the settings-style curved transition. Existing navigation owns history, scroll and focus; a cancellable visual layer surrounds its commit.
- Content itself opens its destination. Decorative entry arrows have been removed; necessary return/pagination controls and functional upload/filter icons remain.
- Gemini is a reserved central card; Kimi and DeepSeek are reserved side cards. Each of the six cards has different existing imagery. Reserved roles explicitly have no connection or execution controls. Reporting identities are unchanged.
- The lower agent action is “打开个人文字任务”. Agent detail still places that workspace entry below the original movie.
- From agents to activity, outgoing content holds while the next chapter rises over it. Keyboard targets that would be covered temporarily use normal document flow.

## Additional recording evidence

The 2.543-second chapter recording was inspected across all 149 decoded frames, plus a 30fps contact sequence. It shows a straight, bottom-to-top cover over a stationary outgoing composition. It does not show a curved page mask, a crossfade or a timed click transition. The implementation therefore maps this to native scrolling only, separate from reading-page navigation.

The 4.655-second bug recording was inspected across all 262 decoded frames. It shows the approvals inspector opening and closing as a narrow centered panel. The final system screenshot-selection overlay is outside the website. The corresponding code conflict was identified: the generic dialog animation added `noor-snap-dialog` after the inspector had received `noor-inspector`, overriding its sidebar layout. Generic dialogs keep their centered presentation; inspectors now retain their own layout class.

The screenshots support an independent workflow title followed by a vertically entering process panel. They do not establish a requirement to squeeze all six long node descriptions into one viewport. Each visible node remains readable while horizontal progress reveals the rest.

## Preservation and review

All 89 original image, movie and font files were compared against the original local baseline and are byte-for-byte unchanged. The activity-list copy is unchanged. Source backups were created before each work area was modified. Reference recordings and screenshots are local review evidence and are not publication assets.

Local browser evidence is under `output/playwright/`; detailed task records and backups are outside the source tree under `business-followup-reference/` and `project-frame-reference/`. Final build/test results follow; publication is not claimed until the remote deployment is verified.

## Integrated validation

- Full existing test command: 456 tests, 425 passed, 31 pre-existing failures, no newly failing test compared with the deployed baseline. The prior role-only-card assertion now passes with the presentation/reporting distinction covered.
- Changed JavaScript/modules: ESLint has zero errors (19 unused-variable warnings). Whole-repository lint still reports two unchanged test-fixture errors in scroll-geometry and xdr-surface-light.
- Showcase build succeeds. Additional showcase checks are 4/5; the remaining old literal-string assertion also fails against the preserved deployed build, whose dynamic/static selection expression is identical.
- Workflow: 43/43 targeted tests; desktop 1440×900 and 1280×800, touch 390×844, continuous entry and immediate vertical release, real project switching, and drawer returns checked. Horizontal/vertical reading positions are retained at the last node and midway through the turn.
- Reading-page transitions: 15/15 real-browser checks, including multi-level library, rapid Back/Forward cancellation, reduced motion and mobile. Related navigation/inspector tests: 32/32.
- Inspector fix: 7/7 final browser checks. At 1440×900 the approvals inspector is x760/y0/680×900, replacing the conflicting centered x420/y24/600×852 layout. Rapid open/Escape loops preserve scroll/focus without remaining mask, animations or lock. Mobile approvals is 390×844 with no horizontal overflow. The workflow inspector retains its original 740×868 layout.
- Entry controls: 16/16 isolated interaction checks for whole-content clicking, Tab/Enter, Space disclosure, routes and mobile layout; real application reading-page routes were also exercised in the transition checks.
- Agent cards: 13 targeted tests; distinct images, reserved-role route privacy, image-area clicks, return navigation, desktop and mobile checked. Before the chapter cover begins, the text-task entry is fully visible and hit-testable.
- Chapter cover: all five desktop samples hold the outgoing body at the same Y while activity advances through one viewport; reverse scrolling and mobile pass. Upstream project expansion and Tab/Shift+Tab visibility were separately checked after correcting cached boundary and focus-frame timing.
- Activity: approximately 259×260px cards at 1600×1000; touch expansion of the third and fifth mobile cards has no overlap. Old list, reduced motion and keyboard operation remain available.

All reported browser passes used isolated sessions. No business records were written during validation.

Final showcase content hash: `69376fcb5ac329f2dc72ea77`. Workflow project-list wheel chaining was checked after its vertical overscroll behavior was corrected: a 180px wheel scroll advances the main document 180px when the list has no overflow.
