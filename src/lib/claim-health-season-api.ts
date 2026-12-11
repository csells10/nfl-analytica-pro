// 2026 claim-health report — read-only client for the season endpoint.
// This route alone talks to the tagged dev candidate; every other request in
// the app keeps using API_BASE. The backend enforces the admin role.
import { useQuery } from "@tanstack/react-query";
import { getAuthToken } from "@/lib/firebase";
import { ApiError } from "@/lib/nfl-api";

/** Fixed dev-candidate origin for the season claim-health route only. */
export const CLAIM_HEALTH_DEV_ORIGIN =
  "https://claim-health-2026-3f4f---nfl-games-app-dev-ids7lwjjta-uc.a.run.app";
export const CLAIM_HEALTH_SEASON = 2026;

const ROUTE = "/admin/gamelens/claim-health/season";

// ---------- Contract ----------

export type EvidenceSource = "saved_pregame" | "reconstructed" | "unavailable";
export type ClaimGrade = "validated" | "not_validated" | "neutral_mixed" | "unavailable";
export type ReportStatus = "graded" | "unavailable" | "pending_final" | "pending_grading";
export type PickOutcome = "correct" | "incorrect" | "no_pick" | "undecided" | "unavailable" | "pending";
export type WeekPhase = "regular" | "postseason";

export interface ClaimCounts {
  total: number;
  eligible: number;
  validated: number;
  not_validated: number;
  neutral_mixed: number;
  unavailable: number;
  /** Fraction of eligible claims validated; null when nothing is eligible. */
  validation_rate: number | null;
}

export interface AreaCounts extends ClaimCounts {
  area: string;
}

export interface PickCounts {
  correct: number;
  incorrect: number;
  no_pick: number;
  undecided: number;
  unavailable: number;
  decided: number;
  /** Fraction of decided picks that were correct; null when none are decided. */
  accuracy: number | null;
}

export interface BasicSummary {
  games: number;
  finals: number;
  graded: number;
  pending_final: number;
  pending_grading: number;
  unavailable: number;
  claims: ClaimCounts;
  picks: PickCounts;
  areas?: AreaCounts[];
}

export interface Summary extends BasicSummary {
  areas: AreaCounts[];
  by_evidence: Record<EvidenceSource, BasicSummary>;
  claims_by_pick: { correct: ClaimCounts; incorrect: ClaimCounts };
}

export interface SeasonWeek {
  season_phase: string;
  week_label: string;
  summary: Summary;
}

export interface ReportGame {
  game_id: string;
  season_phase: string;
  week_label: string;
  game_date: string | null;
  away_team: string;
  home_team: string;
  game_status: string | null;
  is_final: boolean;
  away_score: number | null;
  home_score: number | null;
  actual_winner: string | null;
  graded: boolean;
  report_status: ReportStatus;
  evidence_source: EvidenceSource;
  pick_status: string | null;
  pick_outcome: PickOutcome;
  picked_team: string | null;
  profile_type: string | null;
  profile_strength_label: string | null;
  outcome_confidence_label: string | null;
  claim_counts: ClaimCounts;
  areas: AreaCounts[];
}

export interface GameCapture {
  capture_id: string | null;
  model_version: string | null;
  ruleset_version: string | null;
  payload_sha256: string | null;
  captured_at: string | null;
  scheduled_kickoff: string | null;
}

export interface GameClaim {
  claim_id: string;
  core_area: string;
  claim_text: string | null;
  grade: ClaimGrade;
}

export interface ReportGameDetail extends ReportGame {
  capture: GameCapture | null;
  claims: GameClaim[];
}

interface ResponseBase {
  season: number;
  through_date: string | null;
}

export interface SeasonResponse extends ResponseBase {
  view: "season";
  summary: Summary;
  weeks: SeasonWeek[];
}

export interface WeekResponse extends ResponseBase {
  view: "week";
  season_phase: string;
  week_label: string;
  summary: Summary;
  games: ReportGame[];
}

export interface GameResponse extends ResponseBase {
  view: "game";
  game: ReportGameDetail;
}

