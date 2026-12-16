// 2026 claim-health report — display helpers over the live season endpoint.
// Counts and rates come from the server as-is. The helpers here only format
// them, order areas for display and build addresses; nothing is re-counted.
import type { AreaCounts, ClaimCounts, SeasonWeek, WeekPhase } from "@/lib/claim-health-season-api";

// ---------- Rates ----------

/** A server fraction as "61.8%", or an em dash when the server sent no rate. */
export function formatFraction(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : "—";
}

/** One server count as a share of another; null for a zero denominator. */
export function shareOf(count: number, of: number): number | null {
  return of > 0 ? count / of : null;
}

// ---------- Football areas ----------

export const FOOTBALL_AREAS: readonly string[] = [
  "Scoring Efficiency",
  "Offensive Output",
  "Defensive Control",
  "Disruption and Turnovers",
];

export function areaSlug(area: string): string {
  return area
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The football area a link names, or null when the value is not one of them. */
export function areaFromSlug(slug: string | null): string | null {
  if (!slug) return null;
  return FOOTBALL_AREAS.find((area) => areaSlug(area) === slug) ?? null;
}

export function findArea(areas: AreaCounts[] | undefined, area: string): AreaCounts | null {
  return areas?.find((entry) => entry.area === area) ?? null;
}

function hasRate(counts: ClaimCounts): counts is ClaimCounts & { validation_rate: number } {
  return counts.eligible > 0 && typeof counts.validation_rate === "number";
}

/** Areas that have a rate, lowest validation rate first. Descriptive order only. */
export function rankAreas(areas: AreaCounts[]): AreaCounts[] {
  return areas.filter(hasRate).sort((a, b) => (a.validation_rate ?? 0) - (b.validation_rate ?? 0));
}

/** Areas in the standard football order, for a single game. */
export function orderAreas(areas: AreaCounts[]): AreaCounts[] {
  const position = (area: string) => {
    const index = FOOTBALL_AREAS.indexOf(area);
    return index === -1 ? FOOTBALL_AREAS.length : index;
  };
  return [...areas].sort((a, b) => position(a.area) - position(b.area));
}

function lowestAreas(areas: AreaCounts[]): string[] {
  const ranked = rankAreas(areas);
  if (ranked.length === 0) return [];
  const lowest = ranked[0].validation_rate;
  return ranked.filter((entry) => entry.validation_rate === lowest).map((entry) => entry.area);
}

export interface AreaWeekResult {
  week: SeasonWeek;
  /** The area's server counts that week; null when the week reports none. */
  counts: AreaCounts | null;
  /** True when this area had the lowest rate of all areas that week. */
  lowest: boolean;
}

/** One area's results for every week, in the order the server lists them. */
export function areaByWeek(weeks: SeasonWeek[], area: string): AreaWeekResult[] {
  return weeks.map((week) => ({
    week,
    counts: findArea(week.summary.areas, area),
    lowest: lowestAreas(week.summary.areas).includes(area),
  }));
}

/** In how many graded weeks an area had the lowest validation rate. */
export function lowestWeekCount(weeks: SeasonWeek[], area: string): { lowest: number; gradedWeeks: number } {
  const graded = weeks.filter((week) => week.summary.graded > 0);
  return {
    lowest: graded.filter((week) => lowestAreas(week.summary.areas).includes(area)).length,
    gradedWeeks: graded.length,
  };
}

// ---------- Weeks ----------
// A week is identified by its phase and its league label together.

export interface WeekRef {
  phase: WeekPhase;
  label: string;
}

export function weekPhase(seasonPhase: string | null | undefined): WeekPhase {
  return /post/i.test(seasonPhase ?? "") ? "postseason" : "regular";
}

export function weekRef(week: { season_phase: string; week_label: string }): WeekRef {
  return { phase: weekPhase(week.season_phase), label: week.week_label };
}

export function weekKey(week: WeekRef): string {
  return `${week.phase}-${areaSlug(week.label)}`;
}

/** The number in a regular-season "Week 4" label, used for short links. */
export function regularWeekNumber(week: WeekRef): string | null {
  if (week.phase !== "regular") return null;
  return /^(?:week\s*)?(\d+)$/i.exec(week.label.trim())?.[1] ?? null;
}

/**
 * The week an address names. `week=4` is a regular-season week and is matched
 * against the season's own labels; `phase=…&week=<label>` is used as written.
 */
export function weekFromParams(params: URLSearchParams, weeks: SeasonWeek[]): WeekRef | null {
  const raw = params.get("week")?.trim();
  if (!raw) return null;
  const phaseParam = params.get("phase");
  if (/^\d+$/.test(raw) && phaseParam !== "postseason") {
    const match = weeks.map(weekRef).find((week) => regularWeekNumber(week) === String(Number(raw)));
    return match ?? null;
  }
  if (phaseParam === "regular" || phaseParam === "postseason") return { phase: phaseParam, label: raw };
  const byLabel = weeks.map(weekRef).filter((week) => week.label === raw);
  return byLabel.length === 1 ? byLabel[0] : null;
}

// ---------- Capture time ----------

/** A stored capture instant in US Eastern time with its zone, e.g. "Dec 10, 2026, 7:31:36 PM EST". */
export function formatCaptureTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;
  return instant.toLocaleString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });
}

// ---------- Compared weeks ----------

/** A custom comparison: the later range's last regular-season week and the weeks in each range. */
export interface CompareChoice {
  endWeek: number;
  length: number;
}

export const RANGE_LENGTHS: readonly number[] = [2, 3, 4];

/** The custom comparison an address names; null unless both values are well formed. */
export function compareFromParams(params: URLSearchParams): CompareChoice | null {
  const end = params.get("end") ?? "";
  const length = Number(params.get("len"));
  if (!/^[1-9]\d?$/.test(end) || !RANGE_LENGTHS.includes(length)) return null;
  return { endWeek: Number(end), length };
}

// ---------- Links ----------

export const PREVIEW_REPORT = "2026";

/** The two season-level views. Weeks and games sit below them. */
export type ReportView = "overview" | "trends";

/** The season view an address names. A selected area belongs to Claim Trends, so older area links still open it. */
export function reportView(params: URLSearchParams): ReportView {
  return params.get("view") === "trends" || areaFromSlug(params.get("area")) ? "trends" : "overview";
}

/**
 * Address of a report level. The full stored game_id is used for games; the
 * selected area travels with it. A season address with an area is Claim Trends.
 */
export function previewHref(
  target: { week?: WeekRef; gameId?: string; area?: string | null; view?: ReportView; compare?: CompareChoice | null } = {},
): string {
  const params = new URLSearchParams({ report: PREVIEW_REPORT });
  const seasonLevel = !target.week && !target.gameId;
  if (seasonLevel && (target.view === "trends" || target.area)) params.set("view", "trends");
  if (target.week) {
    const number = regularWeekNumber(target.week);
    if (number) {
      params.set("week", number);
    } else {
      params.set("phase", target.week.phase);
      params.set("week", target.week.label);
    }
  }
  if (target.gameId) params.set("game", target.gameId);
  if (target.area) params.set("area", areaSlug(target.area));
  // Only a custom comparison is written, so default addresses keep rolling forward.
  if (target.compare && target.view !== "overview") {
    params.set("end", String(target.compare.endWeek));
    params.set("len", String(target.compare.length));
  }
  return `/admin/claim-health?${params.toString()}`;
}
