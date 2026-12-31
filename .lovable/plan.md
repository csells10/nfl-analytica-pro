# Last Meeting production cleanup

## Scope and confirmed findings

Remove only the temporary Last Meeting API routing and development cache selection. Checkpoint 3 is published and production-verified according to your brief; this inspection did not independently verify publication.

- `src/lib/api-origin.ts` routes exactly `id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app` to `https://last-meeting-cp2-candidate---nfl-games-app-dev-ids7lwjjta-uc.a.run.app`. It selects `dev-last-meeting-cp3` for that host and `v2-calibration` elsewhere.
- `src/lib/nfl-api.ts:6–9` resolves `API_BASE` once from that selector. Schedule, game, Lab and `/me` clients use this shared origin.
- `src/App.tsx:37–40,57–69` persists successful eligible queries under `gamelens.query-cache`, with the selected cache version and a 24-hour lifetime.
- The installed TanStack restore implementation checks the stored version before hydration; mismatched, expired or malformed entries are removed. The provider waits for restoration before subscribing to cache writes.
- `src/lib/claim-health-season-api.ts` owns its separate explicit production origin and opts report queries out of persistence. Leave it untouched.
- Last Meeting validation, presentation and historical links are in `src/pages/Matchup.tsx`; none require edits.

## Exact file changes

| File | Change |
| --- | --- |
| `src/lib/api-origin.ts` | Retain `PRODUCTION_API_ORIGIN` unchanged; export the existing `PRODUCTION_CACHE_VERSION = "v2-calibration"`. Remove the development origin, hostname, development version, host predicate, both host-dependent resolvers and `currentHostname`. Keep this small constants module; introduce no replacement configuration system. |
| `src/lib/nfl-api.ts` | Import the production constant directly and set `API_BASE` to it. Preserve all request paths, encoding, tokens, errors, retries, types and query keys. |
| `src/App.tsx` | Import the production cache version directly and use it as the persistence buster. Preserve the storage key, lifetime, query defaults, success-only filtering and `meta.persist` exclusions. |
| `src/test/api-origin.test.ts` | Replace development-selection expectations with production-only configuration assertions and independent Admin Claim Health origin assertions. |
| `src/test/api-origin-draft-host.test.tsx` → `src/test/api-origin-requests.test.tsx` | Rename and adapt mocked request tests: the former draft host now uses production for `/me`, schedule, details and Lab, including automatic/manual retries and network failure. Retain the old hostname only as a negative regression fixture, not runtime configuration. Add the authentication checks below. |
| `src/test/query-cache-persistence.test.tsx` (new) | Exercise the real persistence restore/provider boundary with isolated storage and clients, including rejection before any development-data display. |
| `AGENTS.md` | Replace only the obsolete hostname-routing rule with production-only shared API and fixed production-cache guidance; retain the separate season-report rule. |
| `roadmap.md` | Track this cleanup and its checks separately from historical work. Do not mark unrelated tasks complete. |

No changes to `src/pages/Matchup.tsx`, Firebase configuration, auth implementation, Admin Claim Health configuration, Last Meeting styling or prediction logic.

## Cache invalidation strategy

Use the existing version mismatch mechanism, not a new migration:

1. Keep `gamelens.query-cache` and `v2-calibration` unchanged.
2. On a fresh app load, a stored envelope labeled `dev-last-meeting-cp3` fails the production version check and is removed **before hydration**. Requests then use production only; newly saved data carries `v2-calibration`.
3. Existing valid production caches continue hydrating immediately, with established freshness/background-refresh behavior.
4. Do not relabel, copy or merge development entries into production. Do not clear all browser storage, auth sessions or guide preferences.

The current development version identifies development data; this strategy cannot identify data that was manually mislabeled as production. An already-open old app tab can also retain its old code and in-memory data until reloaded. The cleanup guarantees the new app's startup boundary, not a live environment switch inside old tabs. Host-specific browser storage further limits cross-host sharing, but the version check is the testable isolation safeguard.

## Focused regression checks after approval

All network tests use mocks; do not open completed historical production games or call their live endpoints.

### API and authentication

- Production constant retains `https://nfl-games-app-main-362530996210.us-central1.run.app` exactly.
- Actual imported `API_BASE` uses production at the former draft host; normal/custom/preview/local hosts have no host-dependent override remaining.
- Mock `/me`, `/games`, encoded `/game/<id>` and `/game/<id>/lens-context`; assert exact paths, production origin and Firebase Bearer header.
- Failed requests and automatic/manual retries never contact the removed development service or a fallback origin.
- Mock auth restoration pending, signed-out redirect and `/me` denial using the existing protected route; children do not appear in those blocked states. Verify existing 401 sign-out and 403 handling without changing their policies.
- Retain independent season Claim Health origin and non-persistence assertions; run existing report 401/403 tests.

### Persistence

- Seed a valid development-version envelope containing recognizable mock schedule/game data. Restore with the production buster; assert removal, no hydrated development queries and no development content during restoration. Then resolve mocked production responses and assert production content.
- Seed a valid production-version envelope; assert hydration survives, fresh cached game content appears immediately and no artificial loading delay or unnecessary fresh-data request is introduced.
- Verify stale production data retains existing background refresh behavior, and expired/malformed caches follow existing removal behavior.
- Confirm successful eligible queries still persist, errors do not, and Lab/season-report `meta.persist = false` queries remain excluded. Unrelated storage keys remain intact.

### Last Meeting and validation

Run unchanged `src/test/last-meeting.test.tsx`: omitted/null/invalid records, 0–0, score orientation, upcoming/final placement, date-only disclosure, keyboard interaction, historical link/date and disclosure reset on cascading navigation. Use the existing mocked fixtures only. If visual confirmation is needed, block external requests and use injected mock responses on desktop and phone; no production historical-game visits.

Run focused origin/request/persistence/Last Meeting/report tests, then the full suite with at most two workers. Capture the full-suite baseline before implementation and compare exact failing test names afterward. `roadmap.md` currently records 342 passing tests and nine pre-existing continuity failures; that is recorded evidence, not a fresh run. Do not classify additional or changed failures as pre-existing, and do not expand this cleanup to repair the known continuity failures.

After implementation, inspect the fresh platform typecheck/build entry; if absent or timed out, run the project's supported typecheck, and run the production build. Report focused results, baseline versus new failures, and any unavailable real-session/browser checks separately. Search runtime source for the removed hostname, development origin and development version; allow old values only in explicit regression fixtures.

## Risks and rollback

- The former draft will now intentionally send authenticated requests to production, including the legacy historical persistence path. Automated/visual checks must remain mocked and network-blocked.
- The first load on that former draft may be cold because its development cache is discarded. Production-host caches are not deliberately invalidated.
- Old open tabs require a reload; no cross-tab eviction or new environment system is added.
- If verification finds a new regression, stop before publication and restore only this cleanup's files from the pre-cleanup checkpoint. Do not restore or relabel discarded development cache data. Production caches remain compatible because their key/version do not change. Any rollback of a later publication would require separate approval.

## Approval boundary

This turn writes only the plan. Implementation, merge, publication and deployment wait for approval. Checkpoint 4 and prediction logic remain explicitly out of scope.
