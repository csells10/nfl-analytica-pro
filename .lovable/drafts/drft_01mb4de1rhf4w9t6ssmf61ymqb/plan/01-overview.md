# Last Meeting visual refinement

## Goal and scope

Refine only the existing Last Meeting strip in this isolated draft. Keep the collapsed summary and its footprint; replace the expanded scoreboard with one compact date-and-navigation row. No implementation begins until this plan is approved.

No acceptance, merge, publication, deployment, database changes, live authenticated testing, or Checkpoint 4 work. Preserve Firebase, API contracts and routing, saved-data versions, production configuration, historical lookup, and all other matchup content.

## Confirmed current implementation

- `src/pages/Matchup.tsx:194–276` contains the reusable `LastMeetingStrip`, using the existing Radix Collapsible primitive. It starts closed, has a separate button and internal navigation link, and currently expands to a date, two logo/away-home/score rows, and a link.
- The collapsed summary already keeps the historical score together and allows surrounding text to wrap. It uses a teal history icon, neutral score text, and focus-visible rings.
- `MatchupContent` validates the optional record before rendering, creates no wrapper when invalid or absent, and keys the strip by the current game ID to reset expansion on navigation (`1561–1567`). Its two placement branches are already under header actions when no current score is available, or immediately after Final Score when one is available (`1703–1719`). These branches will remain unchanged.
- `src/test/last-meeting.test.tsx` covers collapsed content, expansion/link, team orientation/logos, zero/tie, placement, navigation reset, missing/null/invalid records, and structural wrapping. It mocks game data, authentication and permission checks, and asserts no fetch calls.
- `src/index.css` provides light/dark background, muted, border, primary, foreground and ring tokens. No new palette is needed.
- The brief reports five historical destination checks as validated. This planning pass has not independently rerun those live checks.

## Visual decisions

### Collapsed summary: preserve

Keep the existing history icon, “Last Meeting —”, bold tabular `TB 23–3 NO` score and disclosure chevron. Preserve existing trigger padding, typography, full-width click area and default-closed behavior for every game status. Keep the score on one unbroken line, while the label may wrap on narrow screens.

### Surface: embedded rather than raised

Replace the primary-tinted raised-looking surface with a restrained neutral recessed treatment: a muted neutral surface in light mode and the background token in dark mode, a thin border, the existing small primary left accent, and a very shallow theme-appropriate inset shadow. Use only existing semantic color tokens; no gradients, glow, winner colors or new design tokens.

Keep teal limited to the history icon, left accent and View game link. Keep score text at normal foreground contrast and labels/date at readable muted contrast. Mouse hover may gently change the trigger surface, but only keyboard focus should show the prominent focus ring.

### Expanded disclosure: date and link only

```text
History  Last Meeting — TB 23–3 NO                    chevron
───────────────────────────────────────────────────────────
Calendar  Oct 26, 2025                         View game ›
```

Remove only the expanded logos, enlarged scores, away/home labels and two scoreboard rows. The collapsed score stays visible when expanded; do not repeat it below.

Add a subtle internal divider and a small decorative calendar icon beside the existing formatted date. Keep the semantic `time` element and its original machine-readable date. Use a small right chevron beside “View game”, not an external-link arrow.

On desktop, use one flex row with date left and link right. Target roughly 48px of additional height, including the divider, with a minimum 44px navigation touch target. On mobile, allow natural wrapping and additional height rather than clipping or forcing the desktop height; keep the date group and link readable and avoid horizontal overflow.

## Implementation order

1. Adjust only `LastMeetingStrip` in `src/pages/Matchup.tsx`: surface classes, compact expanded layout, and required calendar/right-chevron imports. Remove its now-unused scoreboard-row helper. Keep registry lookup for the existing descriptive link name, original historical URL/date, validation, route key, state handling, and placement untouched.
2. Prefer existing Tailwind utilities and semantic token-based shadow styling. Touch `src/index.css` only if a small local reusable inset-surface class is necessary; do not alter theme values or shared components.
3. Update only visual expectations in `src/test/last-meeting.test.tsx`. Replace the expanded-logo/scoreboard test with coverage that orientation remains correct in the summary and meaningful link label, and that the expanded details contain only the historical date and navigation, with no duplicate scoreboard or logos. Keep every unaffected behavioral test.
4. Verify the result using mocked fixtures with external network dependencies blocked. Do not sign in or request either live API. No public fixture route or production development toggle.
5. Report changed files, actual checks and results, screenshots if available, and limitations. Stop with the draft unmerged and unpublished.

## Verification

- Positive fixture: current `20251207_NO@TB`, historical `20251026_TB@NO`, date `2025-10-26`, away TB 23, home NO 3. Confirm collapsed score, expansion/collapse, date, exact internal destination and descriptive accessible link name.
- Missing/null/invalid records: no component and no added spacing. Retain zero/tie coverage.
- Retain upcoming/completed placement and cascading-navigation reset tests; do not alter the original game identity or historical away/home ordering.
- Exercise keyboard disclosure with Enter/Space, separate button/link tab stops, `aria-expanded`, visible keyboard focus, and mouse interaction without a persistent keyboard-style ring.
- Mocked desktop and 320px/375px mobile review in light and dark themes, including collapsed/expanded states. Check desktop date/link alignment, additional expanded height, score wrapping, no clipped text or horizontal scrolling, and readable contrast.
- Reduced-motion review: no new animation; retain immediate disclosure and the existing reduced-motion chevron behavior.
- Run the focused Last Meeting and existing game-details/date-navigation regressions with at most two workers, then the full mocked suite. Compare any failures against a fresh pre-change baseline instead of treating previous reported failures as automatically current.
- Check the platform type/build result after changes; run the prescribed typecheck only if needed and the production build requested for this checkpoint. Do not publish it.

## Technical boundaries and limitations

Expected app/test edits: `src/pages/Matchup.tsx` and `src/test/last-meeting.test.tsx`; `src/index.css` only if needed for a narrowly scoped inset shadow. No new component architecture, dependency, API call, route, storage mechanism or authorization rule.

Mocked DOM tests prove content and interaction behavior, not real rendered geometry or animation. Browser visual checks must use blocked-network fixtures; if the existing sign-in gate prevents safe fixture rendering, report the visual checks as unverified rather than using a live authenticated session or weakening protection.
