## Compare weeks control (above the area table)

Replaces the small "Weeks 6–9 → Weeks 10–13" text in the corner.

### Automatic comparison

1. **Always visible:** the two ranges and the plain reason, "The latest four closed weeks against the four before them."
2. **Newest week left out:** one short line built from the report's numbers, e.g. "Week 14 is not included yet. The report can't confirm the week is finished until Week 15 appears."
3. **Blocked comparison is held, not dropped.** If the newest closed week (or any of its eight) is not ready, the page keeps the previous valid ranges for one week and names the blocker: "Still comparing Weeks 6–9 and 10–13. Week 14 has 1 game pending grading."
4. **Longer delay:** if the newest valid ranges are two or more weeks behind the newest closed week, they are labelled "Historical comparison", still with the blocker named.
5. **When the next comparison qualifies,** the table, takeaway, timeline and Overview's "Things to watch" cards all move together, because they read the same resolved comparison. Ranges always stay contiguous; no week is skipped or substituted.

This replaces the current rule that shows no comparison at all when one of the eight weeks is not ready. I will update the saved report rule to match.

### Change weeks (custom comparison)

- **Later range ends at:** every regular-season week is listed. A week that cannot be used says why ("Week 14 has 1 pending final", "Not enough earlier weeks").
- **Weeks per range:** 2, 3 or 4.
- **Preview before applying:** the resulting two adjacent, equal-length ranges are shown ("Weeks 9–11 → Weeks 12–14"), then **Apply**.
- **Newest week:** allowed when every game visible in the report is accounted for. That comparison is labelled **Provisional**, as is its change figure. The control shows what the later range actually represents ("Week 14: 1 graded final, 32 claims"), and the "Largest drop" badge is hidden for it, since one Thursday game can be the whole visible sample.
- **Reset to latest** returns to the automatic comparison.

### Addresses

- The automatic comparison adds nothing to the address, so default links keep rolling forward.
- A custom comparison stores its exact end week and length. It is kept with the selected area when bookmarked and when moving to a week or game and back.

```text
Desktop
┌──────────────────────────────────────────────────────────────────────────┐
│ COMPARE WEEKS                                                            │
│ Weeks 6–9  →  Weeks 10–13    The latest four closed weeks vs the four    │
│ Week 14 is not included yet: the report can't confirm      before them   │
│ the week is finished until Week 15 appears.            [ Change weeks ▾ ]│
├──────────────────────────────────────────────────────────────────────────┤
│ Later range ends at [Week 14 ▾]   Weeks per range [4 ▾]                  │
│ Preview: Weeks 7–10 → Weeks 11–14 · Provisional                          │
│ Week 14: 15 graded finals, 480 claims        [ Apply ]  Reset to latest  │
└──────────────────────────────────────────────────────────────────────────┘
│ Area                 Weeks 6–9    Weeks 10–13   Change    Season to date │
│ Disruption…  ▲drop   43.0%        37.5%         −5.5 pp   41.8%          │
│                      156/363      130/347       Down      492/1,178      │
```

Table changes: the two compared ranges and the change come first; the season figure moves last, headed "Season to date". Every period rate stays summed validated claims over summed gradable claims.
