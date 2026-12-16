// 2026 claim-health report — claim validation trend.
// Compares the latest four closed regular-season weeks with the four before
// them, per football area. Each window's rate is its summed validated claims
// over its summed eligible claims; weekly percentages are never averaged.
import type { SeasonWeek } from "@/lib/claim-health-season-api";
import { FOOTBALL_AREAS, findArea, formatFraction, regularWeekNumber, shareOf, weekPhase, weekRef } from "@/lib/claim-health-preview";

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

type OutcomeMovement = ReturnType<typeof outcomeBreakdown>[number];

const SHARE_NAME: Record<OutcomeMovement["key"], string> = {
  validated: "the share that held up",
  not_validated: "the share that missed",
  neutral_mixed: "the share with no clear result",
};

/** How one share moved between the two periods, with both displayed percentages. */
function movementPhrase(outcome: OutcomeMovement): string {
  const from = formatFraction(outcome.earlierRate);
  const to = formatFraction(outcome.latestRate);
  if (from === to) return `held at ${to}`;
  const rose = (outcome.changePoints ?? 0) > 0;
  if (Math.abs(outcome.changePoints ?? 0) < 1) return `edged ${rose ? "up" : "down"} from ${from} to ${to}`;
  return `${rose ? "rose" : "fell"} from ${from} to ${to}`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * One or two plain sentences on how the area's graded claims split differently
 * in the later period. Compares shares of claims, never raw counts, and
 * describes the arithmetic only. Null when either period has nothing to compare.
 */
export function whatChangedSummary(entry: AreaTrend): string | null {
  const [validated, missed, neutral] = outcomeBreakdown(entry);
  if (validated.changePoints === null || missed.changePoints === null || neutral.changePoints === null) return null;

  const from = formatFraction(validated.earlierRate);
  const to = formatFraction(validated.latestRate);
  if (from === to) return `About the same share of ${entry.area} claims held up: ${to} in both periods.`;

  const fell = validated.changePoints < 0;
  // The outcome that absorbed most of the movement comes first.
  const missedLeads = fell ? missed.changePoints >= neutral.changePoints : missed.changePoints <= neutral.changePoints;
  const [lead, other] = missedLeads ? [missed, neutral] : [neutral, missed];
  return (
    `A ${fell ? "smaller" : "larger"} share of ${entry.area} claims held up, ${fell ? "down" : "up"} from ${from} to ${to}. ` +
    `${capitalize(SHARE_NAME[lead.key])} ${movementPhrase(lead)}, while ${SHARE_NAME[other.key]} ${movementPhrase(other)}.`
  );
}

/** The area or areas with the largest drop between the two periods; several only on an exact tie, none when nothing fell. */
export function trendsToWatch(trend: ValidationTrend): AreaTrend[] {
  return trend.status === "ready" ? trend.areas.filter((entry) => entry.largestDrop) : [];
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

// ---------- Things to watch ----------

/** One Overview slide: an area movement between the two compared ranges, or a week's saved-pregame coverage. */
export type WatchItem =
  | { kind: "decline" | "improvement"; areas: AreaTrend[]; earlier: TrendWindow; latest: TrendWindow }
  | { kind: "saved-pregame"; week: SeasonWeek; savedPregameGraded: number; graded: number };

/** The area or areas with the largest rise that still shows as a rise at the displayed precision; several only on an exact tie. */
export function largestImprovements(trend: ValidationTrend): AreaTrend[] {
  if (trend.status !== "ready") return [];
  const rises = trend.areas.filter((entry) => formatChange(entry.changePoints).direction === "up");
  const largest = Math.max(...rises.map((entry) => entry.changePoints ?? 0));
  return rises.filter((entry) => entry.changePoints === largest);
}

/**
 * The newest week with every final accounted for and at least one graded game
 * saved before kickoff. Postseason weeks follow the regular season; regular
 * weeks follow their number; otherwise the report's own order decides.
 */
export function latestSavedPregameWeek(weeks: SeasonWeek[]): SeasonWeek | null {
  const order = (week: SeasonWeek, index: number): [number, number, number] => {
    const ref = weekRef(week);
    return [ref.phase === "postseason" ? 1 : 0, Number(regularWeekNumber(ref) ?? 0), index];
  };
  const qualifying = weeks
    .map((week, index) => ({ week, order: order(week, index) }))
    .filter(({ week }) => isAccountedFor(week) && week.summary.by_evidence.saved_pregame.graded > 0)
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2]);
  return qualifying.at(-1)?.week ?? null;
}

/** Up to three Overview slides, in a fixed order, each only when the report supports it. */
export function thingsToWatch(weeks: SeasonWeek[]): WatchItem[] {
  const trend = validationTrend(weeks);
  const items: WatchItem[] = [];
  if (trend.status === "ready") {
    const { earlier, latest } = trend;
    const declines = trendsToWatch(trend).filter((entry) => formatChange(entry.changePoints).direction === "down");
    if (declines.length > 0) items.push({ kind: "decline", areas: declines, earlier, latest });
    const improvements = largestImprovements(trend);
    if (improvements.length > 0) items.push({ kind: "improvement", areas: improvements, earlier, latest });
  }
  const week = latestSavedPregameWeek(weeks);
  if (week) {
    items.push({
      kind: "saved-pregame",
      week,
      savedPregameGraded: week.summary.by_evidence.saved_pregame.graded,
      graded: week.summary.graded,
    });
  }
  return items;
}
