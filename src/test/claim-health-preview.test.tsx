import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  areaFromSlug,
  compareFromParams,
  formatCaptureTime,
  formatFraction,
  previewHref,
  rankAreas,
  reportView,
  weekFromParams,
} from "@/lib/claim-health-preview";
import {
  areaTimeline,
  comparisonOptions,
  formatChange,
  largestImprovements,
  latestSavedPregameWeek,
  outcomeBreakdown,
  thingsToWatch,
  trendsToWatch,
  validationTrend,
  whatChangedSummary,
} from "@/lib/claim-health-trend";
import {
  CLAIM_HEALTH_ORIGIN,
  isSeasonResponse,
  type AreaCounts,
  type BasicSummary,
  type ClaimCounts,
  type ClaimGrade,
  type GameClaim,
  type PickCounts,
  type ReportGame,
  type ReportGameDetail,
  type SeasonWeek,
  type Summary,
} from "@/lib/claim-health-season-api";

const mocks = vi.hoisted(() => ({ isAdmin: true, token: "test-token" as string | null }));
vi.mock("@/lib/admin-api", () => ({
  useMe: () => ({ data: { is_admin: mocks.isAdmin }, isLoading: false }),
}));
vi.mock("@/lib/firebase", () => ({ getAuthToken: vi.fn(async () => mocks.token), firebaseAuth: {} }));

import HistoricalPreview from "@/components/admin/HistoricalPreview";

// ---------- Mocked candidate API responses (recorded acceptance cases) ----------

const AREAS = ["Scoring Efficiency", "Offensive Output", "Defensive Control", "Disruption and Turnovers"];
const DISRUPTION = "Disruption and Turnovers";
const DAL_SEA = "20261207_DAL@SEA";
const MIN_NE = "20261210_MIN@NE";
const PENDING_GAME = "20261213_KC@DEN";

function claims(validated: number, missed: number, neutral: number, unavailable = 0): ClaimCounts {
  const eligible = validated + missed + neutral;
  return {
    total: eligible + unavailable,
    eligible,
    validated,
    not_validated: missed,
    neutral_mixed: neutral,
    unavailable,
    validation_rate: eligible > 0 ? validated / eligible : null,
  };
}

function area(name: string, validated: number, missed: number, neutral: number): AreaCounts {
  return { area: name, ...claims(validated, missed, neutral) };
}

function picks(correct: number, incorrect: number, noPick = 0, unavailable = 0, undecided = 0): PickCounts {
  const decided = correct + incorrect;
  return {
    correct,
    incorrect,
    no_pick: noPick,
    undecided,
    unavailable,
    decided,
    accuracy: decided > 0 ? correct / decided : null,
  };
}

const NO_CLAIMS = claims(0, 0, 0);
const EMPTY: BasicSummary = {
  games: 0, finals: 0, graded: 0, pending_final: 0, pending_grading: 0, unavailable: 0,
  claims: NO_CLAIMS, picks: picks(0, 0), areas: [],
};

function summary(basic: BasicSummary, extra: Partial<Pick<Summary, "by_evidence" | "claims_by_pick">> = {}): Summary {
  return {
    ...basic,
    areas: basic.areas ?? [],
    by_evidence: { saved_pregame: EMPTY, reconstructed: basic, unavailable: EMPTY },
    claims_by_pick: { correct: NO_CLAIMS, incorrect: NO_CLAIMS },
    ...extra,
  };
}

const SEASON_AREAS = [
  area(AREAS[0], 900, 380, 180),
  area(AREAS[1], 820, 450, 190),
  area(AREAS[2], 760, 430, 160),
  area(AREAS[3], 440, 410, 253),
];

const SAVED: BasicSummary = {
  games: 2, finals: 2, graded: 2, pending_final: 0, pending_grading: 0, unavailable: 0,
  claims: claims(15, 30, 12), picks: picks(0, 0, 2),
  areas: [area(DISRUPTION, 1, 9, 4)],
};
const RECONSTRUCTED: BasicSummary = {
  games: 176, finals: 176, graded: 176, pending_final: 0, pending_grading: 0, unavailable: 0,
  claims: claims(2905, 1640, 771), picks: picks(76, 47, 52, 0, 1),
};
const UNAVAILABLE: BasicSummary = {
  ...EMPTY, games: 16, finals: 16, unavailable: 16, picks: picks(0, 0, 0, 16),
};

const SEASON_SUMMARY = summary(
  {
    games: 196, finals: 194, graded: 178, pending_final: 2, pending_grading: 0, unavailable: 16,
    claims: claims(2920, 1670, 783), // 5,373 claims
    picks: picks(76, 47, 54, 16, 1), // 123 decided, 61.8%
    areas: SEASON_AREAS,
  },
  {
    by_evidence: { saved_pregame: SAVED, reconstructed: RECONSTRUCTED, unavailable: UNAVAILABLE },
    claims_by_pick: { correct: claims(1460, 600, 280), incorrect: claims(520, 620, 270) },
  },
);

const WEEK_1 = summary({ ...UNAVAILABLE });
const WEEK_13 = summary({
  games: 2, finals: 2, graded: 2, pending_final: 0, pending_grading: 0, unavailable: 0,
  claims: claims(24, 31, 9), picks: picks(1, 1),
  areas: [area(AREAS[0], 10, 4, 2), area(AREAS[1], 8, 6, 2), area(AREAS[2], 4, 10, 2), area(DISRUPTION, 2, 11, 3)],
});
const WEEK_14 = summary(
  {
    games: 2, finals: 1, graded: 1, pending_final: 1, pending_grading: 0, unavailable: 0,
    claims: claims(4, 19, 9), picks: picks(0, 0, 1),
    areas: [area(AREAS[0], 2, 4, 2), area(AREAS[1], 1, 5, 2), area(AREAS[2], 1, 5, 2), area(DISRUPTION, 0, 5, 3)],
  },
  { by_evidence: { saved_pregame: { ...EMPTY, games: 1, finals: 1, graded: 1, claims: claims(4, 19, 9), picks: picks(0, 0, 1) }, reconstructed: EMPTY, unavailable: EMPTY } },
);

const WEEKS: SeasonWeek[] = [
  { season_phase: "regular", week_label: "Week 1", summary: WEEK_1 },
  { season_phase: "regular", week_label: "Week 13", summary: WEEK_13 },
  { season_phase: "regular", week_label: "Week 14", summary: WEEK_14 },
];

function game(over: Partial<ReportGame> & Pick<ReportGame, "game_id" | "away_team" | "home_team" | "week_label">): ReportGame {
  return {
    season_phase: "regular", game_date: null, game_status: "Final", is_final: true,
    away_score: null, home_score: null, actual_winner: null, graded: true, report_status: "graded",
    evidence_source: "reconstructed", pick_status: "pick", pick_outcome: "correct", picked_team: null,
    profile_type: null, profile_strength_label: null, outcome_confidence_label: null,
    claim_counts: NO_CLAIMS, areas: [],
    ...over,
  };
}

const DAL_SEA_GAME = game({
  game_id: DAL_SEA, away_team: "DAL", home_team: "SEA", week_label: "Week 13", game_date: "2026-12-07",
  away_score: 17, home_score: 27, actual_winner: "SEA", pick_outcome: "incorrect", picked_team: "DAL",
  profile_strength_label: "Clear Lean", outcome_confidence_label: "Medium",
  claim_counts: claims(6, 23, 3),
  areas: [area(AREAS[0], 3, 4, 1), area(AREAS[1], 2, 5, 1), area(AREAS[2], 1, 6, 1), area(DISRUPTION, 0, 8, 0)],
});

const MIN_NE_GAME = game({
  game_id: MIN_NE, away_team: "MIN", home_team: "NE", week_label: "Week 14", game_date: "2026-12-10",
  away_score: 20, home_score: 23, actual_winner: "NE", evidence_source: "saved_pregame",
  pick_status: "no_pick", pick_outcome: "no_pick",
  claim_counts: claims(4, 19, 9),
  areas: WEEK_14.areas,
});

const PENDING = game({
  game_id: PENDING_GAME, away_team: "KC", home_team: "DEN", week_label: "Week 14", game_date: "2026-12-13",
  game_status: "Scheduled", is_final: false, graded: false, report_status: "pending_final",
  evidence_source: "saved_pregame", pick_status: "pick", pick_outcome: "pending", picked_team: "KC",
});

function claimRows(counts: ClaimCounts, prefix: string): GameClaim[] {
  const grades: ClaimGrade[] = [
    ...Array<ClaimGrade>(counts.validated).fill("validated"),
    ...Array<ClaimGrade>(counts.not_validated).fill("not_validated"),
    ...Array<ClaimGrade>(counts.neutral_mixed).fill("neutral_mixed"),
  ];
  return grades.map((grade, i) => ({
    claim_id: `${prefix}-${i}`,
    core_area: AREAS[i % AREAS.length],
    claim_text: `${prefix} claim ${i}`,
    grade,
  }));
}

const GAMES: Record<string, ReportGameDetail> = {
  [DAL_SEA]: { ...DAL_SEA_GAME, capture: null, claims: claimRows(DAL_SEA_GAME.claim_counts, "DAL-SEA") },
  [MIN_NE]: {
    ...MIN_NE_GAME,
    capture: {
      capture_id: "cap-1", model_version: "m-1", ruleset_version: "r-1", payload_sha256: "abc",
      captured_at: "2026-12-11T00:31:36.597631+00:00", scheduled_kickoff: "2026-12-11T01:15:00+00:00",
    },
    claims: claimRows(MIN_NE_GAME.claim_counts, "MIN-NE"),
  },
};

