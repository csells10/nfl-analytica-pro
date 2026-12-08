import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import rawExport from "@/data/claim-health-games-2026.json";
import {
  areaBreakdown,
  countClaims,
  findGame,
  formatRate,
  parsePreviewExport,
  previewHref,
  rate,
  reconcileExport,
  splitBySource,
  summarizeGames,
  summarizeWeeks,
  type PreviewExport,
} from "@/lib/claim-health-preview";

const mocks = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("@/lib/admin-api", () => ({
  useMe: () => ({ data: { is_admin: mocks.isAdmin }, isLoading: false }),
}));

vi.mock("@/lib/firebase", () => ({ getAuthToken: vi.fn(async () => null), firebaseAuth: {} }));

import HistoricalPreview from "@/components/admin/HistoricalPreview";

const data = parsePreviewExport(rawExport as unknown) as PreviewExport;
const PIT_CLE = "20261001_PIT@CLE";
const CAR_TB = "20261130_CAR@TB";

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderPreview(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
});

describe("2026 preview counting rules", () => {
  it("reconciles the frozen export to 192 finals, 176 graded games and 5,309 claims", () => {
    expect(data).not.toBeNull();
    expect(reconcileExport(data)).toEqual({ ok: true, finals: 192, graded: 176, claims: 5309, duplicateGameIds: 0 });
  });

  it("fails reconciliation when a total differs", () => {
    const short: PreviewExport = { ...data, games: data.games.slice(1) };
    expect(reconcileExport(short).ok).toBe(false);
  });

  it("rejects an unsupported export shape", () => {
    expect(parsePreviewExport({ games: [{ game_id: "x" }] })).toBeNull();
    expect(parsePreviewExport(null)).toBeNull();
  });

  it("shows an em dash for a zero denominator", () => {
    expect(rate(0, 0)).toBeNull();
    expect(formatRate(0, 0)).toBe("—");
    expect(formatRate(20, 32)).toBe("62.5%");
  });

  it("excludes unavailable claims from eligible claims and keeps neutral/mixed", () => {
    const counts = countClaims([
      { claim_id: "a", core_area: "x", claim_text: null, grade: "validated" },
      { claim_id: "b", core_area: "x", claim_text: null, grade: "neutral_mixed" },
      { claim_id: "c", core_area: "x", claim_text: null, grade: "not_validated" },
      { claim_id: "d", core_area: "x", claim_text: null, grade: "unavailable" },
    ]);
    expect(counts.eligible).toBe(3);
    expect(counts.validated).toBe(1);
  });

  it("splits coverage into 1 saved pregame, 175 reconstructed and 16 unavailable", () => {
    const split = splitBySource(data.games);
    expect(split.savedPregame.finals).toBe(1);
    expect(split.reconstructed.finals).toBe(175);
    expect(split.unavailable.finals).toBe(16);
  });

  it("counts only decided picks toward accuracy", () => {
    const { picks } = summarizeGames(data.games);
    expect(picks.decided).toBe(picks.correct + picks.incorrect);
    expect(picks).toMatchObject({ correct: 76, incorrect: 46, noPick: 53, undecided: 1 });
  });

  it("Week 1 has 16 finals, zero graded and no rate", () => {
    const week1 = summarizeWeeks(data)[0];
    expect(week1.week).toBe(1);
    expect(week1.all.finals).toBe(16);
    expect(week1.all.graded).toBe(0);
    expect(formatRate(week1.all.claims.validated, week1.all.claims.eligible)).toBe("—");
  });

  it("PIT at CLE counts toward claims and adds zero picks", () => {
    const game = findGame(data, PIT_CLE)!;
    expect(game.evidence_source).toBe("saved_pregame");
    expect(countClaims(game.claims)).toMatchObject({ total: 25, validated: 11, missed: 6, neutralMixed: 8, unavailable: 0 });
    expect(summarizeGames([game]).picks).toMatchObject({ decided: 0, noPick: 1 });
  });

  it("CAR at TB area breakdown is 12/12, 8/9, 0/5 and 0/6", () => {
    expect(areaBreakdown(findGame(data, CAR_TB)!)).toEqual([
      { area: "Scoring Efficiency", validated: 12, eligible: 12 },
      { area: "Offensive Output", validated: 8, eligible: 9 },
      { area: "Defensive Control", validated: 0, eligible: 5 },
      { area: "Disruption and Turnovers", validated: 0, eligible: 6 },
    ]);
  });
});

