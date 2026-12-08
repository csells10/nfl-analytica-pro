# 2026 Historical Preview (admin, read-only)

## What I found
- **No 2026 reader is confirmed.** The app has one admin data source: `GET /admin/gamelens/claim-health?run_id=…&season=…`, used only for the 2025 pilot. It returns season-level aggregates, with no per-game rows or claims. I tried three likely per-game addresses on the service and none exist. I could not test whether the existing endpoint accepts a 2026 run, because that needs an admin sign-in I don't have here.
- **So this pass uses verified preview data only**, exactly the figures in your brief, clearly labeled. Nothing connects the browser to BigQuery.
- **Admin gating today** is done by the service (it answers "admin access required" for non-admins). The preview has no service call of its own, so I'll gate it on the existing admin check (`useMe().is_admin`) and show the same "Admin access required" state otherwise.

## What gets built
1. **Report choice** at the top of `/admin/claim-health`: "2025 Pilot" and "2026 Historical Preview". The pilot and all its tabs stay as they are and remain the default.
2. **Season overview**: "2026 Season · Through Dec 6, 2026". Leads with 176 of 192 final games graded (91.7%) and 5,309 claims graded. Beneath: 1 saved pregame, 175 reconstructed, 16 pregame inputs unavailable, each with its plain-language meaning. Then compact week rows as the main navigation. No individual claims here.
3. **Week detail**: coverage and claim outcomes, then a matchup list with final score, evidence source, pick result, and validated/eligible claims. Pick accuracy and claim validation are shown as separate figures. Week 1 shows 16 finals, 0 graded, "Pregame inputs unavailable", and an em dash for the rate.
4. **Game detail**: matchup, final score, evidence source, pick or "No pick", pick result, profile strength and outcome confidence when available, claim outcomes, football-area breakdown, and a "View claims" expander. "Back to week" keeps the selected week.
5. A "Reconstructed, not a live track record" marker appears next to every performance figure that comes from reconstructed games, and a "Preview data" label sits on the whole report.

The report, week, and game are kept in the page address (for example `?report=2026&week=12&game=CAR@TB`), so back/refresh work and the pilot's existing `grain` setting is untouched.

## Counting rules (one small tested helper)
- Claim validation = validated ÷ eligible graded claims (neutral/mixed included, unavailable excluded).
- Pick accuracy = correct ÷ (correct + incorrect). No-pick games add nothing.
- Every rate shows its numerator and denominator. Zero denominator shows "—".

## Gaps in the supplied figures (shown as unavailable, not filled in)
- **Weeks**: only Weeks 1, 4, and 12 have any verified figures. The week list will show those three, in order, with a note that the remaining weeks appear once a reader supplies them. I won't assume how many weeks there are or their totals.
- **Week 4 and Week 12 totals** and their other games: unavailable; each week lists only its one verified game.
- **PIT at CLE**: final score and football-area breakdown were not supplied.
- **CAR at TB**: the split of the 12 non-validated claims into missed, neutral/mixed, and unavailable was not supplied. The areas do add up (12 + 8 + 0 + 0 = 20 of 32).
- **Season-wide** claim validation rate and pick accuracy: unavailable.
- **Claim text**: "View claims" opens to "Claim text not yet supplied".

## Missing API fields (for the handoff note)
A 2026 reader would need: season totals and as-of date; per-week finals, graded games, claims, and outcome counts; per-game score, evidence source, pick, pick result, profile strength, outcome confidence, claim outcome counts, and per-area validated/eligible counts; and per-claim text and grade.

## Technical details
- `src/lib/claim-health-preview.ts`: types, the verified figures, and the two rate helpers. Shaped like a per-game reader response so a live source can replace it later.
- `src/components/admin/HistoricalPreview.tsx`: the three levels, reusing the existing Card, Table, Badge, and Collapsible components.
- `src/pages/AdminClaimHealth.tsx`: add the report switcher only; the pilot code is not otherwise changed.
- `src/test/claim-health-preview.test.tsx`: season → week → game → back keeps the week; Week 1 empty state and em dash; PIT–CLE counts toward claims and adds zero picks; CAR–TB shows "Pick missed", 20 of 32, and the four area counts; rate helpers including zero denominators; non-admins don't see the preview.
- The preview figures ship inside the admin page's code, so a signed-in non-admin could technically find them. They are aggregate counts with no personal data. Tell me if you'd rather wait for a service-side reader.

## Verification and handoff
- Tests, type check, and build.
- Desktop and mobile checks with screenshots of the season overview and CAR–TB detail. If I can't sign in as an admin here, the screenshots come from the same page with sign-in simulated, and I'll say so.
- Steps to open the preview, and a note marking every value as "verified preview data" (none will be from a live reader in this pass).

## Not in this pass
Production tables, backend collection rules, scheduled jobs, new service endpoints, publishing, or deployment.