const BASE = { season: 2026, through_date: "2026-12-10" };
const SEASON_BODY = { ...BASE, view: "season", summary: SEASON_SUMMARY, weeks: WEEKS };
const WEEK_BODIES: Record<string, unknown> = {
  "regular|Week 1": { ...BASE, view: "week", season_phase: "regular", week_label: "Week 1", summary: WEEK_1, games: [] },
  "regular|Week 13": { ...BASE, view: "week", season_phase: "regular", week_label: "Week 13", summary: WEEK_13, games: [DAL_SEA_GAME] },
  "regular|Week 14": { ...BASE, view: "week", season_phase: "regular", week_label: "Week 14", summary: WEEK_14, games: [MIN_NE_GAME, PENDING] },
};

type Reply = { status: number; body?: unknown };
let override: ((url: URL) => Reply | undefined) | null = null;
const requests: Array<{ url: URL; authorization: string | null; method: string }> = [];

function reply(url: URL): Reply {
  const forced = override?.(url);
  if (forced) return forced;
  const q = url.searchParams;
  if (q.has("game_id")) {
    const found = GAMES[q.get("game_id") ?? ""];
    return found ? { status: 200, body: { ...BASE, view: "game", game: found } } : { status: 404 };
  }
  if (q.has("week")) {
    const found = WEEK_BODIES[`${q.get("phase")}|${q.get("week")}`];
    return found ? { status: 200, body: found } : { status: 404 };
  }
  return { status: 200, body: SEASON_BODY };
}

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
  requests.push({ url, authorization: headers.get("Authorization"), method: init?.method ?? "GET" });
  const { status, body } = reply(url);
  return new Response(body === undefined ? "raw backend detail" : JSON.stringify(body), { status });
});

