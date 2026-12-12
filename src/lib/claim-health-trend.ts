// 2026 claim-health report — claim validation trend.
// Compares the latest four closed regular-season weeks with the four before
// them, per football area. Each window's rate is its summed validated claims
// over its summed eligible claims; weekly percentages are never averaged.
import type { SeasonWeek } from "@/lib/claim-health-season-api";
import { FOOTBALL_AREAS, findArea, regularWeekNumber, shareOf, weekPhase, weekRef } from "@/lib/claim-health-preview";

const WINDOW_WEEKS = 4;

export interface TrendWindow {
  firstWeek: number;
  lastWeek: number;
  /** Graded games across the window, and how many of them were saved pregame. */
  graded: number;
  savedPregameGraded: number;
}

export interface WindowRate {
  validated: number;
  not_validated: number;
  neutral_mixed: number;
  eligible: number;
  /** validated / eligible across the window; null when nothing was eligible. */
  rate: number | null;
}

export interface AreaTrend {
  area: string;
  earlier: WindowRate;
  latest: WindowRate;
  /** Latest rate minus earlier rate, in percentage points; null when either rate is missing. */
  changePoints: number | null;
  largestDrop: boolean;
}

export type ValidationTrend =
  | { status: "ready"; earlier: TrendWindow; latest: TrendWindow; areas: AreaTrend[] }
  /** `needed` names the eight weeks the comparison is waiting on, when that range exists. */
  | { status: "unavailable"; needed: { firstWeek: number; lastWeek: number } | null };

/** Every final game accounted for: graded or unavailable, none pending. */
function isAccountedFor(week: SeasonWeek): boolean {
  const { finals, graded, unavailable, pending_final, pending_grading } = week.summary;
  return finals > 0 && pending_final === 0 && pending_grading === 0 && graded + unavailable === finals;
}

function regularWeeksByNumber(weeks: SeasonWeek[]): Map<number, SeasonWeek> {
  const byNumber = new Map<number, SeasonWeek>();
  for (const week of weeks) {
    const number = regularWeekNumber(weekRef(week));
    if (number !== null) byNumber.set(Number(number), week);
  }
  return byNumber;
}

/**
 * The newest regular-season week the report shows to be past: the newest one
 * when a postseason week has appeared, otherwise the one before the newest.
 */
function lastClosedWeek(weeks: SeasonWeek[], newest: number): number {
  const postseasonSeen = weeks.some((week) => weekPhase(week.season_phase) === "postseason");
  return postseasonSeen ? newest : newest - 1;
}

function windowOf(weeks: SeasonWeek[], firstWeek: number): TrendWindow {
  return {
    firstWeek,
    lastWeek: firstWeek + weeks.length - 1,
    graded: weeks.reduce((sum, week) => sum + week.summary.graded, 0),
    savedPregameGraded: weeks.reduce((sum, week) => sum + week.summary.by_evidence.saved_pregame.graded, 0),
  };
}

function windowRate(weeks: SeasonWeek[], area: string): WindowRate {
  const counts = weeks.map((week) => findArea(week.summary.areas, area));
  const validated = counts.reduce((sum, entry) => sum + (entry?.validated ?? 0), 0);
  const not_validated = counts.reduce((sum, entry) => sum + (entry?.not_validated ?? 0), 0);
  const neutral_mixed = counts.reduce((sum, entry) => sum + (entry?.neutral_mixed ?? 0), 0);
  const eligible = counts.reduce((sum, entry) => sum + (entry?.eligible ?? 0), 0);
  return { validated, not_validated, neutral_mixed, eligible, rate: shareOf(validated, eligible) };
}

function changeInPoints(earlier: WindowRate, latest: WindowRate): number | null {
  return earlier.rate === null || latest.rate === null ? null : (latest.rate - earlier.rate) * 100;
}

