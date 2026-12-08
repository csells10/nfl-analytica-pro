# Revise the 2026 Historical Preview around season performance

## Goal

Opening the report answers two questions in a few seconds: how often GameLens picked the winner, and which football area to investigate first. It stays admin-only, read-only and unpublished, and keeps using the frozen export through December 6, 2026.

## Figures checked against the export

Every acceptance figure in your notes was recounted from the export and matches.

| Figure | Export |
| --- | --- |
| Winner picks | 76 correct of 122 decided (62.3%); all 122 reconstructed |
| Coverage | 176 of 192 finals graded; 175 reconstructed, 1 saved pregame, 16 unavailable |
| Claims held, correct-pick games | 1,445 / 2,314 (62.4%) |
| Claims held, missed-pick games | 511 / 1,388 (36.8%) |
| Disruption and Turnovers | 432 / 1,075 (40.2%): 432 validated, 399 missed, 244 neutral/mixed |
| Scoring Efficiency | 1,045 / 2,066 (50.6%) |
| Defensive Control | 455 / 778 (58.5%) |
| Offensive Output | 816 / 1,390 (58.7%) |
| Disruption and Turnovers lowest area | 10 of 12 graded weeks (Scoring Efficiency lowest in Weeks 3 and 4) |
| CAR at TB | Tampa Bay picked, Carolina won 38-20, Scoring Efficiency 12 / 12 |

## One rule change to confirm

The current preview rule is "never blend saved-pregame and reconstructed results in a summary". Your area totals do blend them: the 5,309 claims include 25 from the one saved-pregame game (PIT at CLE), for example 7 of the 1,075 Disruption and Turnovers claims.

Approving this plan replaces that rule with:

- Season, area and week claim totals count all graded games together, as in your figures.
- A short line next to the totals says "Includes 25 claims from 1 saved-pregame game".
- The separate saved-pregame and reconstructed breakdown moves into Data details.
- Game rows and the game page keep one evidence label each.
- Winner-pick accuracy is unaffected: the saved-pregame game made no pick.

## What changes on screen

### 1. Season landing page

In this order, on desktop and mobile:

1. Winner-pick record: "62.3%" with "76 correct of 122 decided picks" directly beneath, then "All 122 decided picks in this preview were reconstructed."
2. One coverage line: "176 of 192 finals graded · 175 reconstructed · 1 saved pregame".
3. Collapsed "Pick details": claims held in correct-pick games (62.4%, 1,445 / 2,314) against missed-pick games (36.8%, 511 / 1,388), worded as an observed relationship, not a cause. Also lists the picks left out of accuracy: 53 no-pick games, 1 tie, 16 with unavailable inputs.
4. Four football-area rows, lowest validation rate first. Each row has the area name, a bar on a shared 0-100% scale in one common colour, the percentage, and validated / eligible. No red/green thresholds and no significance labels.
5. Week list for direct browsing, simplified to finals, graded games, claim validation and pick record.
6. Collapsed "Data details": definitions of the three evidence labels and both rates, the 16 games with unavailable inputs, the saved-pregame and reconstructed breakdown, and the export source and date.

The saved-pregame card and the three coverage cards are removed from the top of the page.

### 2. Selecting an area

Each area row is a link. Selecting one keeps the four rows in place, marks the chosen row as selected, and opens its detail beneath:

- Outcome split: validated, missed, neutral/mixed, each with count and share of eligible claims (432 / 399 / 244 for Disruption and Turnovers).
- A one-line summary counted from the export: "Lowest of the four areas in 10 of 12 graded weeks."
- Results by week in chronological order: rate, bar, validated / eligible, and a text "Lowest this week" marker where it applies. Week 1 shows "No eligible claims" and an em dash.
- Each week row opens that week with the area still selected.

### 3. Week page

Unchanged when opened from the week list. When opened from an area, a line states which area is in view, each game row shows that area's validated / eligible for the game, and going back returns to the season page with the same area open.

### 4. Game page

Leads with the final score, the GameLens pick and its result, then the four area results. Individual claims sit behind a collapsed "View supporting claims" control. No lens tags.

## Technical details

- Selected area is URL state only: `?report=2026&area=<slug>` and `?report=2026&week=N&area=<slug>`. An unknown slug is ignored and the page shows the plain season view. No storage, no new state layer.
- `src/lib/claim-health-preview.ts` (the single reporting module) gains: area summaries across any set of games with the validated / missed / neutral split, areas ranked by rate, an area's results by week, the count of weeks an area ranked lowest, claims held grouped by pick outcome, area slugs, and the `area` option on `previewHref`. Existing counting rules are reused, not duplicated.
- `src/components/admin/HistoricalPreview.tsx` is reorganised to the hierarchy above, reusing the existing Collapsible, labels and tokens. Bars use one existing theme colour.
- `src/test/claim-health-preview.test.tsx` adds tests for every figure in the table above, the area order, Week 1's empty state, the 10-of-12 count, area persistence through season → week → back, the collapsed claims control, and CAR at TB being readable without opening claims. The existing season-overview test is updated to the new lead.
- The preview's rules note is updated to the new hierarchy and the blending rule above.
- Not touched: production tables, collection jobs, model rules, the export file, the 2025 Pilot report, auth and the admin check.

## Verification and review

- Preview tests, type check and build.
- Screenshots of the revised season landing page and the expanded Disruption and Turnovers view, each on desktop and mobile, captured with a simulated admin sign-in as before (Google sign-in cannot be completed from here).
- Success check: the pick record, the weakest area, and whether its low rate comes from misses or neutral outcomes are all visible without opening a game.

## Known limits

- One older Matchup Lab test file (`matchup-lens-continuity`, 9 tests) was failing before this work and is left alone.
- 1,477 claims have no stored text; this revision makes that matter less because claims are no longer needed to read a game.
- Claims carry only an area, text and grade. If the area view raises a question the export cannot answer (for example why a claim was graded neutral/mixed), I will name the specific field and the question it would answer rather than add it.
