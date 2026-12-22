# Point this draft's 2026 Claim Health report at the packet4 candidate

## What I checked

- The API address can be changed in isolation. The 2026 report takes its address from one fixed value in `src/lib/claim-health-season-api.ts`. Every other request (Matchups, game pages, Matchup Lab, account check, 2025 Pilot) uses a separate value in `src/lib/nfl-api.ts`.
- This draft currently sends the 2026 report to `claim-health-2026-3f4f---nfl-games-app-dev-ids7lwjjta-uc.a.run.app`.
- The published app has no reference to either candidate host and is built from the main project, not this draft.
- The packet4 candidate host accepts browser requests from this draft's preview address with an `Authorization` header (preflight returned 200 with the matching allowed origin), and answers 401 without a token. So the route exists and is protected.

## What changes

1. Replace the 2026 report's fixed address with `https://packet4-candidate---nfl-games-app-main-ids7lwjjta-uc.a.run.app`. Season, week and game requests all follow, because they share that one value.
2. Reword the on-page labels from "dev API" to "candidate API" and add the host's short name (`packet4-candidate`) to the existing preview badge, so the target is visible without opening developer tools.
3. Update the existing test that asserts which host the report calls, and add an assertion that no 2026 report request goes to the main host.

## What stays the same

- Sign-in: the same Google sign-in and the same Firebase bearer token on each request.
- All other API traffic keeps its current host.
- The published app, the main project, publish settings and Cloud Run are untouched. Nothing is published or accepted.
- Report layout, counts, links and Claim Trends behaviour.

## One consequence to accept

This draft stops calling the earlier dev candidate (`claim-health-2026-3f4f`). A second draft cannot be created from inside this one; if you want both targets side by side, create a new draft from the main project's chat instead and I will leave this one alone.

Accepting this draft later would carry the candidate address into the main project. It should be switched to the production host before any acceptance.

## Preview link

https://id-preview-1--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app

Sign in, open Admin claim health, choose the 2026 report, then open Week 15.

## How to verify the Week 15 request

1. Open the preview link in Chrome and open DevTools, Network tab. Filter by `claim-health/season`.
2. Open Week 15 in the 2026 report.
3. Select the request whose address contains `week_label` for Week 15. Under Headers, the Request URL should start with `https://packet4-candidate---nfl-games-app-main-ids7lwjjta-uc.a.run.app/admin/gamelens/claim-health/season`, with status 200 and an `Authorization: Bearer` request header.
4. Clear the filter and confirm no request goes to `claim-health-2026-3f4f---nfl-games-app-dev`, and that Matchups and account requests still go to `nfl-games-app-main-362530996210.us-central1.run.app`.
5. Optional, on the Cloud Run side: the request logs for revision `00162-qov` should show the same GET at the same time. The browser shows the host only; the revision is confirmed in Cloud Run logs.

## What I cannot confirm from here

I cannot sign in from the sandbox, so the signed-in Week 15 response from the candidate is yours to check with the steps above. I also have not confirmed that the tag `packet4-candidate` resolves to revision `00162-qov`; that mapping lives in Cloud Run.

## Technical details

- `src/lib/claim-health-season-api.ts`: rename `CLAIM_HEALTH_DEV_ORIGIN` to `CLAIM_HEALTH_ORIGIN` and set the new host; update the header comment.
- `src/components/admin/HistoricalPreview.tsx`: copy only (badge, error text, footer note).
- `src/test/claim-health-preview.test.tsx`: update the import, the origin assertion and the badge text.
- `AGENTS.md`: no rule change; the existing rule already says this file owns the route's origin.
- Checks: focused report tests, typecheck and build entry.
