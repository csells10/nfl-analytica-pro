# 2026 Historical Preview (admin, read-only)

## Import checks: passed
The export you attached reconciles with every expected figure.

- 192 finals, 176 graded games, 5,309 claim rows, 13 weeks, no repeated game or claim IDs.
- Evidence: 1 saved pregame, 175 reconstructed, 16 inputs unavailable (all of Week 1).
- Week 1: 16 finals, 0 graded, 0 claims.
- PIT at CLE (`20261001_PIT@CLE`): saved pregame, no pick, 11 validated, 6 missed, 8 neutral/mixed.
- CAR at TB (`20261130_CAR@TB`): Carolina 38-20, Tampa Bay pick missed, 20/32; areas 12/12, 8/9, 0/5, 0/6.
- Week 4: 16 finals, all graded; PIT at CLE is the one saved-pregame game next to 15 reconstructed.

Three things in the data I will show as they are, not fix:
- **1,477 of 5,309 claims have no text** (some in every graded game). Their area and grade still count; the row reads "Claim text not stored".
- **One tie**: NYG at WSH, 27-27, GameLens picked NYG, and the result is blank. I'll label it "Pick undecided (tie)". It adds nothing to pick accuracy, which leaves 122 decided picks (76 correct, 46 missed).
- **No claim is graded "unavailable"** in this export, so eligible claims equal all claims here. The rule excluding them stays in place.

## Export shape
As uploaded: `source_table`, `season`, `through_date`, `exported_at`, and `games[]` with `game_id`, `week`, `week_label`, `game_date`, teams, scores, `status`, `evidence_source`, `graded`, `pick_status`, `picked_team`, `pick_result`, the two labels, and `claims[]` (`claim_id`, `core_area`, `claim_text`, `grade`). No renaming is needed.

## Check on import
The app repeats these checks when it loads the file (192 / 176 / 5,309, no repeated IDs) and shows a clear "export does not reconcile" state rather than partial numbers if they ever fail. All totals and rates are counted from the game rows, never typed in.

## What gets built
Unchanged from the earlier proposal: the report choice on `/admin/claim-health` with "2025 Pilot" as the default, the existing admin check, and the season → week → game layout.

1. **Season page**: leads with coverage (graded of finals, claims graded, then saved pregame / reconstructed / inputs unavailable). Results summaries are shown in two separate groups, "Saved pregame" and "Reconstructed", never blended. Then one compact row for every week in the export.
2. **Week page**: coverage and outcomes split the same way, then every final in the week. Each row shows matchup and score, one evidence label, pick result, and validated/eligible claims side by side. Games without inputs stay in the list, marked "Pregame inputs unavailable".
3. **Game page**: winner pick and claim outcomes at the top, then football-area results, then expandable claim text. "Back to week" keeps the week.
4. **Labels**: one evidence label per row or section header rather than on every number. "No pick" and "Pregame inputs unavailable" are different labels with different wording and icons.
5. **Links**: the address holds the report, week, and full stored `game_id` (encoded), so refresh and shared links open the same game.

## Counting rules
- Coverage: each game once.
- Claim validation = validated ÷ eligible graded claims (neutral/mixed included, unavailable excluded).
- Pick accuracy = correct ÷ (correct + incorrect). No-pick and unavailable games add nothing.
- Each rate shows its numerator and denominator; a zero denominator shows "—".

## Technical details
- The export (about 1.2 MB) is stored as a project data file loaded only when an admin opens the 2026 report, so it doesn't slow the rest of the app. It ships with the admin page's code, so a signed-in non-admin could technically find it. I'll keep it out of the published site by leaving this unpublished, as you asked.
- `src/lib/claim-health-preview.ts`: export types, import check, and the season/week/game summaries and rate helpers.
- `src/components/admin/HistoricalPreview.tsx`: the three levels, reusing the existing Card, Table, Badge, and Collapsible components.
- `src/pages/AdminClaimHealth.tsx`: report switcher only; pilot code otherwise untouched.
- `src/test/claim-health-preview.test.tsx`: reconciliation totals; Week 1 shows 16 finals, 0 graded, "—"; PIT at CLE shows saved pregame, no pick, 11 validated / 6 missed / 8 neutral-mixed and adds zero picks; CAR at TB shows Carolina 38–20, missed Tampa Bay pick, 20/32, and areas 12/12, 8/9, 0/5, 0/6; season → week → game → back; deep link by `game_id`; non-admins don't see the report.

## Verification and handoff
- Tests, type check, and build.
- Desktop and mobile screenshots of the season overview, the full Week 4 matchup list, and CAR at TB with claims expanded. If I can't sign in as an admin here, I'll capture the same page with sign-in simulated and say so.
- Steps to open the preview, and a note that every value comes from the frozen export (none from a live reader).

## Not in this pass
Publishing, production tables, collection jobs, new service endpoints, or deployment.
