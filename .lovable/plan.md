# Final plan: revise the 2026 Historical Preview around season performance

## Goal

On the season page, on a phone, two questions are answered in a few seconds: how often GameLens picked the winner, and which football area deserves a closer look. One tap on an area explains it, before any week or game is opened.

Scope: `/admin/claim-health?report=2026` only. Admin-only, read-only, unpublished, using the existing frozen export through December 6, 2026.

## Figures recounted from the export

Every figure in your notes was recounted from the export file and matches.

| Figure | Export |
| --- | --- |
| Winner picks | 76 correct of 122 decided (62.3%); all 122 reconstructed |
| Left out of pick accuracy | 53 no-pick games, 1 tie, 16 with unavailable inputs |
| Coverage | 176 of 192 finals graded; 175 reconstructed, 1 saved pregame |
| Disruption and Turnovers | 432 / 1,075 (40.2%); 432 validated, 399 missed, 244 neutral/mixed |
| Scoring Efficiency | 1,045 / 2,066 (50.6%) |
| Defensive Control | 455 / 778 (58.5%) |
| Offensive Output | 816 / 1,390 (58.7%) |
| Disruption and Turnovers ranked lowest | 10 of 12 graded weeks (Scoring Efficiency lowest in Weeks 3 and 4) |
| Claims held, correct-pick games | 1,445 / 2,314 (62.4%) |
| Claims held, missed-pick games | 511 / 1,388 (36.8%) |
| Week 4, all areas | 222 / 471 (47.1%) |
| Saved-pregame claims | 25 in the season, all from PIT at CLE in Week 4; 7 in Disruption and Turnovers, 7 in Scoring Efficiency, 6 in Offensive Output, 5 in Defensive Control |
| CAR at TB | Tampa Bay picked, Carolina won 38-20, Scoring Efficiency 12 / 12 |

## Default reading order (same on desktop and mobile)

```text
1. Winner-pick record
     62.3%
     76 correct of 122 decided picks
     All 122 decided picks in this preview were reconstructed.
     176 of 192 finals graded · 175 reconstructed · 1 saved pregame
     [Pick details]                                   (collapsed)

2. Football areas, lowest validation rate first
     Disruption and Turnovers   [bar]   40.2%   432/1,075
     Scoring Efficiency         [bar]   50.6%   1,045/2,066
     Defensive Control          [bar]   58.5%   455/778
     Offensive Output           [bar]   58.7%   816/1,390
     Includes 25 saved-pregame claims. Ranked by rate only; a low
     rank is not a statistical finding.

3. Weeks 1-13                                         (direct browsing)

4. [Data details]                                     (collapsed)
```

- Desktop: the same single column at the existing page width. Each area row is one line: name, bar, percentage, count.
- Mobile: each area row is two lines: name with percentage and count on the first, the bar on the second. The pick record and all four areas sit above the week list, with nothing but the collapsed Pick details control between them.
- All bars share one 0-100% scale and one existing theme colour. No red/green thresholds and no significance labels.
- The three coverage cards and the saved-pregame card are removed from the top of the page.

Pick details (collapsed) shows claims held in correct-pick games (62.4%, 1,445 / 2,314) against missed-pick games (36.8%, 511 / 1,388), described as an observed relationship, and the games left out of pick accuracy.

Data details (collapsed) holds the definitions of the three evidence labels and both rates, the 16 games with unavailable inputs, the saved-pregame and reconstructed breakdown, and the export source and date.

## What opens when an area is selected

Each area row is a link. One tap keeps the four rows where they are, marks the chosen row as selected in text as well as styling, and opens its detail directly beneath that row, above the week list:

```text
Disruption and Turnovers            40.2%   432/1,075   (selected)
  432 validated · 399 missed · 244 neutral/mixed
  Lowest of the four areas in 10 of 12 graded weeks.
  Includes 7 saved-pregame claims.

  Week 1    —        No eligible claims
  Week 2    38.3%    36/94    Lowest this week
  Week 3    52.1%    50/96
  Week 4    36.0%    32/89
  ...
  Week 13   35.9%    28/78    Lowest this week
```

- The outcome split shows count and share for validated, missed and neutral/mixed.
- Weekly rows are chronological, each with rate, bar and validated / eligible.
- Tapping the selected row again closes it.

Carrying the area through the levels:

