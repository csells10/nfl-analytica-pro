# Point this draft at the isolated Last Meeting development API

## Goal

Game data shown in this draft's preview comes from the isolated Last Meeting development API. Every other address (gamelens.io, the published site, the main project preview) keeps using the production API, even if this draft is accepted later by mistake.

Development API: `https://last-meeting-cp2-candidate---nfl-games-app-dev-ids7lwjjta-uc.a.run.app`

## What I confirmed in the code

- `src/lib/nfl-api.ts` holds one hardcoded production address, `API_BASE`. It is used for the schedule (`/games`), game details (`/game/<id>`), Matchup Lab evidence (`/game/<id>/lens-context`, in `src/lib/matchup-lens-live.ts`), and the two admin requests in `src/lib/admin-api.ts` (`/me` and the run-based claim-health report).
- The 2026 season claim-health report has its own separate address in `src/lib/claim-health-season-api.ts`.
- No request retries against a second address. There is no existing fallback path between APIs.
- `src/App.tsx` saves successful schedule and game-details responses in the browser under the version label `v2-calibration`. Matchup Lab evidence and admin figures are never saved.
- The draft has no environment settings file; the address is chosen in code only.

## Changes

1. Choose the address once, by preview address
   - In `src/lib/nfl-api.ts`, add a small function that returns the development API only when the page's host is exactly this draft's preview host (`id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app`), and the production API otherwise. `API_BASE` takes its value from that function when the app starts.
   - The match is an exact host comparison, not a pattern, so no other draft, the main preview, or the live site can match it.

2. No fallback between the two APIs
   - The address is fixed for the whole page session. A failed development request (offline, 401, 403, 404, 5xx, blocked by the browser) shows the existing error or unavailable screen with the existing manual retry, which calls the same development address again. Nothing ever retries against production.

3. Do not reuse saved production responses in the draft
   - In `src/App.tsx`, use a separate saved-data version label when the draft address is active. Game details saved earlier in this preview from production are discarded, so a stale production response without `previous_meeting` cannot appear in place of development data.

4. Leave everything else alone
   - No change to Firebase sign-in, the `Authorization: Bearer` header, request paths, response types, query keys, the Option D strip, or any page.
   - `src/lib/claim-health-season-api.ts` is not touched; the 2026 season report keeps its own address.

5. Tests (mocked only, no network)
   - New `src/test/api-base.test.ts`:
     - draft preview host returns the development API;
     - `gamelens.io`, `www.gamelens.io`, `nfl-analytica-pro.lovable.app`, the main preview host, `localhost`, another numbered draft host and a look-alike host all return production;
     - with the draft host active, the schedule, game-details and Matchup Lab requests for `20251207_NO@TB` and `20251005_DEN@PHI` go only to the development origin with the game ID encoded, and a failed request plus retry never contacts the production origin.
   - Run the existing Last Meeting, game-details and date-navigation suites, then the full suite and the build check.

6. Stop
   - Report the changed files and test results, then stop. No sign-in, no live request to either API, no accept, no publish.

## Decision to confirm

In this draft, the sign-in permission check (`/me`) and the older run-based claim-health report also move to the development API, because they share `API_BASE`. This keeps one address for the whole signed-in session and avoids mixing production permissions with development data. If you prefer only the three matchup requests to move, say so and I will scope it that way instead.

## Things I cannot confirm from here

- Whether the development API accepts requests from this draft's preview address (browser cross-origin permission). If it does not, the draft shows the existing network-error screen; it does not fall back.
- Whether the development API uses the same access list as production. A signed-in user missing from it sees the existing access-denied screen.
- Whether Firebase sign-in is authorised for this preview address.
- The positive (`20251207_NO@TB`) and null (`20251005_DEN@PHI`) results against real development data. Those are your authenticated live tests after review. Missing 2026 games in the development replay data will be treated as expected, not as a failure.

## Technical details

```text
window.location.hostname
   == id-preview-2--a37ecb52-...lovable.app ?  -> development API (this draft only)
   otherwise                                   -> production API
resolved once at module load -> API_BASE -> /games, /game/<id>, /game/<id>/lens-context, /me, run-based claim health
claim-health season route -> its own origin (unchanged)
```

- Files: `src/lib/nfl-api.ts` (resolver, exported for tests, plus both origins as named constants), `src/App.tsx` (saved-data label), `src/test/api-base.test.ts` (new). `AGENTS.md` gets one rule recording that the API origin is chosen by exact preview host.
- The existing `[nfl-api] GET <url>` console line already shows which origin each request uses, so the active API is visible in the browser console without any interface change.
- Accepting this draft would carry the code into the main project, but the exact-host check keeps production on the production API there. Removing the check before any accept is still the cleaner end state.
