// 2026 Historical Preview — read-only summaries over a frozen export of
// GameLens_dev.claim_health_games. Every total and rate is counted from the
// game rows; nothing here is typed in or recalculated from football metrics.

export type EvidenceSource = "saved_pregame" | "reconstructed" | "unavailable";
export type PickStatus = "pick" | "no_pick" | "unavailable";
export type PickResult = "correct" | "incorrect" | null;
export type ClaimGrade = "validated" | "not_validated" | "neutral_mixed" | "unavailable";
export type PickOutcome = "correct" | "incorrect" | "no_pick" | "undecided" | "unavailable";

export interface PreviewClaim {
  claim_id: string;
  core_area: string;
  claim_text: string | null;
  grade: ClaimGrade;
}

export interface PreviewGame {
  game_id: string;
  season: number;
  week: number;
  week_label: string;
  season_phase: string;
  game_date: string;
  away_team: string;
  home_team: string;
  away_score: number | null;
  home_score: number | null;
  status: string;
  evidence_source: EvidenceSource;
  graded: boolean;
  pick_status: PickStatus;
  picked_team: string | null;
  pick_result: PickResult;
  profile_strength_label: string | null;
  outcome_confidence_label: string | null;
  claims: PreviewClaim[];
}

export interface PreviewExport {
  source_table: string;
  season: number;
  through_date: string;
  exported_at: string;
  games: PreviewGame[];
}

/** Totals the frozen export through Dec 6, 2026 must reconcile to. */
export const EXPECTED_TOTALS = { finals: 192, graded: 176, claims: 5309 } as const;

const EVIDENCE_SOURCES: readonly string[] = ["saved_pregame", "reconstructed", "unavailable"];
const PICK_STATUSES: readonly string[] = ["pick", "no_pick", "unavailable"];
const CLAIM_GRADES: readonly string[] = ["validated", "not_validated", "neutral_mixed", "unavailable"];

