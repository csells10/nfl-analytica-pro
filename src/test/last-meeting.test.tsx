import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { GameDetails } from "@/lib/nfl-api";

const mocks = vi.hoisted(() => ({
  currentDetails: undefined as GameDetails | undefined,
  detailsById: {} as Record<string, GameDetails>,
}));

const fetchMock = vi.hoisted(() => vi.fn());

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { email: "qa@gamelens.io", name: "QA" }, signOut: vi.fn() }),
}));
vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({ theme: "dark", toggle: vi.fn() }),
}));
vi.mock("@/lib/admin-api", () => ({ useMe: () => ({ data: { is_admin: false } }) }));
vi.mock("@/lib/firebase", () => ({ getAuthToken: async () => "test-token", firebaseAuth: {} }));
vi.mock("firebase/auth", () => ({ signOut: vi.fn(async () => undefined) }));
vi.mock("@/lib/nfl-api", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/nfl-api")>();
  return {
    ...original,
    useGameDetails: (gameId: string | undefined) => {
      const data = (gameId && mocks.detailsById[gameId]) || mocks.currentDetails;
      return {
        data,
        isLoading: !data,
        isFetching: !data,
        isError: false,
        error: null,
      };
    },
  };
});

import Matchup from "@/pages/Matchup";

const previousMeeting: NonNullable<GameDetails["previous_meeting"]> = {
  game_id: "20251026_TB@NO",
  game_date: "2025-10-26",
  away_team: "TB",
  home_team: "NO",
  away_score: 23,
  home_score: 3,
};

const baseDetails: GameDetails = {
  header: {
    game_id: "20251207_NO@TB",
    game_date: "2025-12-07",
    game_time: "1:00 PM ET",
    game_status: "Scheduled",
    season: "2025",
    season_type: "Regular Season",
    game_week: "Week 14",
    away_team: { id: "18", name: "New Orleans Saints", abbreviation: "NO", logo: "" },
    home_team: { id: "27", name: "Tampa Bay Buccaneers", abbreviation: "TB", logo: "" },
    espn_link: "",
  },
  final_score: null,
  previous_meeting: previousMeeting,
  game_profile: [{ category: "Scoring", level: "Moderate", tilt: "" }],
  matchup_lean: null,
  team_comparison: null,
  core_area_comparison: null,
  model_outcome: null,
  model_trust: null,
  matchup_breakdown: null,
};

function makeDetails(overrides: Partial<GameDetails> = {}): GameDetails {
  return { ...baseDetails, ...overrides };
}

function renderMatchup(entry = "/matchup/20251207_NO%40TB?date=2025-12-07") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/matchup/:id" element={<Matchup />} />
      </Routes>
    </MemoryRouter>,
  );
}

function expectFollowing(before: Element, after: Element) {
  expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
}

beforeEach(() => {
  mocks.currentDetails = baseDetails;
  mocks.detailsById = {};
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("scrollTo", vi.fn());
  localStorage.clear();
  localStorage.setItem("hasSeenMatchupSectionSpotlightTour", "true");
});

