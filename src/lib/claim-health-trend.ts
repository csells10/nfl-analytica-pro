// 2026 claim-health report — claim validation trend.
// Compares two adjacent, equal-length ranges of regular-season weeks per
// football area: by default the latest four closed weeks and the four before.
// Each window's rate is its summed validated claims over its summed eligible claims; weekly percentages are never averaged.
import type { AreaCounts, SeasonWeek } from "@/lib/claim-health-season-api";
import {
  FOOTBALL_AREAS,
  findArea,
  formatFraction,
  regularWeekNumber,
  shareOf,
  weekKey,
  weekPhase,
  weekRef,
  type CompareChoice,
} from "@/lib/claim-health-preview";

const DEFAULT_LENGTH = 4;

export type { CompareChoice };

/**
 * How the compared ranges were chosen: the latest closed weeks, the previous
 * ranges held while the newest closed week is not ready (one week behind),
 * older ranges still (historical), or ranges the reader picked.
 */
export type ComparisonMode = "latest" | "held" | "historical" | "custom";

export interface TrendWindow {
  firstWeek: number;
  lastWeek: number;
  /** Graded games across the window, split by evidence source. */
  graded: number;
  savedPregameGraded: number;
  reconstructedGraded: number;
  /** Claims we could grade across the window, all areas. */
  claims: number;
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

interface TrendContext {
  /** Why the latest closed weeks cannot be compared yet, e.g. "Week 14 has 1 pending final". */
  blocker: string | null;
  /** The newest regular-season week, while no later week has appeared to close it. */
  waitingWeek: number | null;
}

export type ValidationTrend =
  | ({
      status: "ready";
      mode: ComparisonMode;
      /** Weeks in each range. */
      length: number;
      /** True when the later range includes a week no later week has closed yet. */
      provisional: boolean;
      earlier: TrendWindow;
      latest: TrendWindow;
      areas: AreaTrend[];
    } & TrendContext)
  /** `needed` names the weeks the comparison is waiting on, when that range exists. */
  | ({ status: "unavailable"; needed: { firstWeek: number; lastWeek: number } | null } & TrendContext);

function plural(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
}

/** Why a week's grades are not ready to compare; null when every final is graded or marked unavailable. */
function weekBlocker(week: SeasonWeek | undefined, number: number): string | null {
  if (!week) return `Week ${number} has no report data`;
  const { finals, graded, unavailable, pending_final, pending_grading } = week.summary;
  if (pending_final > 0) return `Week ${number} has ${plural(pending_final, "pending final")}`;
  if (pending_grading > 0) return `Week ${number} has ${plural(pending_grading, "game")} pending grading`;
  if (finals === 0) return `Week ${number} has no final games yet`;
  if (graded + unavailable !== finals) return `Week ${number} has finals that are neither graded nor marked unavailable`;
  return null;
}

/** Every final game accounted for: graded or unavailable, none pending. */
function isAccountedFor(week: SeasonWeek): boolean {
  return weekBlocker(week, 0) === null;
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
 * Closure, separate from grading readiness: the newest regular-season week the
 * report shows to be past. That is the newest one when a postseason week has
 * appeared, otherwise the one before the newest.
 */
function lastClosedWeek(weeks: SeasonWeek[], newest: number): number {
  const postseasonSeen = weeks.some((week) => weekPhase(week.season_phase) === "postseason");
  return postseasonSeen ? newest : newest - 1;
}

/** The newest week in a contiguous range that is not ready; null when every week is. */
function rangeBlocker(byNumber: Map<number, SeasonWeek>, firstWeek: number, lastWeek: number): string | null {
  if (firstWeek < 1) return "Not enough earlier weeks";
  for (let number = lastWeek; number >= firstWeek; number -= 1) {
    const blocker = weekBlocker(byNumber.get(number), number);
    if (blocker) return blocker;
  }
  return null;
}

function weeksInRange(byNumber: Map<number, SeasonWeek>, firstWeek: number, length: number): SeasonWeek[] {
  return Array.from({ length }, (_, index) => byNumber.get(firstWeek + index)).filter(
    (week): week is SeasonWeek => week !== undefined,
  );
}

function windowOf(weeks: SeasonWeek[], firstWeek: number): TrendWindow {
  const sum = (pick: (week: SeasonWeek) => number) => weeks.reduce((total, week) => total + pick(week), 0);
  return {
    firstWeek,
    lastWeek: firstWeek + weeks.length - 1,
    graded: sum((week) => week.summary.graded),
    savedPregameGraded: sum((week) => week.summary.by_evidence.saved_pregame.graded),
    reconstructedGraded: sum((week) => week.summary.by_evidence.reconstructed.graded),
    claims: sum((week) => week.summary.claims.eligible),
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

/** Two adjacent, equal-length ranges ending at `endWeek`, each rate from its summed counts. */
function compareRanges(byNumber: Map<number, SeasonWeek>, endWeek: number, length: number, provisional: boolean) {
  const firstWeek = endWeek - 2 * length + 1;
  const earlierWeeks = weeksInRange(byNumber, firstWeek, length);
  const latestWeeks = weeksInRange(byNumber, firstWeek + length, length);
  const areas = FOOTBALL_AREAS.map((area) => {
    const earlier = windowRate(earlierWeeks, area);
    const latest = windowRate(latestWeeks, area);
    return { area, earlier, latest, changePoints: changeInPoints(earlier, latest) };
  });
  const drops = areas.flatMap((entry) => (entry.changePoints !== null && entry.changePoints < 0 ? [entry.changePoints] : []));
  // A provisional range can rest on a single game, so it names no largest drop.
  const largestDrop = drops.length > 0 && !provisional ? Math.min(...drops) : null;
  return {
    length,
    provisional,
    earlier: windowOf(earlierWeeks, firstWeek),
    latest: windowOf(latestWeeks, firstWeek + length),
    areas: areas.map((entry) => ({ ...entry, largestDrop: entry.changePoints === largestDrop && largestDrop !== null })),
  };
}

/**
 * The comparison the report shows. Without a choice it is automatic: the
 * latest four closed weeks against the four before; when those are not ready
 * the newest earlier ranges that are, kept contiguous. A valid custom choice
 * is used as given; an unusable one falls back to the automatic comparison.
 */
export function validationTrend(weeks: SeasonWeek[], choice?: CompareChoice | null): ValidationTrend {
  const byNumber = regularWeeksByNumber(weeks);
  if (byNumber.size === 0) return { status: "unavailable", needed: null, blocker: null, waitingWeek: null };

  const newest = Math.max(...byNumber.keys());
  const closed = lastClosedWeek(weeks, newest);
  const waitingWeek = closed < newest ? newest : null;
  const span = 2 * DEFAULT_LENGTH;
  const blocker = closed >= span ? rangeBlocker(byNumber, closed - span + 1, closed) : null;
  const context: TrendContext = { blocker, waitingWeek };

  if (choice && rangeBlocker(byNumber, choice.endWeek - 2 * choice.length + 1, choice.endWeek) === null) {
    return { status: "ready", mode: "custom", ...compareRanges(byNumber, choice.endWeek, choice.length, choice.endWeek > closed), ...context };
  }

  // The eight labels must be contiguous: no gaps skipped, no other weeks substituted.
  for (let endWeek = closed; endWeek >= span; endWeek -= 1) {
    if (rangeBlocker(byNumber, endWeek - span + 1, endWeek) !== null) continue;
    const behind = closed - endWeek;
    const mode: ComparisonMode = behind === 0 ? "latest" : behind === 1 ? "held" : "historical";
    return { status: "ready", mode, ...compareRanges(byNumber, endWeek, DEFAULT_LENGTH, false), ...context };
  }
  return { status: "unavailable", needed: closed >= span ? { firstWeek: closed - span + 1, lastWeek: closed } : null, ...context };
}

export interface CompareOption {
  endWeek: number;
  available: boolean;
  /** Why the week cannot end the later range; null when it can. */
  reason: string | null;
  /** True for the newest week while no later week has closed it. */
  provisional: boolean;
  /** What the week itself holds in the report: graded finals and claims we could grade. */
  gradedFinals: number;
  claims: number;
}

/** Every regular-season week as a possible end of the later range, for ranges of the given length. */
export function comparisonOptions(weeks: SeasonWeek[], length: number): CompareOption[] {
  const byNumber = regularWeeksByNumber(weeks);
  if (byNumber.size === 0) return [];
  const closed = lastClosedWeek(weeks, Math.max(...byNumber.keys()));
  return [...byNumber.entries()]
    .sort(([a], [b]) => a - b)
    .map(([endWeek, week]) => {
      const reason = rangeBlocker(byNumber, endWeek - 2 * length + 1, endWeek);
      return {
        endWeek,
        available: reason === null,
        reason,
        provisional: endWeek > closed,
        gradedFinals: week.summary.graded,
        claims: week.summary.claims.eligible,
      };
    });
}

// ---------- Weekly timeline ----------

/** A week's place on an area's timeline: a rate, or one of three distinct gaps. */
export type WeekSlotState = "rate" | "pending" | "no-claims" | "no-report";

export const SLOT_STATE_LABEL: Record<Exclude<WeekSlotState, "rate">, string> = {
  "no-report": "No report data",
  pending: "Pending",
  "no-claims": "No claims could be graded",
};

export interface WeekSlot {
  key: string;
  label: string;
  /** Axis label: the week number, or initials for a postseason week. */
  short: string;
  /** Null when the response has no row for this week; it still keeps its place. */
  week: SeasonWeek | null;
  state: WeekSlotState;
  counts: AreaCounts | null;
  range: "earlier" | "latest" | null;
  graded: number;
  savedPregameGraded: number;
  reconstructedGraded: number;
}

function slotState(week: SeasonWeek, counts: AreaCounts | null): WeekSlotState {
  if (week.summary.pending_final > 0 || week.summary.pending_grading > 0) return "pending";
  return counts && counts.eligible > 0 ? "rate" : "no-claims";
}

function rangeOf(number: number, trend: ValidationTrend): WeekSlot["range"] {
  if (trend.status !== "ready") return null;
  const within = (window: TrendWindow) => number >= window.firstWeek && number <= window.lastWeek;
  return within(trend.earlier) ? "earlier" : within(trend.latest) ? "latest" : null;
}

function slotFor(week: SeasonWeek, area: string, short: string, range: WeekSlot["range"]): WeekSlot {
  const counts = findArea(week.summary.areas, area);
  return {
    key: weekKey(weekRef(week)),
    label: week.week_label,
    short,
    week,
    state: slotState(week, counts),
    counts,
    range,
    graded: week.summary.graded,
    savedPregameGraded: week.summary.by_evidence.saved_pregame.graded,
    reconstructedGraded: week.summary.by_evidence.reconstructed.graded,
  };
}

/**
 * One area's season in order: every regular-season week from Week 1 to the
 * newest (a week missing from the response keeps its place), then the other
 * weeks in the report's own order.
 */
export function areaTimeline(weeks: SeasonWeek[], area: string, trend: ValidationTrend): WeekSlot[] {
  const byNumber = regularWeeksByNumber(weeks);
  const newest = byNumber.size > 0 ? Math.max(...byNumber.keys()) : 0;
  const regular = Array.from({ length: newest }, (_, index): WeekSlot => {
    const number = index + 1;
    const week = byNumber.get(number);
    const range = rangeOf(number, trend);
    if (week) return slotFor(week, area, String(number), range);
    const label = `Week ${number}`;
    return {
      key: weekKey({ phase: "regular", label }), label, short: String(number), week: null, state: "no-report",
      counts: null, range, graded: 0, savedPregameGraded: 0, reconstructedGraded: 0,
    };
  });
  const initials = (label: string) => label.split(/\s+/).map((word) => word.charAt(0).toUpperCase()).join("");
  const others = weeks
    .filter((week) => regularWeekNumber(weekRef(week)) === null)
    .map((week) => slotFor(week, area, initials(week.week_label), null));
  return [...regular, ...others];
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

/** A window's graded games by evidence source, e.g. "Weeks 10–13: 1 saved pregame · 55 reconstructed graded games". */
export function coverageNote(window: TrendWindow): string {
  return `${weekRangeLabel(window)}: ${window.savedPregameGraded.toLocaleString()} saved pregame · ${window.reconstructedGraded.toLocaleString()} reconstructed graded games`;
}

// ---------- Things to watch ----------

/** One Overview slide: an area movement between the two compared ranges, or a week's saved-pregame coverage. */
export type WatchItem =
  | { kind: "decline" | "improvement"; areas: AreaTrend[]; earlier: TrendWindow; latest: TrendWindow; mode: ComparisonMode }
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
    const { earlier, latest, mode } = trend;
    const declines = trendsToWatch(trend).filter((entry) => formatChange(entry.changePoints).direction === "down");
    if (declines.length > 0) items.push({ kind: "decline", areas: declines, earlier, latest, mode });
    const improvements = largestImprovements(trend);
    if (improvements.length > 0) items.push({ kind: "improvement", areas: improvements, earlier, latest, mode });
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