export function validationTrend(weeks: SeasonWeek[]): ValidationTrend {
  const byNumber = regularWeeksByNumber(weeks);
  if (byNumber.size === 0) return { status: "unavailable", needed: null };

  const lastWeek = lastClosedWeek(weeks, Math.max(...byNumber.keys()));
  const firstWeek = lastWeek - 2 * WINDOW_WEEKS + 1;
  if (firstWeek < 1) return { status: "unavailable", needed: null };

  // The exact eight labels are required: no gaps skipped, no other weeks substituted.
  const expected = Array.from({ length: 2 * WINDOW_WEEKS }, (_, index) => byNumber.get(firstWeek + index));
  const range = expected.filter((week): week is SeasonWeek => week !== undefined && isAccountedFor(week));
  if (range.length < expected.length) return { status: "unavailable", needed: { firstWeek, lastWeek } };

  const earlierWeeks = range.slice(0, WINDOW_WEEKS);
  const latestWeeks = range.slice(WINDOW_WEEKS);
  const areas = FOOTBALL_AREAS.map((area) => {
    const earlier = windowRate(earlierWeeks, area);
    const latest = windowRate(latestWeeks, area);
    return { area, earlier, latest, changePoints: changeInPoints(earlier, latest) };
  });
  const drops = areas.flatMap((entry) => (entry.changePoints !== null && entry.changePoints < 0 ? [entry.changePoints] : []));
  const largestDrop = drops.length > 0 ? Math.min(...drops) : null;

  return {
    status: "ready",
    earlier: windowOf(earlierWeeks, firstWeek),
    latest: windowOf(latestWeeks, firstWeek + WINDOW_WEEKS),
    areas: areas.map((entry) => ({ ...entry, largestDrop: entry.changePoints === largestDrop && largestDrop !== null })),
  };
}

// ---------- Display ----------

export function outcomeBreakdown(entry: AreaTrend) {
  const outcomes = [
    { key: "validated", label: "Validated" },
    { key: "not_validated", label: "Missed" },
    { key: "neutral_mixed", label: "Neutral / mixed" },
  ] as const;
  return outcomes.map(({ key, label }) => {
    const earlierCount = entry.earlier[key];
    const latestCount = entry.latest[key];
    const earlierRate = shareOf(earlierCount, entry.earlier.eligible);
    const latestRate = shareOf(latestCount, entry.latest.eligible);
    return {
      key, label, earlierCount, latestCount, earlierRate, latestRate,
      changePoints: earlierRate === null || latestRate === null ? null : (latestRate - earlierRate) * 100,
    };
  });
}

/** Describes only the relative movement in outcome shares, not its cause. */
export function outcomeMovementSummary(entry: AreaTrend): string | null {
  const outcomes = outcomeBreakdown(entry);
  const missed = outcomes.find((outcome) => outcome.key === "not_validated")?.changePoints;
  const neutral = outcomes.find((outcome) => outcome.key === "neutral_mixed")?.changePoints;
  if (missed == null || neutral == null) return null;
  if (neutral > 0 && neutral > missed) return "Neutral / mixed rose more than misses.";
  if (missed > 0 && missed > neutral) return "Misses rose more than neutral / mixed.";
  return null;
}

export function weekRangeLabel(range: { firstWeek: number; lastWeek: number }): string {
  return `Weeks ${range.firstWeek}–${range.lastWeek}`;
}

export type ChangeDirection = "up" | "down" | "flat";

/** A change as signed points with its direction, e.g. "−1.1 pp"; em dash and no direction when there is none. */
export function formatChange(points: number | null): { text: string; direction: ChangeDirection | null } {
  if (points === null) return { text: "—", direction: null };
  const rounded = Math.abs(points).toFixed(1);
  if (Number(rounded) === 0) return { text: "0.0 pp", direction: "flat" };
  return points < 0 ? { text: `−${rounded} pp`, direction: "down" } : { text: `+${rounded} pp`, direction: "up" };
}

/** How much of a window's graded sample was saved before kickoff. */
export function coverageNote(window: TrendWindow): string {
  const label = weekRangeLabel(window);
  if (window.savedPregameGraded === 0) return `${label} are based on reconstructed grades.`;
  return `${label} include ${window.savedPregameGraded.toLocaleString()} saved-pregame of ${window.graded.toLocaleString()} graded games.`;
}
