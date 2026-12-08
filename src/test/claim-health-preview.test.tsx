import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import rawExport from "@/data/claim-health-games-2026.json";
import {
  areaBreakdown,
  areaByWeek,
  areaFromSlug,
  claimsByPickOutcome,
  countClaims,
  findGame,
  formatRate,
  lowestWeekCount,
  parsePreviewExport,
  previewHref,
  rankAreas,
  rate,
  reconcileExport,
  savedPregameClaims,
  splitBySource,
  summarizeArea,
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
const DISRUPTION = "Disruption and Turnovers";
const DISRUPTION_ROW = "area-row-disruption-and-turnovers";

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

describe("2026 preview season figures", () => {
  const weeks = summarizeWeeks(data);

  it("winner-pick accuracy is 76 of 122 decided picks, all reconstructed", () => {
    const { picks } = summarizeGames(data.games);
    expect(picks).toMatchObject({ correct: 76, decided: 122, noPick: 53, undecided: 1, unavailable: 16 });
    expect(formatRate(picks.correct, picks.decided)).toBe("62.3%");
    expect(splitBySource(data.games).reconstructed.picks.decided).toBe(122);
  });

  it("coverage is 176 of 192 finals graded: 175 reconstructed and 1 saved pregame", () => {
    const split = splitBySource(data.games);
    expect(summarizeGames(data.games)).toMatchObject({ graded: 176, finals: 192 });
    expect(split.reconstructed.graded).toBe(175);
    expect(split.savedPregame.graded).toBe(1);
  });

  it("ranks the four areas from lowest to highest validation rate", () => {
    const ranked = rankAreas(data.games).map(({ area, counts }) => [
      area,
      counts.validated,
      counts.eligible,
      formatRate(counts.validated, counts.eligible),
    ]);
    expect(ranked).toEqual([
      ["Disruption and Turnovers", 432, 1075, "40.2%"],
      ["Scoring Efficiency", 1045, 2066, "50.6%"],
      ["Defensive Control", 455, 778, "58.5%"],
      ["Offensive Output", 816, 1390, "58.7%"],
    ]);
  });

  it("Disruption and Turnovers splits into 432 validated, 399 missed and 244 neutral/mixed", () => {
    expect(summarizeArea(data.games, DISRUPTION)).toMatchObject({
      validated: 432,
      missed: 399,
      neutralMixed: 244,
      unavailable: 0,
      eligible: 1075,
    });
  });

  it("Disruption and Turnovers ranked lowest in 10 of 12 graded weeks", () => {
    expect(lowestWeekCount(weeks, DISRUPTION)).toEqual({ lowest: 10, gradedWeeks: 12 });
    expect(lowestWeekCount(weeks, "Scoring Efficiency").lowest).toBe(2);
  });

  it("an area's weekly results are chronological and Week 1 has no rate", () => {
    const byWeek = areaByWeek(weeks, DISRUPTION);
    expect(byWeek.map((result) => result.week)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(byWeek[0].counts.eligible).toBe(0);
    expect(byWeek[0].lowest).toBe(false);
    expect(byWeek[1].counts).toMatchObject({ validated: 36, eligible: 94 });
    expect(byWeek[3].counts).toMatchObject({ validated: 32, eligible: 89 });
    expect(byWeek[3].lowest).toBe(false);
  });

  it("claims held in 1,445 of 2,314 correct-pick and 511 of 1,388 missed-pick claims", () => {
    const held = claimsByPickOutcome(data.games);
    expect(held.correctPick).toMatchObject({ validated: 1445, eligible: 2314 });
    expect(held.missedPick).toMatchObject({ validated: 511, eligible: 1388 });
    expect(formatRate(1445, 2314)).toBe("62.4%");
    expect(formatRate(511, 1388)).toBe("36.8%");
  });

  it("counts saved-pregame claims for the view: 25 in the season, 7 in Disruption and Turnovers", () => {
    expect(savedPregameClaims(data.games)).toBe(25);
    expect(savedPregameClaims(data.games, DISRUPTION)).toBe(7);
    expect(savedPregameClaims(weeks[1].games)).toBe(0);
  });

  it("Week 4 across all areas is 222 of 471 with saved-pregame and reconstructed claims combined", () => {
    const week4 = weeks.find((week) => week.week === 4)!;
    expect(week4.all.claims).toMatchObject({ validated: 222, eligible: 471 });
    expect(formatRate(222, 471)).toBe("47.1%");
  });

  it("only the four known areas can be selected by link", () => {
    expect(areaFromSlug("disruption-and-turnovers")).toBe(DISRUPTION);
    expect(areaFromSlug("not-an-area")).toBeNull();
    expect(previewHref({ week: 4, area: DISRUPTION })).toBe(
      "/admin/claim-health?report=2026&week=4&area=disruption-and-turnovers",
    );
  });
});


describe("2026 preview screens", () => {
  it("is hidden from non-admins", async () => {
    mocks.isAdmin = false;
    renderPreview(previewHref());
    expect(await screen.findByText("Admin access required.")).toBeInTheDocument();
    expect(screen.queryByTestId("pick-record")).not.toBeInTheDocument();
  });

  it("season page leads with the pick record, then the four areas, then the weeks", async () => {
    renderPreview(previewHref());
    const record = await screen.findByTestId("pick-record");
    expect(record).toHaveTextContent("62.3%");
    expect(record).toHaveTextContent("76 correct of 122 decided picks");
    expect(record).toHaveTextContent("All 122 decided picks in this preview were reconstructed.");
    expect(screen.getByTestId("coverage-line")).toHaveTextContent(
      "176 of 192 finals graded · 175 reconstructed · 1 saved pregame",
    );

    const areaRows = screen.getAllByTestId(/^area-row-/);
    expect(areaRows.map((row) => row.getAttribute("data-testid"))).toEqual([
      "area-row-disruption-and-turnovers",
      "area-row-scoring-efficiency",
      "area-row-defensive-control",
      "area-row-offensive-output",
    ]);
    expect(areaRows[0]).toHaveTextContent("40.2%");
    expect(areaRows[0]).toHaveTextContent("432/1,075");
    expect(areaRows[1]).toHaveTextContent("50.6%");
    expect(areaRows[1]).toHaveTextContent("1,045/2,066");
    expect(areaRows[2]).toHaveTextContent("58.5%");
    expect(areaRows[2]).toHaveTextContent("455/778");
    expect(areaRows[3]).toHaveTextContent("58.7%");
    expect(areaRows[3]).toHaveTextContent("816/1,390");
    expect(screen.getByText(/Includes 25 saved-pregame claims\./)).toBeInTheDocument();

    const firstWeek = screen.getByTestId("week-row-1");
    const follows = (earlier: Element, later: Element) =>
      Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(record, areaRows[0])).toBe(true);
    expect(follows(areaRows[3], firstWeek)).toBe(true);

    for (let week = 1; week <= 13; week += 1) {
      expect(screen.getByTestId(`week-row-${week}`)).toHaveAttribute("href", previewHref({ week }));
    }
    expect(firstWeek).toHaveTextContent("Pregame inputs unavailable");
    expect(screen.getByTestId("week-validation-4")).toHaveTextContent("47.1%");
    expect(screen.getByTestId("week-validation-4")).toHaveTextContent("222/471");

    // Supporting detail starts collapsed.
    expect(screen.queryByTestId("area-detail")).not.toBeInTheDocument();
    expect(screen.queryByTestId("held-correct")).not.toBeInTheDocument();
    expect(screen.queryByTestId("results-saved_pregame")).not.toBeInTheDocument();
  });

  it("Pick details shows claims held in correct-pick and missed-pick games", async () => {
    const user = userEvent.setup();
    renderPreview(previewHref());
    await user.click(await screen.findByRole("button", { name: "Pick details" }));
    expect(screen.getByTestId("held-correct")).toHaveTextContent("62.4%");
    expect(screen.getByTestId("held-correct")).toHaveTextContent("1,445/2,314");
    expect(screen.getByTestId("held-missed")).toHaveTextContent("36.8%");
    expect(screen.getByTestId("held-missed")).toHaveTextContent("511/1,388");
    expect(screen.getByTestId("picks-left-out")).toHaveTextContent(
      "53 no-pick games · 1 tie · 16 with pregame inputs unavailable",
    );
  });

  it("Data details keeps saved-pregame and reconstructed results apart", async () => {
    const user = userEvent.setup();
    renderPreview(previewHref());
    await user.click(await screen.findByRole("button", { name: "Data details" }));
    expect(screen.getByTestId("results-saved_pregame")).toHaveTextContent("11 of 25 eligible claims");
    expect(screen.getByTestId("results-saved_pregame")).toHaveTextContent("0 of 0 decided picks");
    expect(screen.getByTestId("results-reconstructed")).toHaveTextContent("76 of 122 decided picks");
  });

  it("one tap on Disruption and Turnovers shows 432 validated, 399 missed and 244 neutral/mixed", async () => {
    const user = userEvent.setup();
    renderPreview(previewHref());
    await user.click(await screen.findByTestId(DISRUPTION_ROW));
    const detail = within(screen.getByTestId("area-detail"));
    expect(detail.getByTestId("outcome-validated")).toHaveTextContent("432");
    expect(detail.getByTestId("outcome-not_validated")).toHaveTextContent("399");
    expect(detail.getByTestId("outcome-neutral_mixed")).toHaveTextContent("244");
    expect(detail.getByTestId("area-lowest-weeks")).toHaveTextContent("Lowest-rated area in 10 of 12 graded weeks.");
    expect(detail.getByText(/Includes 7 saved-pregame claims\./)).toBeInTheDocument();

    const week1 = detail.getByTestId("area-week-1");
    expect(week1).toHaveTextContent("No eligible claims");
    expect(week1).toHaveTextContent("—");
    expect(detail.getByTestId("area-week-2")).toHaveTextContent("38.3%");
    expect(detail.getByTestId("area-week-2")).toHaveTextContent("36/94");
    expect(detail.getByTestId("area-week-2")).toHaveTextContent("Lowest area this week");
    expect(detail.getByTestId("area-week-4")).not.toHaveTextContent("Lowest area this week");
    expect(screen.getByTestId(DISRUPTION_ROW)).toHaveAttribute("aria-expanded", "true");
  });

  it("season → area → week → game → back → back keeps the selected area", async () => {
    const user = userEvent.setup();
    renderPreview(previewHref());
    await user.click(await screen.findByTestId(DISRUPTION_ROW));
    await user.click(screen.getByTestId("area-week-4"));
    expect(screen.getByTestId("location")).toHaveTextContent(previewHref({ week: 4, area: DISRUPTION }));

    // Both rates appear on the week page and each is labelled.
    const overall = screen.getByTestId("week-overall");
    expect(overall).toHaveTextContent("Overall claim validation");
    expect(overall).toHaveTextContent("47.1%");
    expect(overall).toHaveTextContent("222 of 471 eligible claims · all areas");
    const inArea = screen.getByTestId("week-area");
    expect(inArea).toHaveTextContent("Disruption and Turnovers claim validation");
    expect(inArea).toHaveTextContent("36.0%");
    expect(inArea).toHaveTextContent("32 of 89 eligible claims · this area only");
    expect(inArea).toHaveTextContent("Includes 7 saved-pregame claims.");

    const row = within(screen.getByTestId(`game-row-${PIT_CLE}`));
    expect(row.getByTestId("game-overall-result")).toHaveTextContent("All areas11/25");
    expect(row.getByTestId("game-area-result")).toHaveTextContent("Disruption and Turnovers1/7");

    await user.click(screen.getByTestId(`game-row-${PIT_CLE}`));
    expect(screen.getByTestId("location")).toHaveTextContent(previewHref({ gameId: PIT_CLE, area: DISRUPTION }));
    expect(screen.getByTestId(`area-${DISRUPTION}`)).toHaveTextContent("Selected area");

    await user.click(screen.getByRole("link", { name: /Back to Week 4/ }));
    expect(screen.getByTestId("location")).toHaveTextContent(previewHref({ week: 4, area: DISRUPTION }));
    expect(screen.getByTestId("week-area")).toHaveTextContent("36.0%");

    await user.click(screen.getByRole("link", { name: "Season" }));
    expect(screen.getByTestId("location")).toHaveTextContent(previewHref({ area: DISRUPTION }));
    expect(within(screen.getByTestId("area-detail")).getByTestId("outcome-not_validated")).toHaveTextContent("399");
  });

  it("Week 4 shows 222 of 471 when opened from the week list, with no area in view", async () => {
    const user = userEvent.setup();
    renderPreview(previewHref());
    await user.click(await screen.findByTestId("week-row-4"));
    expect(screen.getByTestId("week-overall")).toHaveTextContent("47.1%");
    expect(screen.getByTestId("week-overall")).toHaveTextContent("222 of 471 eligible claims");
    expect(screen.queryByTestId("week-area")).not.toBeInTheDocument();
    expect(screen.queryByTestId("game-area-result")).not.toBeInTheDocument();
  });

  it("an unknown area in the address shows the plain season page", async () => {
    renderPreview(`${previewHref()}&area=not-an-area`);
    expect(await screen.findByTestId("pick-record")).toBeInTheDocument();
    expect(screen.queryByTestId("area-detail")).not.toBeInTheDocument();
  });

  it("Week 1 explains why nothing is graded and still lists all 16 finals", async () => {
    renderPreview(previewHref({ week: 1 }));
    expect(await screen.findByTestId("week-unavailable")).toHaveTextContent("Pregame inputs unavailable");
    expect(screen.getAllByTestId(/^game-row-/)).toHaveLength(16);
    expect(screen.getByTestId("week-overall")).toHaveTextContent("—");
    expect(screen.getByText("Nothing to grade")).toBeInTheDocument();
  });

  it("Week 4 lists 16 finals with PIT at CLE as saved pregame and no pick", async () => {
    renderPreview(previewHref({ week: 4 }));
    const row = await screen.findByTestId(`game-row-${PIT_CLE}`);
    expect(screen.getAllByTestId(/^game-row-/)).toHaveLength(16);
    expect(row).toHaveTextContent("Saved pregame");
    expect(row).toHaveTextContent("No pick");
    expect(row).toHaveTextContent("11/25");
  });

  it("CAR at TB reads from score, pick and areas with supporting claims collapsed", async () => {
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

    expect(screen.queryByLabelText("Scoring Efficiency claims")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "View supporting claims (32)" }));
    expect(within(screen.getByLabelText("Scoring Efficiency claims")).getAllByRole("listitem")).toHaveLength(12);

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
