## Claim Trends

1. **Comparison dates shown once**, in the section header: the two four-week ranges (for example "Weeks 6–9 → Weeks 10–13"). The same two ranges become the column headings, so rows no longer repeat them.
2. **The comparison table leads the page**: one aligned table of the four areas, lowest season rate first as today. Columns: area, season rate, earlier range, latest range, change. Each rate keeps its numerator/denominator beneath it; numbers are right-aligned with fixed-width digits. Change keeps its sign and direction word.
3. **One warm accent only**: the "Largest drop" marker on a single row, in GameLens's existing warm amber and always with its text label. Everything else is neutral, with thin row dividers and a slightly darker header band and selected row for contrast.
4. **Selecting an area** (a link, as now) opens one slightly inset panel directly under the table (a quieter recessed surface with a thin rule down its leading edge) with two blocks side by side on desktop, stacked on a phone:
   - **What changed?** two horizontal bars of equal length, one per period and stacked so their segments line up, each split into validated, missed and neutral/mixed shares of that period's eligible claims. Segments use three neutral tones plus a text legend, so meaning never rests on colour and no red/green judgement is implied. Under the bars, the exact figures stay visible in an aligned grid: count, rate and point movement for each outcome in both periods, plus the existing one-line description (e.g. "Neutral / mixed rose more than misses."). A period with no eligible claims shows an empty track and em dashes. The bars carry a text description for screen readers.
   - **Weekly history**: season outcome totals, weeks ranked lowest, and the area's week-by-week rows, each still linking to that week with the area kept.
   With no area selected, a one-line prompt asks to choose one; no area is opened by default.
5. If eight closed weeks are not yet available, the table shows season rates only with the existing "not enough closed weeks" message, and the weekly history still works.
6. The existing notes (how ranges are chosen, saved-pregame coverage, rank is descriptive only) stay as one short footnote.

## Phone layout

One column in the same reading order as desktop: scoreboard, weeks, evidence coverage, then the collapsed details on Overview; comparison table, selected-area panel (What changed? then weekly history), then the footnote on Claim Trends. No sideways scrolling anywhere. The scoreboard wraps two by two; week rows keep today's stacked layout; the two period bars stay full width; each area row becomes a compact block with the area name and change on the first line and labelled season / earlier / latest values beneath. Tap targets stay at least 44px.

## Unchanged

Week and game pages, all link addresses for weeks and games, exact counts and rates, evidence labels and meanings, pending shown in grey, the dev API address and "Dev API preview" marker, sign-in, the 2025 Pilot, and every other page. Nothing is accepted, published or deployed.

One saved report rule changes with this request: the season page order (pick record → areas → weeks) is replaced by the two views above. I will update that note when building.