afterEach(() => {
  expect(fetchMock).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe("Game Details last meeting", () => {
  it.each(["omitted", "null"])("renders no strip or spacing wrapper when previous_meeting is %s", (kind) => {
    const details = makeDetails({ previous_meeting: null });
    if (kind === "omitted") delete details.previous_meeting;
    mocks.currentDetails = details;
    renderMatchup();

    expect(screen.queryByTestId("last-meeting")).toBeNull();
    expect(screen.queryByRole("button", { name: /Last Meeting/ })).toBeNull();
    expect(screen.queryByText("TB 23–3 NO")).toBeNull();
  });

  it("shows the positive fixture collapsed in the upcoming header position", () => {
    renderMatchup();

    const trigger = screen.getByRole("button", { name: /Last Meeting/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("TB 23–3 NO")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^View game:/ })).toBeNull();
    expectFollowing(screen.getByRole("link", { name: "Open in Matchup Lab" }), trigger);
    expectFollowing(trigger, screen.getByText("Understand the matchup"));
  });

  it("expands to only the historical date and accessible internal link, then collapses", async () => {
    const user = userEvent.setup();
    renderMatchup();
    const trigger = screen.getByRole("button", { name: /Last Meeting/ });

    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Oct 26, 2025")).toBeInTheDocument();
    const link = screen.getByRole("link", {
      name: "View game: Tampa Bay Buccaneers at New Orleans Saints, Oct 26, 2025",
    });
    expect(link).toHaveAttribute("href", "/matchup/20251026_TB@NO?date=2025-10-26");
    expect(screen.getByText("Oct 26, 2025")).toHaveAttribute("datetime", "2025-10-26");
    const details = document.getElementById(trigger.getAttribute("aria-controls")!);
    expect(details).not.toBeNull();
    expect(details).toHaveTextContent("Oct 26, 2025View game");
    expect(within(details!).queryByText("TB 23–3 NO")).toBeNull();
    expect(within(details!).queryByRole("img")).toBeNull();
    expect(screen.getAllByText("TB 23–3 NO")).toHaveLength(1);

    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /^View game:/ })).toBeNull();
  });

  it("preserves historical away/home orientation without a duplicated scoreboard", async () => {
    const user = userEvent.setup();
    renderMatchup();
    await user.click(screen.getByRole("button", { name: /Last Meeting/ }));

    const strip = screen.getByTestId("last-meeting");
    expect(within(strip).getByText("TB 23–3 NO")).toBeInTheDocument();
    expect(within(strip).getByRole("link", {
      name: "View game: Tampa Bay Buccaneers at New Orleans Saints, Oct 26, 2025",
    })).toBeInTheDocument();
    expect(within(strip).queryByText("Away")).toBeNull();
    expect(within(strip).queryByText("Home")).toBeNull();
    expect(within(strip).queryByRole("img")).toBeNull();
    expect(screen.queryByTestId("last-meeting-away")).toBeNull();
    expect(screen.queryByTestId("last-meeting-home")).toBeNull();
  });

  it("supports keyboard disclosure with a separate focusable navigation link", async () => {
    const user = userEvent.setup();
    renderMatchup();
    const trigger = screen.getByRole("button", { name: /Last Meeting/ });
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const link = screen.getByRole("link", { name: /^View game:/ });
    expect(trigger).not.toContainElement(link);
    await user.tab();
    expect(link).toHaveFocus();
    await user.tab({ shift: true });
    expect(trigger).toHaveFocus();
    await user.keyboard(" ");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /^View game:/ })).toBeNull();
  });

  it("accepts a zero-zero tie without suppressing the score", () => {
    mocks.currentDetails = makeDetails({
      previous_meeting: { ...previousMeeting, away_score: 0, home_score: 0 },
    });
    renderMatchup();

    expect(screen.getByRole("button", { name: /Last Meeting/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByText("TB 0–0 NO")).toBeInTheDocument();
  });

  it("places the completed-game strip immediately after Final Score and before analysis", () => {
    mocks.currentDetails = makeDetails({
      header: { ...baseDetails.header, game_status: "Final" },
      final_score: {
        away: { q1: 0, q2: 7, q3: 3, q4: 7, total: 17 },
        home: { q1: 3, q2: 0, q3: 7, q4: 10, total: 20 },
      },
    });
    renderMatchup();

    const trigger = screen.getByRole("button", { name: /Last Meeting/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expectFollowing(screen.getByText("Final Score"), trigger);
    expectFollowing(trigger, screen.getByText("Team Comparison"));
    expectFollowing(screen.getByText("Understand the matchup"), trigger);
  });

  it("resets the disclosure when the internal View game link changes the game id", async () => {
    const historicalDetails = makeDetails({
      header: {
        ...baseDetails.header,
        game_id: "20251026_TB@NO",
        game_date: "2025-10-26",
        game_status: "Final",
        away_team: { id: "27", name: "Tampa Bay Buccaneers", abbreviation: "TB", logo: "" },
        home_team: { id: "18", name: "New Orleans Saints", abbreviation: "NO", logo: "" },
      },
      previous_meeting: {
        game_id: "20251019_NO@TB",
        game_date: "2025-10-19",
        away_team: "NO",
        home_team: "TB",
        away_score: 17,
        home_score: 10,
      },
    });
    mocks.currentDetails = undefined;
    mocks.detailsById = {
      "20251207_NO@TB": baseDetails,
      "20251026_TB@NO": historicalDetails,
    };
    const user = userEvent.setup();
    renderMatchup();

    await user.click(screen.getByRole("button", { name: /Last Meeting/ }));
    await user.click(screen.getByRole("link", { name: /^View game:/ }));

    expect(await screen.findByText("NO 17–10 TB")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Last Meeting/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByRole("link", { name: /^View game:/ })).toBeNull();
  });

  it.each([
    ["an incomplete record", { ...previousMeeting, home_score: undefined }],
    ["an invalid date", { ...previousMeeting, game_date: "2025-02-30" }],
    ["a malformed game id", { ...previousMeeting, game_id: "not-a-game" }],
    ["a fractional score", { ...previousMeeting, away_score: 23.5 }],
    ["a negative score", { ...previousMeeting, home_score: -1 }],
    ["an empty team", { ...previousMeeting, away_team: "" }],
  ])("renders nothing for %s", (_label, record) => {
    mocks.currentDetails = makeDetails({
      previous_meeting: record as GameDetails["previous_meeting"],
    });
    renderMatchup();

    expect(screen.queryByTestId("last-meeting")).toBeNull();
    expect(screen.queryByRole("button", { name: /Last Meeting/ })).toBeNull();
  });

  it("keeps the compact score together while allowing the disclosure content to wrap", () => {
    renderMatchup();

    const trigger = screen.getByRole("button", { name: /Last Meeting/ });
    expect(trigger.firstElementChild).toHaveClass("flex-wrap");
    expect(screen.getByText("TB 23–3 NO")).toHaveClass("whitespace-nowrap");
  });
});