const AREA_ORDER: readonly string[] = [
  "Scoring Efficiency",
  "Offensive Output",
  "Defensive Control",
  "Disruption and Turnovers",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidGame(value: unknown): value is PreviewGame {
  if (!isRecord(value)) return false;
  return (
    typeof value.game_id === "string" &&
    typeof value.week === "number" &&
    typeof value.away_team === "string" &&
    typeof value.home_team === "string" &&
    typeof value.graded === "boolean" &&
    EVIDENCE_SOURCES.includes(String(value.evidence_source)) &&
    PICK_STATUSES.includes(String(value.pick_status)) &&
    Array.isArray(value.claims) &&
    value.claims.every((c) => isRecord(c) && CLAIM_GRADES.includes(String(c.grade)))
  );
}

/** Returns the export when its shape is supported, otherwise null. */
export function parsePreviewExport(raw: unknown): PreviewExport | null {
  if (!isRecord(raw) || !Array.isArray(raw.games)) return null;
  if (!raw.games.every(isValidGame)) return null;
  return raw as unknown as PreviewExport;
}

export interface Reconciliation {
  ok: boolean;
  finals: number;
  graded: number;
  claims: number;
  duplicateGameIds: number;
}

export function reconcileExport(
  data: PreviewExport,
  expected: { finals: number; graded: number; claims: number } = EXPECTED_TOTALS,
): Reconciliation {
  const finals = data.games.length;
  const graded = data.games.filter((g) => g.graded).length;
  const claims = data.games.reduce((sum, g) => sum + g.claims.length, 0);
  const duplicateGameIds = finals - new Set(data.games.map((g) => g.game_id)).size;
  const ok =
    finals === expected.finals &&
    graded === expected.graded &&
    claims === expected.claims &&
    duplicateGameIds === 0;
  return { ok, finals, graded, claims, duplicateGameIds };
}

// ---------- Rates ----------

/** A zero denominator has no rate. */
export function rate(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

/** "62.5%" or an em dash when there is nothing to divide by. */
export function formatRate(numerator: number, denominator: number): string {
  const value = rate(numerator, denominator);
  return value === null ? "—" : `${(value * 100).toFixed(1)}%`;
}

// ---------- Counts ----------

export interface ClaimCounts {
  total: number;
  validated: number;
  missed: number;
  neutralMixed: number;
  unavailable: number;
  /** Graded claims that count toward validation: everything except unavailable. */
  eligible: number;
}

export function countClaims(claims: PreviewClaim[]): ClaimCounts {
  const counts: ClaimCounts = { total: 0, validated: 0, missed: 0, neutralMixed: 0, unavailable: 0, eligible: 0 };
  for (const claim of claims) {
    counts.total += 1;
    if (claim.grade === "validated") counts.validated += 1;
    else if (claim.grade === "not_validated") counts.missed += 1;
    else if (claim.grade === "neutral_mixed") counts.neutralMixed += 1;
    else counts.unavailable += 1;
  }
  counts.eligible = counts.total - counts.unavailable;
  return counts;
}

export function pickOutcome(game: PreviewGame): PickOutcome {
  if (game.pick_status === "unavailable") return "unavailable";
  if (game.pick_status === "no_pick") return "no_pick";
  if (game.pick_result === "correct") return "correct";
  if (game.pick_result === "incorrect") return "incorrect";
  return "undecided";
}

export interface PickCounts {
  correct: number;
  incorrect: number;
  noPick: number;
  undecided: number;
  /** Picks that count toward accuracy: correct plus incorrect. */
  decided: number;
}

export interface GroupSummary {
  finals: number;
  graded: number;
  claims: ClaimCounts;
  picks: PickCounts;
}

export function summarizeGames(games: PreviewGame[]): GroupSummary {
  const picks: PickCounts = { correct: 0, incorrect: 0, noPick: 0, undecided: 0, decided: 0 };
  for (const game of games) {
    const outcome = pickOutcome(game);
    if (outcome === "correct") picks.correct += 1;
    else if (outcome === "incorrect") picks.incorrect += 1;
    else if (outcome === "no_pick") picks.noPick += 1;
    else if (outcome === "undecided") picks.undecided += 1;
  }
  picks.decided = picks.correct + picks.incorrect;
  return {
    finals: games.length,
    graded: games.filter((g) => g.graded).length,
    claims: countClaims(games.flatMap((g) => g.claims)),
    picks,
  };
}

export interface SourceSplit {
  savedPregame: GroupSummary;
  reconstructed: GroupSummary;
  unavailable: GroupSummary;
}

/** Saved-pregame and reconstructed results are always summarized apart. */
export function splitBySource(games: PreviewGame[]): SourceSplit {
  const of = (source: EvidenceSource) => summarizeGames(games.filter((g) => g.evidence_source === source));
  return { savedPregame: of("saved_pregame"), reconstructed: of("reconstructed"), unavailable: of("unavailable") };
}

export interface WeekSummary {
  week: number;
  label: string;
  games: PreviewGame[];
  all: GroupSummary;
  bySource: SourceSplit;
}

export function summarizeWeeks(data: PreviewExport): WeekSummary[] {
  const byWeek = new Map<number, PreviewGame[]>();
  for (const game of data.games) {
    const list = byWeek.get(game.week) ?? [];
    list.push(game);
    byWeek.set(game.week, list);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => a - b)
    .map(([week, games]) => ({
      week,
      label: games[0].week_label || `Week ${week}`,
      games,
      all: summarizeGames(games),
      bySource: splitBySource(games),
    }));
}

export interface AreaResult {
  area: string;
  validated: number;
  eligible: number;
}

/** Validated of eligible claims per football area, in the standard area order. */
export function areaBreakdown(game: PreviewGame): AreaResult[] {
  const byArea = new Map<string, PreviewClaim[]>();
  for (const claim of game.claims) {
    const list = byArea.get(claim.core_area) ?? [];
    list.push(claim);
    byArea.set(claim.core_area, list);
  }
  const position = (area: string) => {
    const index = AREA_ORDER.indexOf(area);
    return index === -1 ? AREA_ORDER.length : index;
  };
  return [...byArea.entries()]
    .sort(([a], [b]) => position(a) - position(b))
    .map(([area, claims]) => {
      const counts = countClaims(claims);
      return { area, validated: counts.validated, eligible: counts.eligible };
    });
}

export function findGame(data: PreviewExport, gameId: string | null): PreviewGame | null {
  if (!gameId) return null;
  return data.games.find((g) => g.game_id === gameId) ?? null;
}

// ---------- Links ----------

export const PREVIEW_REPORT = "2026";

/** Address of a preview level. The full stored game_id is used for games. */
export function previewHref(target: { week?: number; gameId?: string } = {}): string {
  const params = new URLSearchParams({ report: PREVIEW_REPORT });
  if (target.week !== undefined) params.set("week", String(target.week));
  if (target.gameId) params.set("game", target.gameId);
  return `/admin/claim-health?${params.toString()}`;
}