describe("2026 preview screens", () => {
  it("is hidden from non-admins", async () => {
    mocks.isAdmin = false;
    renderPreview(previewHref());
    expect(await screen.findByText("Admin access required.")).toBeInTheDocument();
    expect(screen.queryByText("Final games graded")).not.toBeInTheDocument();
  });

  it("season overview leads with coverage and lists every week", async () => {
    renderPreview(previewHref());
    expect(await screen.findByText("176 of 192")).toBeInTheDocument();
    expect(screen.getByText("91.7% of final games")).toBeInTheDocument();
    expect(screen.getByText("5,309")).toBeInTheDocument();
    for (let week = 1; week <= 13; week += 1) {
      expect(screen.getByTestId(`week-row-${week}`)).toHaveAttribute("href", previewHref({ week }));
    }
    expect(within(screen.getByTestId("week-row-1")).getByText("Pregame inputs unavailable")).toBeInTheDocument();
    expect(within(screen.getByTestId("week-row-1")).getByText("—")).toBeInTheDocument();
    expect(screen.getByTestId("results-saved_pregame")).toHaveTextContent("11 of 25 eligible claims");
    expect(screen.getByTestId("results-saved_pregame")).toHaveTextContent("0 of 0 decided picks");
  });

  it("Week 1 explains why nothing is graded and still lists all 16 finals", async () => {
    renderPreview(previewHref({ week: 1 }));
    expect(await screen.findByTestId("week-unavailable")).toHaveTextContent("Pregame inputs unavailable");
    expect(screen.getAllByTestId(/^game-row-/)).toHaveLength(16);
    expect(screen.getByText("Nothing to grade")).toBeInTheDocument();
    expect(screen.queryByTestId("results-reconstructed")).not.toBeInTheDocument();
  });

  it("Week 4 lists 16 finals with PIT at CLE as saved pregame and no pick", async () => {
    renderPreview(previewHref({ week: 4 }));
    const row = await screen.findByTestId(`game-row-${PIT_CLE}`);
    expect(screen.getAllByTestId(/^game-row-/)).toHaveLength(16);
    expect(row).toHaveTextContent("Saved pregame");
    expect(row).toHaveTextContent("No pick");
    expect(row).toHaveTextContent("11/25");
    expect(screen.getByTestId("results-saved_pregame")).toBeInTheDocument();
    expect(screen.getByTestId("results-reconstructed")).toBeInTheDocument();
  });

  it("season → week → game → back keeps the week and uses the full game ID", async () => {
    const user = userEvent.setup();
    renderPreview(previewHref());
    await user.click(await screen.findByTestId("week-row-12"));
    await user.click(await screen.findByTestId(`game-row-${CAR_TB}`));
    expect(screen.getByTestId("location")).toHaveTextContent(`game=${encodeURIComponent(CAR_TB)}`);

    expect(screen.getByTestId("game-result")).toHaveTextContent("Carolina Panthers won 38–20");
    const pick = screen.getByTestId("pick-card");
    expect(pick).toHaveTextContent("Picked Tampa Bay Buccaneers");
    expect(pick).toHaveTextContent("Pick missed");
    expect(pick).toHaveTextContent("Mixed Profile");
    expect(pick).toHaveTextContent("Low");
    expect(screen.getByTestId("claims-card")).toHaveTextContent("20 of 32 claims validated");
    expect(screen.getByTestId("area-Scoring Efficiency")).toHaveTextContent("12/12");
    expect(screen.getByTestId("area-Offensive Output")).toHaveTextContent("8/9");
    expect(screen.getByTestId("area-Defensive Control")).toHaveTextContent("0/5");
    expect(screen.getByTestId("area-Disruption and Turnovers")).toHaveTextContent("0/6");

    await user.click(screen.getByRole("button", { name: /View claims \(32\)/ }));
    expect(screen.getAllByText("Missed").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("link", { name: /Back to Week 12/ }));
    expect(screen.getByTestId("location")).toHaveTextContent(previewHref({ week: 12 }));
    expect(await screen.findByTestId(`game-row-${CAR_TB}`)).toBeInTheDocument();
  });

  it("PIT at CLE opens directly from its game ID with no pick and its claim outcomes", async () => {
    renderPreview(previewHref({ gameId: PIT_CLE }));
    const pick = await screen.findByTestId("pick-card");
    expect(pick).toHaveTextContent("No pick");
    expect(pick).not.toHaveTextContent("Pick missed");
    const claims = screen.getByTestId("claims-card");
    expect(claims).toHaveTextContent("11 of 25 claims validated");
    expect(claims).toHaveTextContent("Missed6");
    expect(claims).toHaveTextContent("Neutral / mixed8");
    expect(screen.getAllByText("Saved pregame").length).toBeGreaterThan(0);
  });

  it("keeps missing inputs distinct from an explicit no pick", async () => {
    renderPreview(previewHref({ gameId: "20260909_NE@SEA" }));
    expect(await screen.findByText("Pregame inputs unavailable.")).toBeInTheDocument();
    expect(screen.queryByTestId("pick-card")).not.toBeInTheDocument();
  });
});
