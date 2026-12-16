## Technical details

- `src/lib/claim-health-trend.ts`
  - `resolveComparison(weeks, choice?)` returns the ranges plus a mode: `latest`, `held` (one week behind, blocker named), `historical` (two or more behind), `custom`, or `unavailable`. Closure (`lastClosedWeek`) and readiness (`isAccountedFor`) stay separate functions. `validationTrend(weeks)` keeps its name and delegates to it, so Overview's `thingsToWatch` follows automatically.
  - `comparisonOptions(weeks, length)`: every end week with `available` and a reason; the newest week is available when its visible games are all accounted for and is flagged `provisional`, with its graded finals and gradable claims.
  - `largestDrop` is not set on a provisional comparison.
  - `areaTimeline(weeks, area, comparison)`: per week `rate | no-claims | pending`, range membership, graded games by evidence. Period rates keep using `windowRate` (summed counts).
- `src/lib/claim-health-preview.ts`: `compareFromParams` reads `end` and `len` (strict: whole week number, length 2–4, otherwise ignored); `previewHref` writes them only for a custom comparison and carries them on week and game links alongside `area`.
- `src/components/admin/HistoricalPreview.tsx`: `CompareWeeks` (labelled native selects in a disclosure, preview, Apply, Reset to latest), reordered trend table with Provisional and Historical labels, `WeeklyTimeline` (CSS columns and bands, no chart library, `role="img"` with a text summary), `Grade breakdown` and `Week-by-week figures` sections, breadcrumbs and back links passing the comparison through. Existing `area-week-*` links are kept.
- Counting stays in `src/lib`; components only render. No API, type or cache-key changes; no new requests.
- Tests in `src/test/claim-health-preview.test.tsx`:
  - recorded checkpoint unchanged when all eight weeks are ready;
  - one-week fallback holds the previous ranges and names the blocker; two weeks behind is labelled Historical comparison;
  - advancement once the pending grades arrive, with Overview cards moving too;
  - a provisional 1-of-1 newest week: label, sample line, no Largest drop badge;
  - unavailable options carry reasons; preview matches what Apply produces;
  - custom address persists through week and game and back with the area; Reset to latest clears it; invalid values fall back;
  - timeline gaps for pending and no-claims weeks; period rates from summed counts.
- Checks: focused tests, type check, build, and a fixture page at 1280px and 375px in both themes (no sideways scrolling). The signed-in dev preview needs your session; I will say which checks used fixtures.
- The saved report rules and `AGENTS.md` are updated for the held/historical comparison and the custom address.
- Draft only: nothing accepted, published or deployed.

## Optional ideas (not in this plan)

- Free-form or non-adjacent ranges.
- A backend "week complete" marker to replace the next-week rule.