function scopes(): string[] {
  return requests.map(({ url }) => {
    const q = url.searchParams;
    if (q.has("game_id")) return `game:${q.get("game_id")}`;
    if (q.has("week")) return `week:${q.get("phase")}:${q.get("week")}`;
    return "season";
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

let client: QueryClient;
function renderPreview(path: string) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <HistoricalPreview />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mocks.isAdmin = true;
  mocks.token = "test-token";
  override = null;
  requests.length = 0;
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

/** A failed request is retried once before the error shows, so allow for that wait. */
const AFTER_RETRY = { timeout: 4000 };

// ---------- Display rules ----------

describe("2026 report display rules", () => {
  it("keeps a null server rate as an em dash and formats fractions", () => {
    expect(formatFraction(null)).toBe("—");
    expect(formatFraction(76 / 123)).toBe("61.8%");
  });

  it("ranks areas by the server rate, lowest first, and leaves out areas with no rate", () => {
    const ranked = rankAreas([...SEASON_AREAS, { area: "Empty", ...NO_CLAIMS }]);
    expect(ranked.map((a) => a.area)).toEqual([DISRUPTION, AREAS[1], AREAS[2], AREAS[0]]);
  });

  it("only the four known areas can be selected by link", () => {
    expect(areaFromSlug("disruption-and-turnovers")).toBe(DISRUPTION);
    expect(areaFromSlug("anything-else")).toBeNull();
  });

  it("keeps numeric regular-season week links and names postseason weeks by phase and label", () => {
    expect(previewHref({ week: { phase: "regular", label: "Week 13" } })).toBe("/admin/claim-health?report=2026&week=13");
    expect(previewHref({ week: { phase: "postseason", label: "Wild Card" } })).toBe(
      "/admin/claim-health?report=2026&phase=postseason&week=Wild+Card",
    );
    expect(previewHref({ gameId: DAL_SEA, area: DISRUPTION })).toBe(
      "/admin/claim-health?report=2026&game=20261207_DAL%40SEA&area=disruption-and-turnovers",
    );
  });

  it("season addresses: Overview is the bare report, Claim Trends carries view=trends, and an area link is Claim Trends", () => {
    expect(previewHref()).toBe("/admin/claim-health?report=2026");
    expect(previewHref({ view: "overview" })).toBe("/admin/claim-health?report=2026");
    expect(previewHref({ view: "trends" })).toBe("/admin/claim-health?report=2026&view=trends");
    expect(previewHref({ area: DISRUPTION })).toBe("/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers");
    expect(previewHref({ week: { phase: "regular", label: "Week 13" }, area: DISRUPTION, view: "trends" })).toBe(
      "/admin/claim-health?report=2026&week=13&area=disruption-and-turnovers",
    );
    expect(reportView(new URLSearchParams("report=2026"))).toBe("overview");
    expect(reportView(new URLSearchParams("report=2026&view=trends"))).toBe("trends");
    expect(reportView(new URLSearchParams("report=2026&area=disruption-and-turnovers"))).toBe("trends");
    expect(reportView(new URLSearchParams("report=2026&area=anything-else"))).toBe("overview");
    expect(reportView(new URLSearchParams("report=2026&view=other"))).toBe("overview");
  });

  it("reads a week from the address with phase as part of its identity", () => {
    expect(weekFromParams(new URLSearchParams("week=13"), WEEKS)).toEqual({ phase: "regular", label: "Week 13" });
    expect(weekFromParams(new URLSearchParams("week=99"), WEEKS)).toBeNull();
    expect(weekFromParams(new URLSearchParams("phase=postseason&week=Wild Card"), WEEKS)).toEqual({
      phase: "postseason",
      label: "Wild Card",
    });
  });

  it("shows the MIN at NE capture as 7:31:36 PM Eastern on Dec 10", () => {
    const text = formatCaptureTime("2026-12-11T00:31:36.597631+00:00") ?? "";
    expect(text).toContain("Dec 10, 2026");
    expect(text).toMatch(/7:31:36\sPM EST/);
    expect(formatCaptureTime("not a time")).toBeNull();
  });

  it("rejects a season response in an unsupported shape", () => {
    expect(isSeasonResponse(SEASON_BODY)).toBe(true);
    expect(isSeasonResponse({ ...SEASON_BODY, view: "week" })).toBe(false);
    expect(isSeasonResponse({ ...BASE, view: "season", games: [] })).toBe(false);
  });
});

// ---------- Live fetch and scopes ----------

describe("2026 report requests", () => {
  it("is hidden from non-admins and sends nothing", async () => {
    mocks.isAdmin = false;
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByText("Admin access required.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("season page sends one read-only request to the packet4 candidate with the bearer token", async () => {
    renderPreview("/admin/claim-health?report=2026");
    await screen.findByTestId("pick-record");
    expect(scopes()).toEqual(["season"]);
    const [{ url, authorization, method }] = requests;
    expect(url.origin).toBe(CLAIM_HEALTH_ORIGIN);
    expect(url.origin).toBe("https://packet4-candidate---nfl-games-app-main-ids7lwjjta-uc.a.run.app");
    expect(url.pathname).toBe("/admin/gamelens/claim-health/season");
    expect(url.searchParams.get("season")).toBe("2026");
    expect(authorization).toBe("Bearer test-token");
    expect(method).toBe("GET");
  });

  it("fetches a week only when it is selected, by phase and week label", async () => {
    const user = userEvent.setup();
    renderPreview("/admin/claim-health?report=2026");
    await user.click(await screen.findByTestId("week-row-regular-week-13"));
    await screen.findByTestId(`game-row-${DAL_SEA}`);
    expect(scopes()).toEqual(["season", "week:regular:Week 13"]);
    expect(screen.getByTestId("location")).toHaveTextContent("/admin/claim-health?report=2026&week=13");
  });

  it("fetches a game by its full game ID instead of phase and week", async () => {
    renderPreview(`/admin/claim-health?report=2026&game=${encodeURIComponent(DAL_SEA)}`);
    await screen.findByTestId("claims-card");
    expect(scopes()).toEqual(["season", `game:${DAL_SEA}`]);
    const gameRequest = requests[1].url;
    expect(gameRequest.search).toContain("game_id=20261207_DAL%40SEA");
    expect(gameRequest.searchParams.has("week")).toBe(false);
    expect(gameRequest.searchParams.has("phase")).toBe(false);
  });

  it("asks for a postseason week by phase and URL-encoded label, and reports a missing week", async () => {
    renderPreview("/admin/claim-health?report=2026&phase=postseason&week=Wild%20Card");
    expect(await screen.findByText("Week not found.")).toBeInTheDocument();
    expect(scopes()).toEqual(["season", "week:postseason:Wild Card"]);
    expect(requests[1].url.search).toContain("week=Wild+Card");
  });

  it("keeps every report query out of the persisted cache", async () => {
    renderPreview(`/admin/claim-health?report=2026&game=${encodeURIComponent(MIN_NE)}`);
    await screen.findByTestId("capture");
    const queries = client.getQueryCache().getAll();
    expect(queries).toHaveLength(2);
    expect(queries.every((query) => query.meta?.persist === false)).toBe(true);
    expect(JSON.stringify(queries.map((query) => query.queryKey))).not.toContain("test-token");
  });
});

describe("2026 report request states", () => {
  it("sends nothing and says so when there is no session", async () => {
    mocks.token = null;
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByText("Not signed in.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("401 shows a sign-in state with no retry", async () => {
    override = () => ({ status: 401 });
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByText("Not signed in.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("403 shows an admin-required state with no retry", async () => {
    override = () => ({ status: 403 });
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByTestId("load-error")).toHaveAttribute("data-error-kind", "forbidden");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("a server error is visible, hides the raw body and can be retried", async () => {
    const user = userEvent.setup();
    override = () => ({ status: 503 });
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByText("Could not load the 2026 season.", {}, AFTER_RETRY)).toBeInTheDocument();
    expect(screen.queryByText(/raw backend detail/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("pick-record")).not.toBeInTheDocument();
    override = null;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("pick-record")).toBeInTheDocument();
  });

  it("an unsupported response shows no figures", async () => {
    override = () => ({ status: 200, body: { season: 2026, view: "season" } });
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByText("2026 report unavailable.")).toBeInTheDocument();
    expect(screen.queryByTestId("pick-record")).not.toBeInTheDocument();
  });

  it("a missing game returns a not-found state", async () => {
    renderPreview("/admin/claim-health?report=2026&game=20261207_XXX%40YYY");
    expect(await screen.findByText("Game not found.")).toBeInTheDocument();
  });

  it("a week error leaves the season banner in place and can be retried", async () => {
    const user = userEvent.setup();
    override = (url) => (url.searchParams.has("week") ? { status: 500 } : undefined);
    renderPreview("/admin/claim-health?report=2026&week=13");
    expect(await screen.findByText("Could not load Week 13.", {}, AFTER_RETRY)).toBeInTheDocument();
    expect(screen.getByTestId("through-date")).toHaveTextContent("Through Dec 10, 2026");
    override = null;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId(`game-row-${DAL_SEA}`)).toBeInTheDocument();
  });

  it("an empty season says so", async () => {
    override = () => ({ status: 200, body: { ...BASE, through_date: null, view: "season", summary: summary(EMPTY), weeks: [] } });
    renderPreview("/admin/claim-health?report=2026");
    expect(await screen.findByText("No 2026 games reported yet.")).toBeInTheDocument();
    expect(screen.getByTestId("through-date")).toHaveTextContent("Through date not reported");
  });
});

// ---------- Screens ----------

describe("2026 report screens", () => {
  it("Overview scoreboard shows the server figures with pick provenance beside the accuracy", async () => {
    renderPreview("/admin/claim-health?report=2026");
    const record = await screen.findByTestId("pick-record");
    expect(within(record).getByText("61.8%")).toBeInTheDocument();
    expect(record).toHaveTextContent("76 of 123 decided picks · all reconstructed");
    const coverage = screen.getByTestId("coverage-line");
    expect(coverage).toHaveTextContent("178/194");
    expect(coverage).toHaveTextContent("176 reconstructed · 2 saved pregame");
    expect(screen.getByTestId("coverage-pending")).toHaveTextContent("2 pending final");
    const claims = SEASON_SUMMARY.claims;
    expect(screen.getByTestId("claim-validation")).toHaveTextContent(
      `${claims.validated.toLocaleString()} of ${claims.eligible.toLocaleString()} claims we could grade`,
    );
    expect(screen.getByTestId("through-date")).toHaveTextContent("Through Dec 10, 2026");
    expect(screen.getByText(/Candidate API preview · packet4-candidate/)).toBeInTheDocument();
  });

  it("Overview leads with the weeks, keeps evidence coverage beside them and leaves the areas to Claim Trends", async () => {
    renderPreview("/admin/claim-health?report=2026");
    const week = await screen.findByTestId("week-row-regular-week-13");
    expect(week).toHaveAttribute("href", "/admin/claim-health?report=2026&week=13");
    const coverage = screen.getByTestId("evidence-coverage");
    const split = SEASON_SUMMARY.by_evidence;
    expect(coverage).toHaveTextContent(`Saved pregame${split.saved_pregame.games.toLocaleString()} game`);
    expect(coverage).toHaveTextContent(`Reconstructed${split.reconstructed.games.toLocaleString()} game`);
    expect(coverage).toHaveTextContent("Pregame inputs unavailable");
    expect(week.compareDocumentPosition(coverage) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByTestId(/^area-row-/)).not.toBeInTheDocument();
    expect(screen.getByTestId("view-overview")).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("view-trends")).toHaveAttribute("href", "/admin/claim-health?report=2026&view=trends");
  });

  it("Claim Trends lists the four areas lowest season rate first, with none opened by default", async () => {
    renderPreview("/admin/claim-health?report=2026&view=trends");
    const rows = await screen.findAllByTestId(/^area-row-/);
    expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual([
      "area-row-disruption-and-turnovers",
      "area-row-offensive-output",
      "area-row-defensive-control",
      "area-row-scoring-efficiency",
    ]);
    expect(screen.getByTestId("view-trends")).toHaveAttribute("aria-current", "page");
    expect(screen.queryByTestId("area-detail")).not.toBeInTheDocument();
    expect(screen.getByTestId("area-prompt")).toBeInTheDocument();
    expect(screen.queryByTestId(/^week-row-/)).not.toBeInTheDocument();
  });

  it("Week 1 keeps its null rates as em dashes", async () => {
    renderPreview("/admin/claim-health?report=2026");
    const validation = await screen.findByTestId("week-validation-regular-week-1");
    expect(validation).toHaveTextContent("—");
    expect(validation).toHaveTextContent("Pregame inputs unavailable");
    expect(screen.getByTestId("week-picks-regular-week-1")).toHaveTextContent("—");
  });

  it("Pick details and Data details use the server's pick and evidence splits", async () => {
    const user = userEvent.setup();
    renderPreview("/admin/claim-health?report=2026");
    await user.click(await screen.findByRole("button", { name: "Pick details" }));
    expect(screen.getByTestId("held-correct")).toHaveTextContent("1,460/2,340");
    expect(screen.getByTestId("held-missed")).toHaveTextContent("520/1,410");
    await user.click(screen.getByRole("button", { name: "Data details" }));
    expect(screen.getByTestId("results-saved_pregame")).toHaveTextContent("15 of 57 claims we could grade");
    expect(screen.getByTestId("results-reconstructed")).toHaveTextContent("76 of 123 decided picks");
  });

  it("an area link shows its outcomes and weekly results, and keeps the area into the week", async () => {
    const user = userEvent.setup();
    renderPreview("/admin/claim-health?report=2026&area=disruption-and-turnovers");
    const detail = await screen.findByTestId("area-detail");
    expect(within(detail).getByTestId("outcome-validated")).toHaveTextContent("440");
    expect(within(detail).getByTestId("outcome-not_validated")).toHaveTextContent("410");
    expect(within(detail).getByTestId("outcome-neutral_mixed")).toHaveTextContent("253");
    expect(within(detail).getByTestId("area-lowest-weeks")).toHaveTextContent("Lowest-rated area in 2 of 2 graded weeks.");
    expect(within(detail).getByTestId("area-week-regular-week-1")).toHaveTextContent("No claims could be graded");

    await user.click(within(detail).getByTestId("area-week-regular-week-13"));
    expect(await screen.findByTestId("week-overall")).toHaveTextContent("24 of 64 eligible claims · all areas");
    expect(screen.getByTestId("week-area")).toHaveTextContent("Disruption and Turnovers claim validation");
    expect(screen.getByTestId("week-area")).toHaveTextContent("2 of 16 eligible claims · this area only");
    expect(screen.getByTestId("location")).toHaveTextContent("week=13&area=disruption-and-turnovers");

    await user.click(screen.getByTestId(`game-row-${DAL_SEA}`));
    await screen.findByTestId("claims-card");
    await user.click(screen.getByRole("link", { name: "Back to Week 13" }));
    expect(await screen.findByTestId("week-area")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Season" }));
    expect(await screen.findByTestId("area-detail")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("report=2026&view=trends&area=disruption-and-turnovers");
    expect(screen.getByTestId("view-trends")).toHaveAttribute("aria-current", "page");
  });

  it("Week 13 lists DAL at SEA as reconstructed with a missed pick and 6 of 32", async () => {
    renderPreview("/admin/claim-health?report=2026&week=13");
    const row = await screen.findByTestId(`game-row-${DAL_SEA}`);
    expect(row).toHaveTextContent("Reconstructed");
    expect(row).toHaveTextContent("Pick missed");
    expect(row).toHaveTextContent("6/32");
    expect(row).toHaveTextContent("Dec 7, 2026");
  });

  it("DAL at SEA shows 6 validated, 23 missed and 3 neutral/mixed with claims collapsed", async () => {
    const user = userEvent.setup();
    renderPreview(`/admin/claim-health?report=2026&game=${encodeURIComponent(DAL_SEA)}`);
    const card = await screen.findByTestId("claims-card");
    expect(within(card).getByTestId("outcome-validated")).toHaveTextContent("6");
    expect(within(card).getByTestId("outcome-not_validated")).toHaveTextContent("23");
    expect(within(card).getByTestId("outcome-neutral_mixed")).toHaveTextContent("3");
    expect(screen.getByTestId("game-result")).toHaveTextContent("Seattle Seahawks won 27–17");
    expect(screen.getByTestId("pick-card")).toHaveTextContent("Picked Dallas Cowboys");
    expect(screen.getByTestId("pick-card")).toHaveTextContent("Pick missed");
    expect(screen.queryByTestId("capture")).not.toBeInTheDocument();
    expect(screen.queryByText("DAL-SEA claim 0")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View supporting claims (32)" }));
    expect(screen.getByText("DAL-SEA claim 0")).toBeInTheDocument();
  });

  it("MIN at NE shows saved pregame, an explicit No pick, 4/19/9 and its capture time in Eastern time", async () => {
    renderPreview(`/admin/claim-health?report=2026&game=${encodeURIComponent(MIN_NE)}`);
    const capture = await screen.findByTestId("capture");
    expect(capture).toHaveTextContent("Saved by GameLens (Eastern time)");
    expect(capture).toHaveTextContent(/Dec 10, 2026, 7:31:36\sPM EST/);
    expect(screen.getByText("Saved pregame")).toBeInTheDocument();
    const pick = screen.getByTestId("pick-card");
    expect(pick).toHaveTextContent("No pick");
    expect(pick).toHaveTextContent("GameLens explicitly made no pick.");
    expect(screen.queryByText("Pregame inputs unavailable.")).not.toBeInTheDocument();
    const card = screen.getByTestId("claims-card");
    expect(within(card).getByTestId("outcome-validated")).toHaveTextContent("4");
    expect(within(card).getByTestId("outcome-not_validated")).toHaveTextContent("19");
    expect(within(card).getByTestId("outcome-neutral_mixed")).toHaveTextContent("9");
    expect(screen.getByRole("link", { name: "Back to Week 14" })).toHaveAttribute(
      "href",
      "/admin/claim-health?report=2026&week=14",
    );
  });

  it("Week 14 keeps a pending game grey and apart from unavailable and decided results", async () => {
    renderPreview("/admin/claim-health?report=2026&week=14");
    const pending = await screen.findByTestId(`game-row-${PENDING_GAME}`);
    expect(pending).toHaveAttribute("data-report-status", "pending_final");
    expect(within(pending).getByTestId("pending-label")).toHaveTextContent("Pending final");
    expect(within(pending).getByTestId("pending-label")).toHaveClass("text-muted-foreground");
    expect(pending).not.toHaveTextContent("Pregame inputs unavailable");
    expect(pending).not.toHaveTextContent("Pick correct");
    expect(pending).not.toHaveTextContent("Pick missed");
    expect(screen.getByTestId("week-pending")).toHaveTextContent("1 pending final");
    const saved = screen.getByTestId(`game-row-${MIN_NE}`);
    expect(saved).toHaveTextContent("Saved pregame");
    expect(saved).toHaveTextContent("No pick");
    expect(saved).toHaveTextContent("4/32");
  });
});

// ---------- Claim validation trend ----------

/** Splits a window total unevenly over four weeks, so averaging weekly rates would give a different answer. */
function spread(total: number, shares: number[]): number[] {
  const first = shares.map((share) => Math.floor(total * share));
  return [...first, total - first.reduce((sum, value) => sum + value, 0)];
}

type WindowTotals = Record<string, [validated: number, eligible: number, neutral?: number]>;

function trendWeeks(firstWeek: number, totals: WindowTotals, savedPregameGraded = 0): SeasonWeek[] {
  return [0, 1, 2, 3].map((index) => {
    const areas = Object.entries(totals).map(([name, [validated, eligible, neutral = 0]]) => {
      const v = spread(validated, [0.05, 0.15, 0.3])[index];
      const e = spread(eligible, [0.1, 0.2, 0.3])[index];
      const n = spread(neutral, [0.1, 0.2, 0.3])[index];
      return area(name, v, e - v - n, n);
    });
    const basic: BasicSummary = {
      games: 15, finals: 15, graded: 14, pending_final: 0, pending_grading: 0, unavailable: 1,
      claims: NO_CLAIMS, picks: picks(0, 0), areas,
    };
    const saved = index === 3 ? savedPregameGraded : 0;
    return {
      season_phase: "regular",
      week_label: `Week ${firstWeek + index}`,
      summary: summary(basic, {
        by_evidence: { saved_pregame: { ...EMPTY, graded: saved }, reconstructed: basic, unavailable: EMPTY },
      }),
    };
  });
}

// Recorded checkpoint, data through Dec 10: Weeks 6–9 against Weeks 10–13.
const EARLIER: WindowTotals = { [AREAS[2]]: [158, 245], [AREAS[1]]: [281, 455], [AREAS[0]]: [374, 665, 105], [DISRUPTION]: [156, 363, 79] };
const LATEST: WindowTotals = { [AREAS[2]]: [161, 254], [AREAS[1]]: [267, 457], [AREAS[0]]: [372, 686, 106], [DISRUPTION]: [130, 347, 93] };
const PARTIAL_WEEK_14: SeasonWeek = { season_phase: "regular", week_label: "Week 14", summary: WEEK_14 };
const TREND_WEEKS: SeasonWeek[] = [...trendWeeks(6, EARLIER), ...trendWeeks(10, LATEST, 1), PARTIAL_WEEK_14];

function readyTrend(weeks: SeasonWeek[]) {
  const trend = validationTrend(weeks);
  if (trend.status !== "ready") throw new Error("expected a trend");
  return trend;
}

describe("claim validation trend", () => {
  it("sums all three outcomes using the same eligible denominator and full-precision movements", () => {
    const entry = readyTrend(TREND_WEEKS).areas.find((candidate) => candidate.area === DISRUPTION);
    if (!entry) throw new Error("Missing disruption trend");
    const outcomes = outcomeBreakdown(entry);
    expect(outcomes.map((outcome) => [outcome.earlierCount, outcome.latestCount])).toEqual([[156, 130], [128, 124], [79, 93]]);
    const earlier = [156, 128, 79];
    const latest = [130, 124, 93];
    outcomes.forEach((outcome, index) => {
      expect(outcome.earlierRate).toBe(earlier[index] / 363);
      expect(outcome.latestRate).toBe(latest[index] / 347);
      expect(outcome.changePoints).toBe((latest[index] / 347 - earlier[index] / 363) * 100);
    });
    expect(outcomes.map((outcome) => formatChange(outcome.changePoints).text)).toEqual(["−5.5 pp", "+0.5 pp", "+5.0 pp"]);
  });

  it("explains a change in plain words with the exact earlier and later shares of claims", () => {
    const areas = readyTrend(TREND_WEEKS).areas;
    const scoring = areas.find((candidate) => candidate.area === AREAS[0])!;
    expect(outcomeBreakdown(scoring).map((outcome) => [outcome.earlierCount, outcome.latestCount])).toEqual([[374, 372], [186, 208], [105, 106]]);
    expect(whatChangedSummary(scoring)).toBe(
      `A smaller share of ${AREAS[0]} claims held up, down from 56.2% to 54.2%. The share that missed rose from 28.0% to 30.3%, while the share with no clear result edged down from 15.8% to 15.5%.`,
    );
    const disruption = areas.find((candidate) => candidate.area === DISRUPTION)!;
    expect(whatChangedSummary(disruption)).toBe(
      `A smaller share of ${DISRUPTION} claims held up, down from 43.0% to 37.5%. The share with no clear result rose from 21.8% to 26.8%, while the share that missed edged up from 35.3% to 35.7%.`,
    );
    expect(whatChangedSummary({ ...disruption, earlier: disruption.latest, latest: disruption.earlier })).toBe(
      `A larger share of ${DISRUPTION} claims held up, up from 37.5% to 43.0%. The share with no clear result fell from 26.8% to 21.8%, while the share that missed edged down from 35.7% to 35.3%.`,
    );
    expect(whatChangedSummary({ ...disruption, earlier: disruption.latest })).toBe(
      `About the same share of ${DISRUPTION} claims held up: 37.5% in both periods.`,
    );
  });

  it("names the largest drop as the trend to watch, both areas on an exact tie, and nothing when no area fell", () => {
    const trend = readyTrend(TREND_WEEKS);
    expect(trendsToWatch(trend).map((entry) => entry.area)).toEqual([DISRUPTION]);
    const tied = { ...trend, areas: trend.areas.map((entry) => ({ ...entry, largestDrop: entry.area === DISRUPTION || entry.area === AREAS[0] })) };
    expect(trendsToWatch(tied)).toHaveLength(2);
    expect(trendsToWatch(readyTrend([...trendWeeks(6, EARLIER), ...trendWeeks(10, EARLIER), PARTIAL_WEEK_14]))).toEqual([]);
    expect(trendsToWatch({ status: "unavailable", needed: null, blocker: null, waitingWeek: null })).toEqual([]);
  });

  // ---------- Things to watch (Overview carousel) ----------

  const OFFENSE = AREAS[1];
  const DEFENSE = AREAS[2];
  const trendsHref = (slug: string) => `/admin/claim-health?report=2026&view=trends&area=${slug}`;
  const withWeeks = (weeks: SeasonWeek[]) => {
    override = () => ({ status: 200, body: { ...SEASON_BODY, weeks } });
  };
  /** Offensive Output rises (281/455 to 300/457) while the other three areas fall. */
  const MIXED_LATEST: WindowTotals = { ...LATEST, [OFFENSE]: [300, 457] };

  it("orders the slides: largest decline, largest improvement, then the latest saved-pregame week", () => {
    const items = thingsToWatch([...trendWeeks(6, EARLIER), ...trendWeeks(10, MIXED_LATEST, 3), PARTIAL_WEEK_14]);
    expect(items.map((item) => item.kind)).toEqual(["decline", "improvement", "saved-pregame"]);
    const [decline, improvement, saved] = items;
    if (decline.kind !== "decline" || improvement.kind !== "improvement" || saved.kind !== "saved-pregame") throw new Error("unexpected order");
    expect(decline.areas.map((entry) => entry.area)).toEqual([DISRUPTION]);
    expect(improvement.areas.map((entry) => entry.area)).toEqual([OFFENSE]);
    expect(improvement.areas[0].changePoints).toBe((300 / 457 - 281 / 455) * 100);
    // Week 14 has a saved-pregame grade but a pending final, so Week 13 is the latest that qualifies.
    expect(saved).toMatchObject({ savedPregameGraded: 3, graded: 14 });
    expect(saved.week.week_label).toBe("Week 13");
  });

  it("omits a flat change, a missing comparison and a week with pending results", () => {
    const flat = thingsToWatch([...trendWeeks(6, EARLIER), ...trendWeeks(10, { ...EARLIER, [OFFENSE]: [2810001, 4550000] }), PARTIAL_WEEK_14]);
    expect(flat).toEqual([]);
    const missing = readyTrend([...trendWeeks(6, { [OFFENSE]: [0, 0] }), ...trendWeeks(10, { [OFFENSE]: [10, 20] }), PARTIAL_WEEK_14]);
    expect(largestImprovements(missing)).toEqual([]);
    expect(largestImprovements({ status: "unavailable", needed: null, blocker: null, waitingWeek: null })).toEqual([]);
    const pendingGrading: SeasonWeek = { ...PARTIAL_WEEK_14, summary: { ...WEEK_14, finals: 2, pending_final: 0, pending_grading: 1 } };
    expect(latestSavedPregameWeek([PARTIAL_WEEK_14, pendingGrading])).toBeNull();
  });

  it("picks the latest qualifying saved-pregame week, postseason included, whatever the response order", () => {
    const [w10, w11, w12, w13] = trendWeeks(10, LATEST, 1).map((week) => ({
      ...week,
      summary: { ...week.summary, by_evidence: { ...week.summary.by_evidence, saved_pregame: { ...EMPTY, graded: 2 } } },
    }));
    expect(latestSavedPregameWeek([w13, w10, w12, w11])?.week_label).toBe("Week 13");
    const wildCard: SeasonWeek = { ...w10, season_phase: "postseason", week_label: "Wild Card" };
    expect(latestSavedPregameWeek([wildCard, w13])?.week_label).toBe("Wild Card");
    expect(latestSavedPregameWeek(trendWeeks(6, EARLIER))).toBeNull();
  });

  it("Overview shows the decline first, moves between slides and links each one", async () => {
    const user = userEvent.setup();
    withWeeks([...trendWeeks(6, EARLIER), ...trendWeeks(10, MIXED_LATEST, 3), PARTIAL_WEEK_14]);
    renderPreview("/admin/claim-health?report=2026");
    const watch = await screen.findByTestId("things-to-watch");
    expect(within(watch).getByRole("heading", { name: "Things to watch" })).toBeInTheDocument();
    expect(screen.queryByText("Trend to watch")).not.toBeInTheDocument();
    const position = within(watch).getByTestId("watch-position");
    expect(position).toHaveTextContent("Showing 1 of 3");

    // Only the current slide is exposed; the others are hidden from assistive tech and the tab order.
    const decline = within(watch).getByTestId("watch-slide-decline");
    expect(decline).not.toHaveAttribute("aria-hidden");
    expect(decline).toHaveTextContent("Largest decline");
    expect(decline).toHaveTextContent("Down 5.5 percentage points");
    expect(decline).toHaveTextContent("Weeks 6–9 to Weeks 10–13 · 130 of 347 claims held up in Weeks 10–13");
    expect(within(watch).getByTestId("watch-slide-improvement")).toHaveAttribute("aria-hidden", "true");
    expect(within(watch).getByTestId("watch-slide-improvement")).toHaveClass("invisible");
    expect(within(watch).getByRole("link")).toHaveAttribute("href", trendsHref("disruption-and-turnovers"));
    expect(watch.querySelector("a a, a button, button a, button button")).toBeNull();

    await user.click(within(watch).getByRole("button", { name: "Next thing to watch" }));
    expect(position).toHaveTextContent("Showing 2 of 3");
    const improvement = within(watch).getByTestId("watch-slide-improvement");
    expect(improvement).not.toHaveClass("invisible");
    expect(decline).toHaveClass("invisible");
    expect(improvement).toHaveTextContent("Largest improvement");
    expect(improvement).toHaveTextContent("Up 3.9 percentage points");
    expect(improvement).toHaveTextContent("300 of 457 claims held up in Weeks 10–13");
    expect(within(watch).getByRole("link")).toHaveAttribute("href", trendsHref("offensive-output"));

    // Keyboard: the focused control answers Enter.
    within(watch).getByRole("button", { name: "Next thing to watch" }).focus();
    await user.keyboard("{Enter}");
    expect(position).toHaveTextContent("Showing 3 of 3");
    const saved = within(watch).getByTestId("watch-slide-saved-pregame");
    expect(saved).toHaveTextContent("Week 13");
    expect(saved).toHaveTextContent("3 of 14 graded finals");
    expect(saved).toHaveTextContent("saved pregame snapshots");
    expect(within(watch).getByRole("link")).toHaveAttribute("href", "/admin/claim-health?report=2026&week=13");

    await user.click(within(watch).getByRole("button", { name: "Previous thing to watch" }));
    expect(position).toHaveTextContent("Showing 2 of 3");
    expect(screen.getByTestId("evidence-coverage")).toBeInTheDocument();
  });

  it("Overview reranks the slides from the response instead of fixed areas", async () => {
    // Scoring Efficiency now falls furthest and Defensive Control rises furthest.
    withWeeks([
      ...trendWeeks(6, EARLIER),
      ...trendWeeks(10, { ...LATEST, [AREAS[0]]: [300, 686, 106], [DEFENSE]: [200, 254] }),
      PARTIAL_WEEK_14,
    ]);
    const user = userEvent.setup();
    renderPreview("/admin/claim-health?report=2026");
    const watch = await screen.findByTestId("things-to-watch");
    expect(within(watch).getByTestId("watch-position")).toHaveTextContent("Showing 1 of 2");
    expect(within(watch).getByRole("link")).toHaveAttribute("href", trendsHref("scoring-efficiency"));
    expect(within(watch).getByTestId("watch-slide-decline")).toHaveTextContent("Down 12.5 percentage points");
    expect(within(watch).getByTestId("watch-slide-decline")).not.toHaveTextContent(DISRUPTION);
    await user.click(within(watch).getByRole("button", { name: "Next thing to watch" }));
    expect(within(watch).getByRole("link")).toHaveAttribute("href", trendsHref("defensive-control"));
    expect(within(watch).queryByTestId("watch-slide-saved-pregame")).not.toBeInTheDocument();
  });

  it("Overview lists every area on an exact tie in one slide, each with its own link", async () => {
    withWeeks([
      ...trendWeeks(6, { ...EARLIER, [DEFENSE]: EARLIER[DISRUPTION] }),
      ...trendWeeks(10, { ...LATEST, [DEFENSE]: LATEST[DISRUPTION] }),
      PARTIAL_WEEK_14,
    ]);
    renderPreview("/admin/claim-health?report=2026");
    const slide = await screen.findByTestId("watch-slide-decline");
    expect(slide).toHaveTextContent("Tied for the largest drop in claims that held up.");
    expect(within(slide).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      trendsHref("defensive-control"),
      trendsHref("disruption-and-turnovers"),
    ]);
  });

  it("Overview shows one slide as a single card without navigation", async () => {
    // Every area rises; the largest rise is the only slide (no saved-pregame week qualifies).
    withWeeks([...trendWeeks(6, LATEST), ...trendWeeks(10, EARLIER), PARTIAL_WEEK_14]);
    renderPreview("/admin/claim-health?report=2026");
    const watch = await screen.findByTestId("things-to-watch");
    expect(within(watch).getByTestId("watch-slide-improvement")).toHaveTextContent("Up 5.5 percentage points");
    expect(within(watch).getByRole("link")).toHaveAttribute("href", trendsHref("disruption-and-turnovers"));
    expect(within(watch).queryByRole("button")).not.toBeInTheDocument();
    expect(within(watch).queryByTestId("watch-position")).not.toBeInTheDocument();
    expect(watch).not.toHaveAttribute("aria-roledescription");
  });

  it("Overview hides the section when no slide qualifies and keeps Evidence coverage", async () => {
    renderPreview("/admin/claim-health?report=2026");
    await screen.findByTestId("evidence-coverage");
    expect(screen.queryByTestId("things-to-watch")).not.toBeInTheDocument();
    expect(screen.queryByText("Things to watch")).not.toBeInTheDocument();
  });

  it.each(["earlier", "latest"] as const)("makes every outcome unavailable when the %s eligible denominator is zero", (window) => {
    const entry = readyTrend(TREND_WEEKS).areas[0];
    const unavailable = { ...entry, [window]: { ...entry[window], eligible: 0 } };
    outcomeBreakdown(unavailable).forEach((outcome) => {
      expect(window === "earlier" ? outcome.earlierRate : outcome.latestRate).toBeNull();
      expect(formatChange(outcome.changePoints)).toEqual({ text: "—", direction: null });
    });
    expect(whatChangedSummary(unavailable)).toBeNull();
  });

  it("selecting an area shows What changed? with period bars matching the exact counts, without week or game requests", async () => {
    override = () => ({ status: 200, body: { ...SEASON_BODY, weeks: TREND_WEEKS } });
    renderPreview("/admin/claim-health?report=2026&view=trends");
    const row = await screen.findByTestId("area-row-disruption-and-turnovers");
    expect(screen.queryByTestId("what-changed")).not.toBeInTheDocument();
    const requestCount = requests.length;
    await userEvent.click(row);
    expect(screen.getByTestId("location")).toHaveTextContent("report=2026&view=trends&area=disruption-and-turnovers");
    const panel = await screen.findByTestId("area-detail");
    let changed = within(panel).getByTestId("what-changed");
    expect(within(changed).getByTestId("what-changed-summary")).toHaveTextContent(
      "The share with no clear result rose from 21.8% to 26.8%, while the share that missed edged up from 35.3% to 35.7%.",
    );
    const takeaway = changed;
    expect(takeaway).not.toHaveTextContent("How the claims were graded");
    changed = within(panel).getByTestId("grade-breakdown");
    expect(changed).toHaveTextContent("How the claims were graded");
    expect(changed).toHaveTextContent("% of claims we could grade");
    expect(changed).not.toHaveTextContent(/share of eligible/i);
    expect(within(changed).getByTestId("share-period-earlier")).toHaveTextContent("Weeks 6–9 · 363 claims");
    expect(within(changed).getByTestId("share-period-latest")).toHaveTextContent("Weeks 10–13 · 347 claims");
    const legend = within(changed).getByTestId("outcome-legend");
    expect(legend).toHaveTextContent("Validated · held up");
    expect(legend).toHaveTextContent("Missed · evidence went against it");
    expect(legend).toHaveTextContent("Neutral / mixed · no clear result");

    const widths = (period: string) =>
      Array.from(within(changed).getByTestId(`share-bar-${period}`).children).map((segment) => [
        segment.getAttribute("data-outcome"),
        (segment as HTMLElement).style.width,
      ]);
    expect(widths("earlier")).toEqual([
      ["validated", `${(156 / 363) * 100}%`],
      ["not_validated", `${(128 / 363) * 100}%`],
      ["neutral_mixed", `${(79 / 363) * 100}%`],
    ]);
    expect(widths("latest")).toEqual([
      ["validated", `${(130 / 347) * 100}%`],
      ["not_validated", `${(124 / 347) * 100}%`],
      ["neutral_mixed", `${(93 / 347) * 100}%`],
    ]);
    expect(within(changed).getByTestId("share-bar-earlier")).toHaveAccessibleName(
      "Weeks 6–9: 156 validated, 128 missed, 79 neutral / mixed of 363 claims we could grade",
    );

    const validated = within(changed).getByTestId("trend-outcome-validated");
    expect(validated).toHaveTextContent("43.0%156/363");
    expect(validated).toHaveTextContent("37.5%130/347");
    const missed = within(changed).getByTestId("trend-outcome-not_validated");
    expect(missed).toHaveTextContent("35.3%128/363");
    expect(missed).toHaveTextContent("35.7%124/347");
    expect(within(missed).getByTestId("outcome-change")).toHaveTextContent("+0.5 ppUp");
    const neutral = within(changed).getByTestId("trend-outcome-neutral_mixed");
    expect(neutral).toHaveTextContent("21.8%79/363");
    expect(neutral).toHaveTextContent("26.8%93/347");
    expect(within(neutral).getByTestId("outcome-change")).toHaveTextContent("+5.0 ppUp");

    expect(within(panel).getByTestId("weekly-timeline")).toBeInTheDocument();
    expect(within(panel).getByTestId("week-figures")).toHaveTextContent("Week-by-week figures (14)");
    expect(within(panel).getByTestId("season-to-date")).toHaveTextContent("Season to date · all weeks");
    expect(within(panel).getByTestId("area-week-regular-week-13")).toHaveAttribute(
      "href",
      "/admin/claim-health?report=2026&week=13&area=disruption-and-turnovers",
    );
    expect(requests).toHaveLength(requestCount);
    expect(requests.every(({ url }) => !url.searchParams.has("week") && !url.searchParams.has("game_id"))).toBe(true);

    await userEvent.click(screen.getByTestId("area-row-disruption-and-turnovers"));
    expect(screen.queryByTestId("area-detail")).not.toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("report=2026&view=trends");
  });

  it("sums validated and eligible claims across Weeks 6–9 and 10–13 instead of averaging weekly rates", () => {
    const trend = readyTrend(TREND_WEEKS);
    expect([trend.earlier.firstWeek, trend.earlier.lastWeek, trend.latest.firstWeek, trend.latest.lastWeek]).toEqual([6, 9, 10, 13]);
    const row = (name: string) => {
      const entry = trend.areas.find((candidate) => candidate.area === name)!;
      return [
        `${entry.earlier.validated}/${entry.earlier.eligible}`, formatFraction(entry.earlier.rate),
        `${entry.latest.validated}/${entry.latest.eligible}`, formatFraction(entry.latest.rate),
        formatChange(entry.changePoints).text,
      ];
    };
    expect(row(AREAS[2])).toEqual(["158/245", "64.5%", "161/254", "63.4%", "−1.1 pp"]);
    expect(row(AREAS[1])).toEqual(["281/455", "61.8%", "267/457", "58.4%", "−3.3 pp"]);
    expect(row(AREAS[0])).toEqual(["374/665", "56.2%", "372/686", "54.2%", "−2.0 pp"]);
    expect(row(DISRUPTION)).toEqual(["156/363", "43.0%", "130/347", "37.5%", "−5.5 pp"]);
    expect(trend.areas.filter((entry) => entry.largestDrop).map((entry) => entry.area)).toEqual([DISRUPTION]);

    // The fixture's weekly rates differ, so their plain average is not the window rate.
    const weekly = TREND_WEEKS.slice(0, 4).map((week) => week.summary.areas.find((a) => a.area === DISRUPTION)!.validation_rate!);
    const averaged = weekly.reduce((sum, rate) => sum + rate, 0) / weekly.length;
    expect(formatFraction(averaged)).not.toBe("43.0%");
  });

  it("keeps the newest visible week out until the next week or the postseason appears", () => {
    const complete14: SeasonWeek = { ...trendWeeks(14, LATEST)[0], week_label: "Week 14" };
    const through14 = [...TREND_WEEKS.slice(0, 8), complete14];
    expect(readyTrend(through14).latest.lastWeek).toBe(13);

    const week15: SeasonWeek = { ...PARTIAL_WEEK_14, week_label: "Week 15" };
    expect(readyTrend([...trendWeeks(7, EARLIER), ...trendWeeks(11, LATEST), week15]).latest.lastWeek).toBe(14);

    const wildCard: SeasonWeek = { ...PARTIAL_WEEK_14, season_phase: "postseason", week_label: "Wild Card" };
    expect(readyTrend([...trendWeeks(7, EARLIER), ...trendWeeks(11, LATEST), wildCard]).latest.lastWeek).toBe(14);
  });

  it("shows no trend when one of the eight weeks is missing, rather than reaching for other weeks", () => {
    const withGap = [...trendWeeks(2, EARLIER), ...TREND_WEEKS.filter((week) => week.week_label !== "Week 8")];
    expect(validationTrend(withGap)).toMatchObject({ status: "unavailable", needed: { firstWeek: 6, lastWeek: 13 }, blocker: "Week 8 has no report data" });
    expect(validationTrend(WEEKS)).toMatchObject({ status: "unavailable", needed: { firstWeek: 6, lastWeek: 13 } });
    expect(validationTrend(TREND_WEEKS.slice(4))).toMatchObject({ status: "unavailable", needed: { firstWeek: 6, lastWeek: 13 } });
    expect(validationTrend(trendWeeks(1, EARLIER))).toMatchObject({ status: "unavailable", needed: null, blocker: null });
  });

  it.each([
    ["a pending final", { pending_final: 1 }],
    ["a final still pending grading", { pending_grading: 1 }],
    ["a final neither graded nor unavailable", { graded: 13 }],
    ["no finals", { finals: 0, graded: 0, unavailable: 0 }],
  ])("shows no trend when a week in range has %s", (_case, change) => {
    const weeks = TREND_WEEKS.map((week) =>
      week.week_label === "Week 11" ? { ...week, summary: { ...week.summary, ...change } } : week,
    );
    expect(validationTrend(weeks).status).toBe("unavailable");
  });

  it("gives a zero denominator an em dash and no direction", () => {
    const weeks = [...trendWeeks(6, { ...EARLIER, [DISRUPTION]: [0, 0] }), ...TREND_WEEKS.slice(4)];
    const entry = readyTrend(weeks).areas.find((candidate) => candidate.area === DISRUPTION)!;
    expect(entry.earlier.rate).toBeNull();
    expect(formatFraction(entry.earlier.rate)).toBe("—");
    expect(formatChange(entry.changePoints)).toEqual({ text: "—", direction: null });
    expect(entry.largestDrop).toBe(false);
    expect(formatChange(1.24)).toEqual({ text: "+1.2 pp", direction: "up" });
    expect(formatChange(0.01)).toEqual({ text: "0.0 pp", direction: "flat" });
  });

  it("Claim Trends shows the two ranges once, aligned area figures, one largest-drop marker and saved-pregame coverage", async () => {
    override = (url) =>
      url.searchParams.has("week") || url.searchParams.has("game_id")
        ? undefined
        : { status: 200, body: { ...SEASON_BODY, weeks: TREND_WEEKS } };
    renderPreview("/admin/claim-health?report=2026&view=trends");
    const section = await screen.findByTestId("validation-trend");
    expect(screen.getByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    const row = within(section).getByTestId("trend-row-disruption-and-turnovers");
    expect(row).toHaveTextContent("Weeks 6–943.0%156/363");
    expect(row).toHaveTextContent("Weeks 10–1337.5%130/347");
    expect(row).toHaveTextContent("Season to date39.9%440/1,103");
    expect(within(row).getByTestId("trend-compact")).toHaveTextContent("43.0% → 37.5% · Weeks 6–9 to Weeks 10–13");
    expect(within(row).getByTestId("trend-change")).toHaveTextContent("−5.5 ppDown");
    expect(within(section).getAllByText("Largest drop")).toHaveLength(1);
    expect(row).toHaveTextContent("Largest drop");
    expect(within(row).getByRole("link")).toHaveAttribute(
      "href",
      "/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers",
    );
    const coverage = screen.getByTestId("compare-coverage");
    expect(coverage).toHaveTextContent("Weeks 6–9: 0 saved pregame · 56 reconstructed graded games.");
    expect(coverage).toHaveTextContent("Weeks 10–13: 1 saved pregame · 56 reconstructed graded games.");
    expect(screen.getByTestId("compare-reason")).toHaveTextContent("The latest four closed weeks against the four before them.");
    expect(screen.getByTestId("compare-waiting")).toHaveTextContent(
      "The automatic comparison waits for a later week to appear before including Week 14.",
    );
  });

  // ---------- Compare weeks ----------

  const COMPLETE_14: SeasonWeek = { ...trendWeeks(14, LATEST)[0], week_label: "Week 14" };
  const PENDING_15: SeasonWeek = { ...PARTIAL_WEEK_14, week_label: "Week 15" };
  const PENDING_16: SeasonWeek = { ...PARTIAL_WEEK_14, week_label: "Week 16" };
  const EIGHT_WEEKS = TREND_WEEKS.slice(0, 8);
  /** Week 14 as one graded Thursday game: 1 of 1 finals, 32 claims. */
  const ONE_GAME_14: SeasonWeek = {
    season_phase: "regular",
    week_label: "Week 14",
    summary: summary({
      games: 1, finals: 1, graded: 1, pending_final: 0, pending_grading: 0, unavailable: 0,
      claims: claims(4, 19, 9), picks: picks(0, 0, 1), areas: WEEK_14.areas,
    }),
  };
  const seasonOnly = (weeks: SeasonWeek[]) => {
    override = (url) =>
      url.searchParams.has("week") || url.searchParams.has("game_id") ? undefined : { status: 200, body: { ...SEASON_BODY, weeks } };
  };

  it("holds the previous ranges for one week and names the blocker, then calls older ranges historical", () => {
    const held = readyTrend([...TREND_WEEKS, PENDING_15]);
    expect(held).toMatchObject({ mode: "held", blocker: "Week 14 has 1 pending final", waitingWeek: 15, provisional: false });
    expect([held.earlier.firstWeek, held.latest.lastWeek]).toEqual([6, 13]);
    expect(held.areas.find((entry) => entry.area === DISRUPTION)?.changePoints).toBe((130 / 347 - 156 / 363) * 100);

    const historical = readyTrend([...TREND_WEEKS, PENDING_15, PENDING_16]);
    expect(historical).toMatchObject({ mode: "historical", blocker: "Week 15 has 1 pending final" });
    expect([historical.earlier.firstWeek, historical.latest.lastWeek]).toEqual([6, 13]);
    expect(readyTrend(TREND_WEEKS)).toMatchObject({ mode: "latest", blocker: null, waitingWeek: 14 });
  });

  it("advances the table, takeaway and Overview cards together once the pending grades arrive", () => {
    const advanced = [...EIGHT_WEEKS, COMPLETE_14, PENDING_15];
    const trend = readyTrend(advanced);
    expect(trend).toMatchObject({ mode: "latest", blocker: null });
    expect([trend.earlier.firstWeek, trend.earlier.lastWeek, trend.latest.firstWeek, trend.latest.lastWeek]).toEqual([7, 10, 11, 14]);
    const [card] = thingsToWatch(advanced);
    if (card.kind === "saved-pregame") throw new Error("expected a trend card");
    expect([card.earlier.firstWeek, card.latest.lastWeek, card.mode]).toEqual([7, 14, "latest"]);
    const [heldCard] = thingsToWatch([...TREND_WEEKS, PENDING_15]);
    if (heldCard.kind === "saved-pregame") throw new Error("expected a trend card");
    expect([heldCard.latest.lastWeek, heldCard.mode]).toEqual([13, "held"]);
  });

  it("sums a custom comparison from its own weeks and marks the newest week provisional without a largest drop", () => {
    const weeks = [...EIGHT_WEEKS, ONE_GAME_14];
    const custom = readyTrend(weeks);
    expect(custom.mode).toBe("latest");
    const provisional = validationTrend(weeks, { endWeek: 14, length: 2 });
    if (provisional.status !== "ready") throw new Error("expected a custom comparison");
    expect(provisional).toMatchObject({ mode: "custom", provisional: true, length: 2 });
    expect([provisional.earlier.firstWeek, provisional.earlier.lastWeek, provisional.latest.firstWeek, provisional.latest.lastWeek]).toEqual([11, 12, 13, 14]);
    expect(provisional.areas.some((entry) => entry.largestDrop)).toBe(false);
    const disruption = provisional.areas.find((entry) => entry.area === DISRUPTION)!;
    const weekCounts = (label: string) => weeks.find((week) => week.week_label === label)!.summary.areas.find((entry) => entry.area === DISRUPTION)!;
    expect(disruption.latest.validated).toBe(weekCounts("Week 13").validated + weekCounts("Week 14").validated);
    expect(disruption.latest.eligible).toBe(weekCounts("Week 13").eligible + weekCounts("Week 14").eligible);
    expect(disruption.latest.rate).toBe(disruption.latest.validated / disruption.latest.eligible);

    const closedCustom = validationTrend(weeks, { endWeek: 12, length: 3 });
    expect(closedCustom).toMatchObject({ status: "ready", mode: "custom", provisional: false });
    // A choice the report cannot support falls back to the automatic comparison.
    expect(validationTrend(weeks, { endWeek: 30, length: 4 })).toMatchObject({ mode: "latest" });
    expect(validationTrend(TREND_WEEKS, { endWeek: 14, length: 2 })).toMatchObject({ mode: "latest" });
  });

  it("lists every week as an option with the reason it cannot be used", () => {
    const options = comparisonOptions(TREND_WEEKS, 4);
    const option = (week: number) => options.find((candidate) => candidate.endWeek === week)!;
    expect(option(13)).toMatchObject({ available: true, reason: null, provisional: false });
    expect(option(14)).toMatchObject({ available: false, reason: "Week 14 has 1 pending final", provisional: true });
    expect(option(12)).toMatchObject({ available: false, reason: "Week 5 has no report data" });
    expect(option(7)).toMatchObject({ available: false, reason: "Not enough earlier weeks" });
    expect(comparisonOptions(TREND_WEEKS, 2).find((candidate) => candidate.endWeek === 9)).toMatchObject({ available: true });
    expect(comparisonOptions([...EIGHT_WEEKS, ONE_GAME_14], 4).at(-1)).toMatchObject({
      endWeek: 14, available: true, provisional: true, gradedFinals: 1, claims: 32,
    });
  });

  it("reads a custom comparison from the address only when both values are well formed", () => {
    const read = (query: string) => compareFromParams(new URLSearchParams(query));
    expect(read("end=12&len=2")).toEqual({ endWeek: 12, length: 2 });
    expect(read("end=12")).toBeNull();
    expect(read("end=12&len=5")).toBeNull();
    expect(read("end=0&len=4")).toBeNull();
    expect(read("end=1e1&len=4")).toBeNull();
    expect(previewHref({ view: "trends", area: DISRUPTION })).not.toContain("end=");
    expect(previewHref({ view: "trends", area: DISRUPTION, compare: { endWeek: 12, length: 2 } })).toBe(
      "/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers&end=12&len=2",
    );
  });

  it("keeps the timeline in week order with distinct gaps for no report data, pending and no gradable claims", () => {
    const weeks = [WEEKS[0], ...TREND_WEEKS.filter((week) => week.week_label !== "Week 8")];
    const slots = areaTimeline(weeks, DISRUPTION, validationTrend(weeks));
    expect(slots.map((slot) => slot.short)).toEqual(Array.from({ length: 14 }, (_, index) => String(index + 1)));
    const state = (week: number) => slots[week - 1].state;
    expect([state(1), state(2), state(8), state(9), state(14)]).toEqual(["no-claims", "no-report", "no-report", "rate", "pending"]);
    expect(slots[7]).toMatchObject({ week: null, label: "Week 8", key: "regular-week-8" });

    const ranged = areaTimeline(TREND_WEEKS, DISRUPTION, validationTrend(TREND_WEEKS));
    expect(ranged.map((slot) => slot.range).slice(5)).toEqual([
      "earlier", "earlier", "earlier", "earlier", "latest", "latest", "latest", "latest", null,
    ]);
    expect(ranged[12]).toMatchObject({ graded: 14, savedPregameGraded: 1, reconstructedGraded: 14 });
  });

  it("Claim Trends shows held ranges with the blocker, and Overview carries the historical label", async () => {
    seasonOnly([...TREND_WEEKS, PENDING_15]);
    const first = renderPreview("/admin/claim-health?report=2026&view=trends");
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(screen.getByTestId("compare-reason")).toHaveTextContent(
      "Still comparing Weeks 6–9 and Weeks 10–13, the previous closed ranges. Week 14 has 1 pending final.",
    );
    expect(screen.getByTestId("compare-waiting")).toHaveTextContent("before including Week 15");
    expect(screen.getByTestId("compare-weeks")).not.toHaveTextContent("Historical comparison");
    first.unmount();

    seasonOnly([...TREND_WEEKS, PENDING_15, PENDING_16]);
    const second = renderPreview("/admin/claim-health?report=2026&view=trends");
    await screen.findByTestId("trend-ranges");
    expect(screen.getByTestId("compare-weeks")).toHaveTextContent("Historical comparison");
    expect(screen.getByTestId("compare-reason")).toHaveTextContent("Week 15 has 1 pending final.");
    second.unmount();

    renderPreview("/admin/claim-health?report=2026");
    const decline = await screen.findByTestId("watch-slide-decline");
    expect(decline).toHaveTextContent("Historical comparison");
    expect(decline).toHaveTextContent("Weeks 6–9 to Weeks 10–13");
  });

  it("Claim Trends labels a 1-of-1 newest week provisional, shows its sample and hides the largest-drop badge", async () => {
    seasonOnly([...EIGHT_WEEKS, ONE_GAME_14]);
    renderPreview("/admin/claim-health?report=2026&view=trends&end=14&len=4");
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 7–10 → Weeks 11–14");
    const control = screen.getByTestId("compare-weeks");
    expect(control).toHaveTextContent("Custom comparison");
    expect(screen.getByTestId("compare-provisional")).toHaveTextContent(
      "Provisional: Week 14 has 1 graded final and 32 claims we could grade in the report so far",
    );
    expect(screen.queryByTestId("compare-waiting")).not.toBeInTheDocument();
    expect(screen.queryByText("Largest drop")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("trend-row-disruption-and-turnovers")).getByTestId("trend-change")).toHaveTextContent("Provisional");
  });

  it("previews custom ranges before applying them and explains an unavailable choice", async () => {
    const user = userEvent.setup();
    seasonOnly(TREND_WEEKS);
    renderPreview("/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers");
    const change = await screen.findByTestId("change-weeks");
    expect(within(change).getByTestId("compare-preview")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(within(change).getByRole("option", { name: "Week 14 · Week 14 has 1 pending final" })).toBeDisabled();

    await user.selectOptions(within(change).getByLabelText("Weeks per range"), "2");
    expect(within(change).getByTestId("compare-preview")).toHaveTextContent("Weeks 10–11 → Weeks 12–13");
    await user.selectOptions(within(change).getByLabelText("Later range ends at"), "9");
    expect(within(change).getByTestId("compare-preview")).toHaveTextContent("Weeks 6–7 → Weeks 8–9");
    expect(screen.getByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(within(change).getByTestId("compare-apply")).toHaveAttribute(
      "href",
      "/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers&end=9&len=2",
    );

    await user.selectOptions(within(change).getByLabelText("Weeks per range"), "4");
    expect(within(change).getByTestId("compare-preview")).toHaveTextContent("Week 9 cannot end the later range: Week 5 has no report data.");
    expect(within(change).getByRole("button", { name: "Apply" })).toBeDisabled();
    expect(within(change).queryByTestId("compare-apply")).not.toBeInTheDocument();
  });

  it("keeps a custom comparison and the area through a week and a game and back, and resets to latest", async () => {
    const user = userEvent.setup();
    seasonOnly(TREND_WEEKS);
    renderPreview("/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers&end=12&len=2");
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 9–10 → Weeks 11–12");
    const panel = screen.getByTestId("area-detail");
    expect(within(panel).getByTestId("timeline-range-latest")).toHaveTextContent("Later range · Weeks 11–12");
    expect(within(panel).getByTestId("timeline-slot-regular-week-13")).not.toHaveAttribute("data-range");
    expect(within(panel).getByTestId("timeline-slot-regular-week-12")).toHaveAttribute("data-range", "latest");

    await user.click(within(panel).getByTestId("area-week-regular-week-13"));
    await screen.findByTestId("week-area");
    expect(screen.getByTestId("location")).toHaveTextContent("week=13&area=disruption-and-turnovers&end=12&len=2");
    await user.click(screen.getByTestId(`game-row-${DAL_SEA}`));
    await screen.findByTestId("claims-card");
    expect(screen.getByTestId("location")).toHaveTextContent("area=disruption-and-turnovers&end=12&len=2");
    await user.click(screen.getByRole("link", { name: "Back to Week 13" }));
    await screen.findByTestId("week-area");
    await user.click(screen.getByRole("link", { name: "Season" }));
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 9–10 → Weeks 11–12");
    expect(screen.getByTestId("location")).toHaveTextContent("view=trends&area=disruption-and-turnovers&end=12&len=2");
    expect(screen.getByTestId("area-detail")).toBeInTheDocument();

    await user.click(screen.getByTestId("compare-reset"));
    expect(screen.getByTestId("location")).toHaveTextContent("report=2026&view=trends&area=disruption-and-turnovers");
    expect(screen.getByTestId("location")).not.toHaveTextContent("end=");
    expect(screen.getByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(screen.queryByTestId("compare-reset")).not.toBeInTheDocument();
    expect(screen.getByTestId("area-detail")).toBeInTheDocument();
  });

  it("resets the week picker to the resolved automatic ranges after applying Week 14", async () => {
    const user = userEvent.setup();
    seasonOnly([...EIGHT_WEEKS, ONE_GAME_14]);
    renderPreview("/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers");
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");

    const change = screen.getByTestId("change-weeks");
    const summary = within(change).getByText("Change weeks", { exact: true });
    await user.click(summary);
    await user.selectOptions(within(change).getByLabelText("Later range ends at"), "14");
    await user.selectOptions(within(change).getByLabelText("Weeks per range"), "4");
    expect(within(change).getByTestId("compare-preview")).toHaveTextContent("Weeks 7–10 → Weeks 11–14");
    await user.click(within(change).getByTestId("compare-apply"));
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 7–10 → Weeks 11–14");
    expect(screen.getByTestId("location")).toHaveTextContent("end=14&len=4");

    // Close and reopen the picker so the test checks its persisted draft, not just the applied ranges.
    await user.click(summary);
    await user.click(screen.getByTestId("compare-reset"));
    expect(screen.getByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(screen.getByTestId("location")).toHaveTextContent("area=disruption-and-turnovers");
    expect(screen.getByTestId("location")).not.toHaveTextContent("end=");
    expect(screen.getByTestId("location")).not.toHaveTextContent("len=");

    await user.click(summary);
    expect(within(change).getByLabelText("Later range ends at")).toHaveValue("13");
    expect(within(change).getByLabelText("Weeks per range")).toHaveValue("4");
    expect(within(change).getByTestId("compare-preview")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(screen.getByTestId("area-detail")).toBeInTheDocument();
  });

  it("says so when a link's custom weeks are not in the report and shows the automatic comparison", async () => {
    seasonOnly(TREND_WEEKS);
    renderPreview("/admin/claim-health?report=2026&view=trends&end=30&len=4");
    expect(await screen.findByTestId("trend-ranges")).toHaveTextContent("Weeks 6–9 → Weeks 10–13");
    expect(screen.getByTestId("compare-fallback")).toBeInTheDocument();
    expect(screen.getByTestId("compare-weeks")).not.toHaveTextContent("Custom comparison");
  });

  it("the selected area's timeline labels each gap, keeps a missing week in place and shows period rates from summed claims", async () => {
    seasonOnly([WEEKS[0], ...TREND_WEEKS]);
    renderPreview("/admin/claim-health?report=2026&view=trends&area=disruption-and-turnovers");
    const timeline = await screen.findByTestId("weekly-timeline");
    expect(within(timeline).getByTestId("timeline-range-earlier")).toHaveTextContent("Earlier range · Weeks 6–9 · 43.0% · 156/363 claims we could grade");
    expect(within(timeline).getByTestId("timeline-range-latest")).toHaveTextContent("Later range · Weeks 10–13 · 37.5% · 130/347 claims we could grade");
    expect(within(timeline).getByTestId("timeline-slot-regular-week-1")).toHaveAttribute("data-state", "no-claims");
    expect(within(timeline).getByTestId("timeline-slot-regular-week-5")).toHaveAttribute("data-state", "no-report");
    expect(within(timeline).getByTestId("timeline-slot-regular-week-14")).toHaveAttribute("data-state", "pending");
    expect(within(timeline).getByTestId("timeline-slot-regular-week-9")).toHaveAttribute("data-range", "earlier");
    const gaps = within(timeline).getByTestId("timeline-gaps");
    expect(gaps).toHaveTextContent("Week 1 – No claims could be graded");
    expect(gaps).toHaveTextContent("Week 5 × No report data");
    expect(gaps).toHaveTextContent("Week 14 … Pending");
    expect(within(timeline).getByTestId("timeline-chart")).toHaveAccessibleName(/Later range: Weeks 10–13 · 37\.5% · 130\/347\./);

    const figures = screen.getByTestId("week-figures");
    expect(within(figures).getByTestId("figures-range-latest")).toHaveTextContent("Later range · Weeks 10–13 · 37.5% · 130/347");
    expect(within(figures).getByTestId("area-week-missing-regular-week-5")).toHaveTextContent("No report data");
    expect(within(figures).queryByTestId("area-week-regular-week-5")).not.toBeInTheDocument();
    expect(within(figures).getByTestId("area-week-regular-week-14")).toHaveTextContent("Pending");
    expect(within(figures).getByTestId("area-week-regular-week-13")).toHaveTextContent("14 graded: 1 saved pregame · 14 reconstructed");
  });

  it("Claim Trends says so when eight closed weeks are not available and still lists season rates", async () => {
    renderPreview("/admin/claim-health?report=2026&view=trends");
    expect(await screen.findByTestId("trend-empty")).toHaveTextContent("Weeks 6–13 must all be reported");
    expect(screen.queryByTestId("trend-ranges")).not.toBeInTheDocument();
    expect(screen.getByTestId("trend-row-disruption-and-turnovers")).toHaveTextContent("Season");
    expect(screen.queryByTestId("trend-change")).not.toBeInTheDocument();
  });
});
