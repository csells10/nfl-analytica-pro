## Selected area: takeaway, then one weekly timeline

Reading order inside the panel:

1. **Takeaway:** the plain-language "What changed?" sentences lead the panel.
2. **Weekly timeline**, directly under the takeaway:
   - One column per week in the report, in order, showing that week's share of claims that held up.
   - Both compared ranges sit on shaded bands, each labelled with its weeks and its period rate with counts (e.g. "Weeks 10–13 · 37.5% · 130/347"). A line across each band marks the period rate, calculated from summed counts, never an average of the weekly columns.
   - Weeks outside the bands are drawn the same but quieter.
   - **Gaps stay gaps:** a week with nothing gradable shows an empty hatched slot labelled "No gradable claims"; a week with pending results shows a grey dashed slot labelled "Pending". Neither is drawn as zero.
   - A marker under each column shows evidence: teal for weeks with saved-pregame graded games, blue for reconstructed only, with a text key. Beside the chart, one line per range gives the mix ("Weeks 10–13: 1 saved pregame · 55 reconstructed graded games").
   - The chart has a text description for screen readers; links live in the figures below.
3. **Grade breakdown:** the two outcome bars and the exact counts, rates and point changes. Open on desktop; an expandable section on phones.
4. **Week-by-week figures:** one row per week with rate, validated/gradable counts, the saved pregame · reconstructed split, and the existing link to that week (area and any custom comparison kept). Rows are grouped under each range with its period total. Open on desktop; a separate expandable section on phones.
5. **Season to date:** the season outcome totals move to one labelled line at the bottom with the saved-pregame claim count.

```text
Desktop panel
┌ Disruption and Turnovers ───────────────────────────────────────────────┐
│ A smaller share of … claims held up, down from 43.0% to 37.5%. …        │
│ GRADE BREAKDOWN                       │ WEEKLY TIMELINE                 │
│ How the claims were graded            │      ░Weeks 6–9░ ░Weeks 10–13░  │
│                                       │      ░43.0%    ░ ░37.5%      ░  │
│ Weeks 6–9 · 363 claims  ▇▇▇▇▇▆▆▆▅▅    │  ▁ ▅ ▃ ▃ ░▄─▄─▄─▅░ ░▃─▄─▃─▃░ ▃  │
│ Weeks 10–13 · 347 claims ▇▇▇▇▆▆▆▅▅▅   │ ▨                               │
│ Validated  43.0% → 37.5%  −5.5 pp     │ 1 2 3 4 5 6 7 8 9 10 … 13 14    │
│ Missed     35.3% → 35.7%  +0.5 pp     │ · · · · · · · · ·  ·   ●  ●     │
│ Neutral    21.8% → 26.8%  +5.0 pp     │ ▨ no gradable claims  ● saved   │
├───────────────────────────────────────┴─────────────────────────────────┤
│ WEEK-BY-WEEK FIGURES                                                    │
│ Weeks 10–13 · 37.5% · 130/347                                           │
│  Week 13   36.1%  30/83   14 graded: 1 saved pregame · 13 reconstructed›│
│  …                                                                      │
│ SEASON TO DATE  492 validated · 437 missed · 249 neutral/mixed of 1,178 │
└─────────────────────────────────────────────────────────────────────────┘
```

## Phone flow (one column, no sideways scrolling)

```text
┌───────────────────────────────┐
│ COMPARE WEEKS                 │
│ Weeks 6–9 → Weeks 10–13       │
│ Week 14 not included yet …    │
│ [ Change ▾ ]                  │
├───────────────────────────────┤
│ Disruption…  ▲drop   −5.5 pp  │  one line per area:
│ 43.0% → 37.5%               ⌃ │  both period rates + change
│ Scoring Efficiency   −2.0 pp  │
│ 56.2% → 54.2%               ⌄ │
│ …                             │
├───────────────────────────────┤
│ Disruption and Turnovers      │
│ Takeaway sentences            │
│ WEEKLY TIMELINE (full width)  │
│ range mix: saved · rebuilt    │
│ ▸ Grade breakdown             │
│ ▸ Week-by-week figures (14)   │
│ Season to date …              │
└───────────────────────────────┘
```

## What I recommend simplifying or removing

- **Area rows on phones:** drop the stacked season/earlier/later blocks; show both period rates and the change on one line. Counts and the season figure move into the selected panel.
- **Corner range text and the long footnote:** the control now explains the ranges; the footnote shrinks to the "rates describe these ranges only; rank is not significance" sentence.
- **"Weekly history" heading over season totals:** replaced by the labelled "Season to date" line.
- **"Lowest area this week" under every row:** keep the one sentence ("Lowest-rated area in 10 of 13 graded weeks") and drop the per-row repeats.
- **Closing note under the outcome counts:** merge into the bar caption.

## Unchanged

Area and week link addresses, the automatic comparison's numbers whenever all eight weeks are ready, the largest-drop marker on non-provisional comparisons, Overview's layout, week and game pages, the 2025 Pilot, sign-in, and the dev API. No new data requests. Nothing accepted, published or deployed.