// ---------- Shape checks ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSummary(value: unknown): value is Summary {
  return (
    isRecord(value) &&
    isRecord(value.claims) &&
    isRecord(value.picks) &&
    Array.isArray(value.areas) &&
    isRecord(value.by_evidence) &&
    isRecord(value.claims_by_pick)
  );
}

function isGame(value: unknown): value is ReportGame {
  return (
    isRecord(value) &&
    typeof value.game_id === "string" &&
    typeof value.away_team === "string" &&
    typeof value.home_team === "string" &&
    isRecord(value.claim_counts) &&
    Array.isArray(value.areas)
  );
}

function hasBase(value: unknown, view: string): value is Record<string, unknown> {
  return isRecord(value) && value.view === view && typeof value.season === "number";
}

export function isSeasonResponse(value: unknown): value is SeasonResponse {
  return (
    hasBase(value, "season") &&
    isSummary(value.summary) &&
    Array.isArray(value.weeks) &&
    value.weeks.every((w) => isRecord(w) && typeof w.week_label === "string" && isSummary(w.summary))
  );
}

export function isWeekResponse(value: unknown): value is WeekResponse {
  return (
    hasBase(value, "week") &&
    typeof value.week_label === "string" &&
    isSummary(value.summary) &&
    Array.isArray(value.games) &&
    value.games.every(isGame)
  );
}

export function isGameResponse(value: unknown): value is GameResponse {
  return (
    hasBase(value, "game") &&
    isGame(value.game) &&
    Array.isArray((value.game as unknown as Record<string, unknown>).claims)
  );
}

// ---------- Fetch ----------

/** GET only. Errors carry a kind and status, never a response body or credential. */
async function fetchScope<T>(scope: Record<string, string>, isValid: (value: unknown) => value is T): Promise<T> {
  const token = await getAuthToken();
  if (!token) throw new ApiError("unauthenticated", "Not signed in", 401);

  const params = new URLSearchParams({ season: String(CLAIM_HEALTH_SEASON), ...scope });
  let res: Response;
  try {
    res = await fetch(`${CLAIM_HEALTH_DEV_ORIGIN}${ROUTE}?${params.toString()}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new ApiError("network", "Network error");
  }

  if (res.status === 401) throw new ApiError("unauthenticated", "Not signed in", 401);
  if (res.status === 403) throw new ApiError("forbidden", "Admin access required", 403);
  if (res.status === 404) throw new ApiError("not-found", "Not found", 404);
  if (!res.ok) {
    throw new ApiError(res.status >= 500 ? "server" : "unknown", `Request failed (${res.status})`, res.status);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiError("invalid-response", "Invalid response", res.status);
  }
  if (!isValid(body)) throw new ApiError("invalid-response", "Unsupported response", res.status);
  return body;
}

const KEY = "admin-claim-health-season";

const SHARED_OPTIONS = {
  staleTime: 5 * 60 * 1000,
  // Admin-only figures: never written to the persisted browser cache.
  meta: { persist: false },
  retry: (count: number, err: unknown) => {
    if (err instanceof ApiError && err.kind !== "server" && err.kind !== "network") return false;
    return count < 1;
  },
} as const;

export function useSeasonOverview(enabled = true) {
  return useQuery({
    queryKey: [KEY, CLAIM_HEALTH_SEASON, "season"],
    queryFn: () => fetchScope({}, isSeasonResponse),
    enabled,
    ...SHARED_OPTIONS,
  });
}

export function useWeekDetail(week: { phase: WeekPhase; label: string } | null) {
  return useQuery({
    queryKey: [KEY, CLAIM_HEALTH_SEASON, "week", week?.phase ?? null, week?.label ?? null],
    queryFn: () => fetchScope({ phase: week!.phase, week: week!.label }, isWeekResponse),
    enabled: week !== null,
    ...SHARED_OPTIONS,
  });
}

export function useGameDetail(gameId: string | null) {
  return useQuery({
    queryKey: [KEY, CLAIM_HEALTH_SEASON, "game", gameId],
    queryFn: () => fetchScope({ game_id: gameId! }, isGameResponse),
    enabled: gameId !== null,
    ...SHARED_OPTIONS,
  });
}
