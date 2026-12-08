# 2026 Historical Preview (admin, read-only)

## Status: waiting on the export
The frozen export from `nfl-stream-406420.GameLens_dev.claim_health_games` is not in this workspace. I checked the project files, your uploads, and saved documents. The service also has no per-game 2026 reader that I can find, and I can't query BigQuery from here. Building starts once you upload the export in the shape below.

## Export shape I can import
One JSON file, for example `claim_health_games_2026_through_2026-12-06.json`. One entry per final game, including games with no pregame inputs.

```json
{
  "source_table": "nfl-stream-406420.GameLens_dev.claim_health_games",
  "season": 2026,
  "through_date": "2026-12-06",
  "exported_at": "2026-12-08T12:00:00Z",
  "games": [
    {
      "game_id": "20261129_CAR@TB",
      "season": 2026,
      "week": 12,
      "week_label": "Week 12",
      "season_phase": "regular",
      "game_date": "2026-11-29",
      "away_team": "CAR",
      "home_team": "TB",
      "away_score": 38,
      "home_score": 20,
      "status": "Final",
      "evidence_source": "reconstructed",
      "graded": true,
      "pick_status": "pick",
      "picked_team": "TB",
      "pick_result": "incorrect",
      "profile_strength_label": "Mixed Profile",
      "outcome_confidence_label": "Low",
      "claims": [
        {
          "claim_id": "…",
          "core_area": "Scoring Efficiency",
          "claim_text": "…",
          "grade": "validated"
        }
      ]
    }
  ]
}
```

Allowed values:
- `evidence_source`: `saved_pregame`, `reconstructed`, `unavailable`
- `pick_status`: `pick`, `no_pick` (GameLens explicitly made no pick), `unavailable` (inputs missing, so no pick could exist)
- `pick_result`: `correct`, `incorrect`, or `null` when there is no decided pick
- `grade`: `validated`, `not_validated`, `neutral_mixed`, `unavailable`
- `status`: `Final` or `Final/OT`
- `claims`: empty list for ungraded games; `picked_team`, both labels, and scores may be `null`

If your column names differ, send the export as it is with a note. I'll map the names in one place and won't change any values. The date in the example `game_id` is illustrative; I'll use the stored IDs exactly.

## Check on import (before anything is shown)
The file must reconcile to 192 finals, 176 graded games, and 5,309 claim rows, with no repeated `game_id`. If it doesn't, I stop and report the differences instead of displaying it. All totals and rates are counted from the game rows, never typed in.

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
- The export is stored as a project data file loaded only when an admin opens the 2026 report, so it doesn't slow the rest of the app. It ships with the admin page's code, so a signed-in non-admin could technically find it. I'll keep it out of the published site by leaving this unpublished, as you asked.
- `src/lib/claim-health-preview.ts`: export types, import check, and the season/week/game summaries and rate helpers.
- `src/components/admin/HistoricalPreview.tsx`: the three levels, reusing the existing Card, Table, Badge, and Collapsible components.
- `src/pages/AdminClaimHealth.tsx`: report switcher only; pilot code otherwise untouched.
- `src/test/claim-health-preview.test.tsx`: reconciliation totals; Week 1 shows 16 finals, 0 graded, "—"; PIT at CLE shows saved pregame, no pick, 11 validated / 6 missed / 8 neutral-mixed and adds zero picks; CAR at TB shows Carolina 38–20, missed Tampa Bay pick, 20/32, and areas 12/12, 8/9, 0/5, 0/6; season → week → game → back; deep link by `game_id`; non-admins don't see the report.

## Verification and handoff
- Tests, type check, and build.
- Desktop and mobile screenshots of the season overview, one fully populated week, and CAR at TB with claims expanded. If I can't sign in as an admin here, I'll capture the same page with sign-in simulated and say so.
- Steps to open the preview, and a note that every value comes from the frozen export (none from a live reader).

## Not in this pass
Publishing, production tables, collection jobs, new service endpoints, or deployment.
