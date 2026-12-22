# Use the production API for 2026 Claim Health

## Current behavior

- The 2026 season, week, and game requests use the scoped `packet4-candidate` origin in `src/lib/claim-health-season-api.ts`; other app requests already use the main API.
- The 2026 report banner shows “Candidate API preview · packet4-candidate · not a live track record.” Data details also says “development API candidate.”
- The report tabs are **2023–2025** and **2026**. The Admin menu opens `/admin/claim-health?report=2026`, while `/admin/claim-health` remains the 2023–2025 destination.

## Changes

- Point only the scoped 2026 Claim Health client to `https://nfl-games-app-main-362530996210.us-central1.run.app`.
- Remove the candidate-only banner badge and its now-unused import.
- Change the stale Data details phrase to “Read from the production API, read-only.” Keep the explanation that reconstructed results are not a live track record.
- Preserve both tabs, the Admin menu’s 2026 destination, all evidence labels, report calculations, URL state, authentication, and every other API route.

## Verification and draft status

- Update and run the focused Claim Health and Admin navigation tests.
- Confirm the platform build and typecheck are clean.
- Commit the scoped change in this draft; leave it unaccepted and unpublished.
- For signed-in Week 15 verification, open the draft’s 2026 report and confirm the season/week request in browser Network tools goes to `nfl-games-app-main-362530996210.us-central1.run.app`. No candidate badge should appear, and Saved pregame, Reconstructed, and Pregame inputs unavailable labels should remain unchanged.
