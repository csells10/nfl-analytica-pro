# Roadmap — Phase G3: live Matchup Lens integration

- [x] Verify API base against released `/game/<id>/lens-context`; keep or update the single `API_BASE`
- [x] Add `src/lib/matchup-lens-api-types.ts` from the full frozen contract (not only the DET/BUF success shape)
- [x] Add `src/lib/matchup-lens-adapter.ts` with full available-response invariant validation
- [x] Add authenticated fetch + `["matchup-lens-context", gameId]` query (`meta.persist:false`, retry only network/500/504)
- [x] Remove static/preseason runtime path from the production page
- [x] Controlled states: no game, malformed, 400/401/403/404/409/500/504, unavailable, invalid response
- [x] Readiness disclosure (context bar + Lens Explorer/Detail)
- [x] League-context suppression via presentation guards only
- [x] Tests: new adapter + live-page suites; migrate only page-level assertions, record each
- [x] Authenticated DET/BUF acceptance verification — PASS in authenticated Lovable preview (user-held session);
      scored UI rendered, no Matchup Lens console error
- [x] Return 21-item evidence packet; item 19 records adapter 42/42, live-page 13/13, full suite 160/160 (11 files),
      clean typecheck, build OK in 9.9s; nothing published or deployed
- [x] Phase G3 CLOSED — pending independent Phase G4 verification (Christian's decision)
- [x] Remove Run Visibility (nav, route, isolated files, tests); verify + no publish
- [x] Pass 1: simplify header/account navigation and selected-game Matchup Lens journey; verified and saved unpublished version
- [x] Pass 2A: remove Collision destination/view while preserving read-only overview observations
- [x] Pass 2B: remove Technical Map and isolated graph layout
- [x] Pass 3: interaction polish without duplicate chart/tile keyboard stops
- [x] Pass 3C: cohesive Lab header, neutral lens choices, and three-card Overview row
- [x] Pass 3C finishing correction: centered Overview-linked Lab header and status-aware Lab entry labels
- [x] Pass 4: versioned guides and clearer empty states
- [x] Matchup Lab: replace the pulsing skeleton with the quiet matchup reveal and verify both entry paths
- [x] Pass 4 finish: contextual Matchup Lab Help and Matchup Briefing Game Details transition
- [x] Pass 5: preserve the Matchups date context (fromDate navigation parameter)
- [ ] Pass 5: complete verification and bookmark unpublished release candidate
- [x] Refine the Matchups-to-Game-Details transition with the restrained handoff, progress rail, reduced-motion treatment, and dated return reveal
- [x] Stabilize the Matchup Briefing chevron, connected rail, stage icons, and sub-420px layout

## Matchup Briefing rail alignment
- [x] Separate the stationary vertical-centering wrapper from the horizontally animated signal carrier.
- [x] Verify rail/node/signal alignment through the animation at desktop, 375px, and 320px.
- [x] Run focused and full verification.

## Simplify Matchup Briefing progress rail
- [x] Remove permanent station nodes and keep one continuous rail with one signal.
- [x] Separate vertical centering, horizontal travel, and dot scale/color animation.
- [x] Verify desktop, 375px, 320px, themes, reduced motion, tests, types, and build.

- [x] Matchups initialization: neutral picker label during discovery, manual-pick race fix, partial-failure notices, updated help copy
- [x] Branded email contact points: request-access mailto on sign-in screen, Help & feedback mailto in account menu
- [x] Login card: consolidate contact block into "Access by invitation. Request access" plus copyable address
- [x] Matchups: game row and Matchup Lab action as real links (new-tab support)
- [x] Descriptive tab titles (Game Details + Lab) and fresh-tab Matchup Briefing context recovered from the game ID
- [x] Admin 2026 Historical Preview (season → week → game) from the frozen export, behind the report switcher on /admin/claim-health; unpublished

## 2026 Historical Preview: season-performance revision
- [x] Reporting module: area summaries, ranking, weekly results, lowest-week count, claims held by pick outcome, saved-pregame counts, area links
- [x] Season page: pick record first, four selectable areas, week list, collapsed Pick details and Data details
- [x] Area carried through season → week → game → back; week overall rate and selected-area rate labelled separately
- [x] Game page: score, pick, areas first; claims behind "View supporting claims"
- [x] Tests for every agreed figure and back navigation; type check and build
- [x] Review screenshots: desktop and mobile season + Disruption and Turnovers, plus phone-height first screen before and after tapping the area

## 2026 Claim Health: live dev API connection (draft only)
- [x] Season endpoint client and per-scope query hooks against the fixed dev candidate origin, kept out of the persisted cache
- [x] Season, week and game screens render the server's figures; frozen export and its counting code removed
- [x] Loading, empty, 401, 403, 404 and retryable error states; pending results in grey; capture time in Eastern time
- [x] Tests with mocked signed-in responses for the DAL@SEA and MIN@NE checkpoints; layout screenshots
- [ ] Live signed-in request against the dev candidate — needs Christian's admin session in the draft preview

## 2026 Claim Health: Overview and Claim Trends layout (draft only)
- [x] Two linkable views (`view=trends`); bare area links open Claim Trends
- [x] Overview: scoreboard strip with pick provenance, Weeks lead, Evidence coverage sidebar
- [x] Claim Trends: one aligned table, ranges once, inset selected-area panel with period share bars and weekly history
- [x] Tests, type check, build, mocked desktop/phone checks
- [ ] Signed-in dev preview (needs Christian's admin session; Google sign-in cannot be completed here): Claim Trends → Disruption and Turnovers bars vs counts, week link and return keeps the area

## 2026 Claim Health: plain wording and colour polish (draft only)
- [x] What changed? leads with a plain summary using the exact earlier and later percentages
- [x] "How the claims were graded" bars: period labels with graded-claim counts, defined legend, teal / amber / blue outcomes
- [x] Overview: "Trend to watch" linking to the area on Claim Trends; colour cue on evidence coverage
- [x] Tests, type check, build, mocked desktop/375px checks in both themes (signed-in dev preview still needs Christian's admin session)

# 2026 Claim Trends: compare weeks (draft only)

- [x] Resolve comparison: latest / held one week / historical / custom / provisional, blocker named
- [x] Compare weeks control with Change weeks, preview, Apply, Reset to latest; custom address kept through week and game
- [x] Selected area: takeaway, weekly timeline with gaps (no report data / pending / no claims), Grade breakdown, week-by-week figures, season to date
- [x] Overview cards carry "Historical comparison"
- [x] Tests, type check, build, 375px and desktop check
- [x] Last Meeting draft: use the isolated development API on this draft's preview host only (incl. /me), separate saved-data version, mocked routing tests
- [ ] Last Meeting draft: authenticated live validation (20251207_NO@TB positive, 20251005_DEN@PHI null) — waits on Christian's review

## Last Meeting visual refinement (isolated draft)
- [x] Compact date/link disclosure and subtly recessed, clearly interactive surface; preserve all routing and placement
- [x] Mocked regressions (89/89), full suite (342 passed; same 9 baseline continuity failures), type/build OK; blocked-network strip fixture at 1280/375/320px in light/dark themes
- [ ] Owner review — no accept, merge, publish or deploy

## Last Meeting production cleanup (isolated draft)
- [x] Pre-change full-suite baseline (mocked network, two workers): 342 passed, 9 failed, all in `matchup-lens-continuity`
- [x] `src/lib/api-origin.ts` keeps only the production origin and exported `v2-calibration` cache version
- [x] `API_BASE` and the saved-data version use those constants directly
- [x] Production-only origin and request tests, sign-in gate checks, saved-data restore tests (20 tests)
- [x] AGENTS.md rule replaced
- [x] Focused tests 151/151; post-change full suite 345 passed with the same 9 continuity failures; type check and build clean; no retired development value in app source or built files
- [ ] Not done: visual review and real signed-in check (no production historical games opened by design)
- [ ] Owner review — no accept, merge, publish or deploy
