## Compare weeks control (above the area table)

Replaces the small "Weeks 6–9 → Weeks 10–13" text in the corner.

1. **Always visible:** the two ranges, and one short reason when a newer week is left out. Example wording, built from the report's own numbers: "Week 14 is not included yet. Its 15 finals are graded, but the report can't confirm the week is finished until Week 15 appears."
2. **Default:** latest four closed weeks against the four before, exactly as today.
3. **When the default cannot be built:** name the blocking week and why ("Week 14 has 1 game pending grading") instead of the generic message.
4. **Change (optional, small):** two choices that cannot produce an invalid comparison.
   - **Later range ends at:** any week whose full comparison is accounted for. Weeks with pending results are listed but not selectable, with the reason. The newest week is selectable when fully graded and tagged "may still be in progress".
   - **Weeks per range:** 2, 3 or 4.
   - The earlier range is always the same length and sits directly before the later one.
   - **Reset to default** appears only when the choice differs from the default. A non-default choice shows a "Custom comparison" tag; choosing the newest week keeps a visible caution beside the ranges.
5. The choice lives in the page address, so it can be bookmarked, and it travels with the selected area into a week or game and back.

### Should the control be in the first version?

**Yes, in this constrained form.** It is the only honest way to look at Week 14 today, and two dropdowns add little risk. I recommend **leaving out** free-form ranges (non-adjacent, or picked week by week) for now: they need overlap, length and gap checks, and make "what changed" harder to read. Overview's "Things to watch" keeps using the default comparison.

```text
Desktop
┌──────────────────────────────────────────────────────────────────────────┐
│ COMPARE WEEKS                                                            │
│ Weeks 6–9  →  Weeks 10–13     Latest four closed weeks vs the four before│
│ Week 14 is not included yet: 15 finals graded, but the     [ Change ▾ ]  │
│ report can't confirm the week is finished until Week 15 appears.         │
├──────────────────────────────────────────────────────────────────────────┤
│  (Change open)  Later range ends at [Week 13 ▾]  Weeks per range [4 ▾]   │
│                 Reset to default                                         │
└──────────────────────────────────────────────────────────────────────────┘
│ Area                 Weeks 6–9    Weeks 10–13   Change    Season to date │
│ Disruption…  ▲drop   43.0%        37.5%         −5.5 pp   41.8%          │
│                      156/363      130/347       Down      492/1,178      │
```

Table changes: the two compared ranges and the change come first; the season figure moves to the last column and is headed "Season to date" so it is not read as part of the comparison. Every period rate stays summed validated claims over summed gradable claims.
