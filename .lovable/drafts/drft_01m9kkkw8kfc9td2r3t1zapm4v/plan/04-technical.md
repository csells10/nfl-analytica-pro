## Technical details

- `src/lib/claim-health-trend.ts`: `validationTrend(weeks, choice?)` takes an optional `{ endWeek, length }`; without it the result is identical to today. Add `comparisonOptions(weeks)` (selectable end weeks, each with a reason when not selectable), `excludedWeekReason(weeks)` and a blocking-week reason on the unavailable status. Period rates keep using `windowRate` (summed counts). Add `areaTimeline(weeks, area, trend)` returning per-week state: `rate | no-claims | pending`, in-range flag, graded games by evidence.
- `src/lib/claim-health-preview.ts`: `previewHref` and a `compareFromParams` reader for `end` and `len` (strictly validated; invalid or default values are dropped so default addresses stay as they are). Carried on week/game links alongside `area`.
- `src/components/admin/HistoricalPreview.tsx`: `CompareWeeks` control (native selects, labelled, in a disclosure), reordered trend table, `WeeklyTimeline` (CSS columns and bands, no chart library, `role="img"` with a text summary), figures table replacing `WeeklyHistory`/`AreaWeekRow` while keeping the `area-week-*` links.
- Counting stays in `src/lib`; components only render. No API, type or cache-key changes.
- Tests in `src/test/claim-health-preview.test.tsx`: default unchanged against the recorded checkpoint; custom end week and length sum correctly; newest fully graded week selectable with caution; pending weeks not selectable with reason; blocking-week message; invalid address values fall back to default; reset; timeline gaps for no-claims and pending weeks; week links keep area and comparison; phone row content.
- Checks: focused tests, type check, build, and a fixture page at 1280px and 375px in both themes. The signed-in dev preview needs your session.
- Memory note for the 2026 report is updated with the new Claim Trends reading order.

## Optional ideas (not in this plan)

- Free-form or non-adjacent ranges.
- Let Overview's "Things to watch" follow a custom comparison.
- A backend "week complete" marker to replace the next-week rule.
