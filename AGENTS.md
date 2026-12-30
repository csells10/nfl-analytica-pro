# AGENTS.md

- The 2026 claim-health report reads only `GET /admin/gamelens/claim-health/season` through `src/lib/claim-health-season-api.ts`, which owns that route's origin; every other request keeps `API_BASE`. Its queries use one key per scope (season, week, game) and `meta.persist = false`. Why: keeps a candidate backend isolated from production traffic and admin figures out of the persisted cache.
- The 2026 report renders the server's counts and rates as sent (null rate = em dash); `src/lib/claim-health-preview.ts` only formats, orders and builds links. Why: the backend owns numerators and denominators.
- The one exception is `src/lib/claim-health-trend.ts`, which sums the server's weekly area counts into week ranges for Claim Trends; components never sum. Why: the season response has no range totals.
- The 2026 report's season-level views are address state built by `previewHref` and read by `reportView`; a season address carrying an area is Claim Trends. Why: views stay bookmarkable and older area links keep working.
- A custom week comparison is address state (`end`, `len`) read by `compareFromParams` and written by `previewHref` only when custom; components reach it through `useReportHref`. Why: default links keep rolling forward while custom links keep their exact windows.
- `src/lib/api-origin.ts` chooses the API origin and saved-data version once from the exact page host; only a host listed there leaves production, and no request retries on another origin. Why: a candidate backend stays confined to one draft preview with no fallback or shared saved data.
- Counting and rate rules for admin reports live in `src/lib` helpers, not in components. Why: one tested place for numerators and denominators.
