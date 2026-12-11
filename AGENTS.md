# AGENTS.md

- The 2026 claim-health report reads only `GET /admin/gamelens/claim-health/season` through `src/lib/claim-health-season-api.ts`, which owns that route's origin; every other request keeps `API_BASE`. Its queries use one key per scope (season, week, game) and `meta.persist = false`. Why: keeps a candidate backend isolated from production traffic and admin figures out of the persisted cache.
- The 2026 report renders the server's counts and rates as sent (null rate = em dash); `src/lib/claim-health-preview.ts` only formats, orders and builds links. Why: the backend owns numerators and denominators.
- Counting and rate rules for admin reports live in `src/lib` helpers, not in components. Why: one tested place for numerators and denominators.