- Area week row → week page: a line names the area in view, the week's all-area result stays visible (Week 4: 47.1%, 222 / 471), and each game row shows that area's validated / eligible for the game (for example PIT at CLE 1 / 7).
- Week page → game page: the four area results are shown with the selected area marked.
- Back from game returns to the week with the area still in view; back from week returns to the season page with the area still open.
- Opening a week from the plain week list shows the same week totals with no area in view.

## Game page

Leads with the final score, the GameLens pick and its result, then the four area results. Individual claims sit behind a collapsed "View supporting claims" control. Lens tags are deferred.

Check game: CAR at TB reads as Tampa Bay picked, Carolina won 38-20, Scoring Efficiency 12 / 12, without opening its 32 claims.

## Counting rules

- Season, area and week summaries combine saved-pregame and reconstructed claims, as you approved. This replaces the earlier "never blend" rule for this preview.
- Claim validation = validated ÷ eligible, where eligible includes neutral/mixed and excludes unavailable.
- Pick accuracy = correct ÷ (correct + incorrect). Ties, explicit no-picks and missing inputs stay separate and add nothing.
- The saved-pregame note is counted for the view on screen: 25 on the season page, 7 for Disruption and Turnovers, and omitted where the count is zero.
- Week totals come from one function, so Week 4 is 222 / 471 from the week list, from an area, and from a direct link.
- Game rows and the game page keep one evidence label each.

## Technical details

- Selected area is URL state only: `area=<slug>` alongside the existing `report`, `week` and `game` parameters. An unknown slug is ignored. No storage and no new state layer.
- `src/lib/claim-health-preview.ts` remains the single reporting module and gains: area summaries over any set of games with the validated / missed / neutral split, areas ranked by rate, an area's results by week, the number of graded weeks an area ranked lowest, claims held grouped by pick outcome, saved-pregame claim counts for any view, area slugs, and the `area` option on `previewHref`.
- `src/components/admin/HistoricalPreview.tsx` is reorganised to the order above, reusing the existing Collapsible, evidence and pick labels, and theme tokens. The week row drops its separate saved-pregame rate line.
- Project notes: the task is added to the roadmap, and the preview's rules note is updated with the new hierarchy and the combined-summary rule.
- Not touched: the export file, the 2025 Pilot report, the report switcher, admin access, production tables, collection jobs, endpoints, and model rules.

## Tests

In `src/test/claim-health-preview.test.tsx`, one test per rule, asserting the figures above.

Figures:

- Winner picks: 76 of 122, 62.3%, all reconstructed; 53 no-picks, 1 tie and 16 unavailable add nothing.
- Coverage: 176 of 192, 175 reconstructed, 1 saved pregame.
- Area totals and order: 432 / 1,075, 1,045 / 2,066, 455 / 778, 816 / 1,390, lowest first.
- Disruption and Turnovers split: 432 / 399 / 244.
- Disruption and Turnovers lowest in 10 of 12 graded weeks; Week 1 has no rate.
- Claims held: 1,445 / 2,314 in correct-pick games, 511 / 1,388 in missed-pick games.
- Saved-pregame claims: 25 for the season, 7 for Disruption and Turnovers.
- Week 4: 222 / 471 from the week summary, and the same with an area selected.
- CAR at TB: 12 / 12, 8 / 9, 0 / 5, 0 / 6 (existing test kept).

Screens and navigation:

- Season page shows the pick record and all four area rows before the week list in document order, with Pick details and Data details collapsed.
- Selecting Disruption and Turnovers shows 432, 399 and 244, the 10-of-12 line, and Week 1 as "No eligible claims" with an em dash.
- Season → area → Week 4 → PIT at CLE → back → back keeps Disruption and Turnovers selected at each step and shows 222 / 471 on the week page.
- Opening Week 4 from the week list also shows 222 / 471.
- An unknown area value shows the plain season page.
- Game page shows score, pick, result and four areas with claims collapsed; "View supporting claims" reveals them.
- Existing tests for non-admin access, missing inputs versus explicit no-pick, and full game IDs in links are kept. The season-overview test is updated to the new lead.

Also run: type check, build, and the admin claim-health tests covering the 2025 Pilot.

## Visual review after approval

Season landing page and expanded Disruption and Turnovers view, each on desktop and mobile, captured with a simulated admin sign-in as before, because Google sign-in cannot be completed from here.

## Known limits

- One older Matchup Lab test file (`matchup-lens-continuity`, 9 tests) was already failing before this work and is left alone.
- 1,477 claims have no stored text. This matters less once claims are no longer needed to read a game.
- Claims carry only an area, text and grade. If the area view raises a question the export cannot answer, I will name the specific field and the question it would answer rather than add it.
