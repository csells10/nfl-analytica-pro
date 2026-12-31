// @vitest-environment jsdom
// Saved-data behaviour with the fixed production version. Every request is mocked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";

const mocks = vi.hoisted(() => ({ seenByApp: [] as string[] }));

vi.mock("@/lib/firebase", () => ({ getAuthToken: async () => "test-token", firebaseAuth: {} }));
vi.mock("firebase/auth", () => ({ signOut: vi.fn(async () => undefined) }));
vi.mock("@/contexts/AuthContext", () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => ({
    user: { id: "u1", email: "qa@gamelens.io", name: "QA" },
    isReady: true,
    signOut: vi.fn(async () => undefined),
  }),
}));
vi.mock("@/pages/Login", () => ({ default: () => <div>Sign-in screen</div> }));
vi.mock("@/pages/Slate", () => ({ default: () => <div>Matchups</div> }));
vi.mock("@/pages/Settings", () => ({ default: () => <div>Settings</div> }));
vi.mock("@/pages/MatchupLens", () => ({ default: () => <div>Lab</div> }));
vi.mock("@/pages/AdminClaimHealth", () => ({ default: () => <div>Admin</div> }));
vi.mock("@/pages/Matchup", async () => {
  const { useGameDetails } = await import("@/lib/nfl-api");
  return {
    default: function MatchupProbe() {
      const { data } = useGameDetails("20261206_DAL@SEA");
      const name = data?.header.away_team.name ?? "none";
      mocks.seenByApp.push(name);
      return <div data-testid="app-away">{name}</div>;
    },
  };
});

import { PRODUCTION_API_ORIGIN, PRODUCTION_CACHE_VERSION } from "@/lib/api-origin";
import { fetchNflSchedule, useGameDetails, type GameDetails } from "@/lib/nfl-api";
import { MATCHUP_LENS_SCHEMA_VERSION } from "@/lib/matchup-lens-api-types";
import { useMatchupLensContext } from "@/lib/matchup-lens-live";
import { useSeasonOverview } from "@/lib/claim-health-season-api";
import App from "@/App";

const CACHE_KEY = "gamelens.query-cache";
const RETIRED_DEV_VERSION = "dev-last-meeting-cp3";
const GUIDE_KEY = "gamelens.guide.matchups.v1";
const SESSION_KEY = "firebase:authUser:test";
const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_MS = 5 * 60 * 1000;
const GAME_ID = "20261206_DAL@SEA";
const SCHEDULE_DATE = "2026-12-06";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => void store.delete(key),
    setItem: (key: string, value: string) => void store.set(key, String(value)),
  };
}

function makeGame(label: string): GameDetails {
  return {
    header: {
      game_id: GAME_ID,
      game_date: SCHEDULE_DATE,
      game_time: "4:25 PM ET",
      game_status: "Scheduled",
      season: "2026",
      season_type: "REG",
      game_week: "14",
      away_team: { id: "dal", name: `Cowboys ${label}`, abbreviation: "DAL", logo: "" },
      home_team: { id: "sea", name: `Seahawks ${label}`, abbreviation: "SEA", logo: "" },
      espn_link: "",
    },
    final_score: null,
    game_profile: null,
    matchup_lean: null,
    team_comparison: null,
    model_outcome: null,
  };
}

function savedQuery(queryKey: unknown[], data: unknown, dataUpdatedAt: number) {
  return {
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: {
      data,
      dataUpdateCount: 1,
      dataUpdatedAt,
      error: null,
      errorUpdateCount: 0,
      errorUpdatedAt: 0,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      fetchMeta: null,
      isInvalidated: false,
      status: "success",
      fetchStatus: "idle",
    },
  };
}

function makeEnvelope(buster: string, label: string, timestamp: number, dataUpdatedAt = timestamp): string {
  const schedule = [
    {
      id: GAME_ID,
      date: SCHEDULE_DATE,
      time: "4:25 PM ET",
      awayTeam: `DAL ${label}`,
      homeTeam: "SEA",
      awayFullName: `DAL ${label}`,
      homeFullName: "SEA",
      status: "Scheduled",
    },
  ];
  return JSON.stringify({
    buster,
    timestamp,
    clientState: {
      mutations: [],
      queries: [
        savedQuery(["nfl-game", GAME_ID], makeGame(label), dataUpdatedAt),
        savedQuery(["nfl-schedule", SCHEDULE_DATE], schedule, dataUpdatedAt),
      ],
    },
  });
}

// Same defaults and filter as src/App.tsx.
function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: STALE_MS, gcTime: DAY_MS, refetchOnWindowFocus: false },
    },
  });
}

type PersistOptions = ComponentProps<typeof PersistQueryClientProvider>["persistOptions"];

function persistOptionsFor(storage: Storage): PersistOptions {
  return {
    persister: createSyncStoragePersister({ storage, key: CACHE_KEY }),
    maxAge: DAY_MS,
    buster: PRODUCTION_CACHE_VERSION,
    dehydrateOptions: {
      shouldDehydrateQuery: (query) =>
        query.state.status === "success" && query.meta?.persist !== false,
    },
  };
}

/** Runs the provider's own restore step with nothing reading data, and waits for it to finish. */
async function restoreOnly(storage: Storage): Promise<QueryClient> {
  const client = makeQueryClient();
  const finished = vi.fn();
  render(
    <PersistQueryClientProvider
      client={client}
      persistOptions={persistOptionsFor(storage)}
      onSuccess={finished}
      onError={finished}
    >
      <div />
    </PersistQueryClientProvider>,
  );
  await waitFor(() => expect(finished).toHaveBeenCalledTimes(1));
  return client;
}

interface Seen {
  name: string;
  isLoading: boolean;
}

function renderGame(storage: Storage, client = makeQueryClient()) {
  const seen: Seen[] = [];
  function GameProbe() {
    const { data, isLoading } = useGameDetails(GAME_ID);
    const name = data?.header.away_team.name ?? "none";
    seen.push({ name, isLoading });
    return <div data-testid="away">{name}</div>;
  }
  render(
    <PersistQueryClientProvider client={client} persistOptions={persistOptionsFor(storage)}>
      <GameProbe />
    </PersistQueryClientProvider>,
  );
  return { seen, client };
}

function gameResponse(label: string) {
  return new Response(JSON.stringify(makeGame(label)), { status: 200 });
}

function savedKeys(raw: string | null): unknown[] {
  if (!raw) return [];
  const parsed = JSON.parse(raw) as { clientState: { queries: Array<{ queryKey: unknown[] }> } };
  return parsed.clientState.queries.map((query) => query.queryKey[0]);
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  mocks.seenByApp.length = 0;
  window.localStorage.clear();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("the app on startup", () => {
  it("discards a saved copy from the retired development version before showing anything, then loads production", async () => {
    window.localStorage.setItem(CACHE_KEY, makeEnvelope(RETIRED_DEV_VERSION, "DEV", Date.now()));
    window.localStorage.setItem(GUIDE_KEY, "seen");
    window.localStorage.setItem(SESSION_KEY, "session");
    window.history.pushState({}, "", `/matchup/${encodeURIComponent(GAME_ID)}?date=${SCHEDULE_DATE}`);

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/me") return new Response(JSON.stringify({ active: true }), { status: 200 });
      return gameResponse("PROD");
    });

    render(<App />);

    await waitFor(() => expect(screen.getByTestId("app-away")).toHaveTextContent("Cowboys PROD"), {
      timeout: 5000,
    });
    expect(mocks.seenByApp.some((name) => name.includes("DEV"))).toBe(false);
    expect(window.localStorage.getItem(CACHE_KEY) ?? "").not.toContain("DEV");

    const urls = fetchMock.mock.calls.map(([input]) => new URL(String(input)));
    expect(urls.every((url) => url.origin === PRODUCTION_API_ORIGIN)).toBe(true);
    expect(urls.map((url) => url.pathname)).toContain(`/game/${encodeURIComponent(GAME_ID)}`);

    // The next save carries the production version and only production data.
    await waitFor(
      () => {
        const raw = window.localStorage.getItem(CACHE_KEY);
        expect(raw).toContain("Cowboys PROD");
        expect(JSON.parse(raw as string).buster).toBe("v2-calibration");
      },
      { timeout: 4000 },
    );
    expect(window.localStorage.getItem(CACHE_KEY)).not.toContain("DEV");
    expect(window.localStorage.getItem(GUIDE_KEY)).toBe("seen");
    expect(window.localStorage.getItem(SESSION_KEY)).toBe("session");
  }, 15000);
});

describe("restoring saved data", () => {
  it("removes a retired development copy without loading any of it", async () => {
    const storage = createMemoryStorage();
    storage.setItem(CACHE_KEY, makeEnvelope(RETIRED_DEV_VERSION, "DEV", Date.now()));
    storage.setItem(GUIDE_KEY, "seen");

    const client = await restoreOnly(storage);

    expect(storage.getItem(CACHE_KEY)).toBeNull();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(storage.getItem(GUIDE_KEY)).toBe("seen");
  });

  it("shows a fresh production copy at once with no request and no loading state", async () => {
    const storage = createMemoryStorage();
    storage.setItem(CACHE_KEY, makeEnvelope(PRODUCTION_CACHE_VERSION, "SAVED", Date.now()));

    const { seen, client } = renderGame(storage);

    await waitFor(() => expect(screen.getByTestId("away")).toHaveTextContent("Cowboys SAVED"));
    expect(seen.some((entry) => entry.isLoading)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(client.getQueryData(["nfl-schedule", SCHEDULE_DATE])).toHaveLength(1);
  });

  it("keeps a stale production copy on screen while it refreshes in the background", async () => {
    const storage = createMemoryStorage();
    const now = Date.now();
    storage.setItem(CACHE_KEY, makeEnvelope(PRODUCTION_CACHE_VERSION, "SAVED", now, now - STALE_MS - 60_000));

    let respond: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise<Response>((resolve) => (respond = resolve)));

    const { seen } = renderGame(storage);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("away")).toHaveTextContent("Cowboys SAVED");

    respond(gameResponse("REFRESHED"));
    await waitFor(() => expect(screen.getByTestId("away")).toHaveTextContent("Cowboys REFRESHED"));
    expect(seen.some((entry) => entry.isLoading)).toBe(false);
    const afterSaved = seen.slice(seen.findIndex((entry) => entry.name === "Cowboys SAVED"));
    expect(afterSaved.some((entry) => entry.name === "none")).toBe(false);
  });

  it("removes an expired production copy", async () => {
    const storage = createMemoryStorage();
    storage.setItem(CACHE_KEY, makeEnvelope(PRODUCTION_CACHE_VERSION, "OLD", Date.now() - DAY_MS - 1000));

    const client = await restoreOnly(storage);

    expect(storage.getItem(CACHE_KEY)).toBeNull();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });

  it.each([
    ["unreadable text", "{not-json"],
    ["a copy with no timestamp", JSON.stringify({ buster: "v2-calibration", clientState: { mutations: [], queries: [] } })],
  ])("removes %s and falls back to a production request", async (_label, raw) => {
    const storage = createMemoryStorage();
    storage.setItem(CACHE_KEY, raw);
    storage.setItem(GUIDE_KEY, "seen");
    fetchMock.mockImplementation(async () => gameResponse("PROD"));

    renderGame(storage);

    await waitFor(() => expect(screen.getByTestId("away")).toHaveTextContent("Cowboys PROD"));
    expect(storage.getItem(CACHE_KEY) ?? "").not.toContain(raw);
    expect(storage.getItem(GUIDE_KEY)).toBe("seen");
  });
});

describe("saving data", () => {
  it("saves successful schedule and game data, and leaves out errors, Matchup Lab evidence and the season report", async () => {
    const storage = createMemoryStorage();
    storage.setItem(GUIDE_KEY, "seen");

    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/games") {
        const games = [{ gameID: GAME_ID, away: "DAL", home: "SEA", gameTime: "4:25 PM ET", gameStatus: "Scheduled" }];
        return new Response(JSON.stringify({ date: SCHEDULE_DATE, games }), { status: 200 });
      }
      if (url.pathname.endsWith("/lens-context")) {
        const body = { schema_version: MATCHUP_LENS_SCHEMA_VERSION, available: false, reason: "Not ready" };
        return new Response(JSON.stringify(body), { status: 200 });
      }
      if (url.pathname === "/admin/gamelens/claim-health/season") {
        const summary = { claims: {}, picks: {}, areas: [], by_evidence: {}, claims_by_pick: {} };
        return new Response(JSON.stringify({ view: "season", season: 2026, summary, weeks: [] }), { status: 200 });
      }
      if (url.pathname === "/failing") return new Response("{}", { status: 500 });
      return gameResponse("PROD");
    });

    function Probe() {
      useGameDetails(GAME_ID);
      useQuery({ queryKey: ["nfl-schedule", SCHEDULE_DATE], queryFn: () => fetchNflSchedule(SCHEDULE_DATE) });
      useMatchupLensContext(GAME_ID);
      useSeasonOverview();
      useQuery({
        queryKey: ["failing"],
        queryFn: async () => {
          throw new Error("failed");
        },
        retry: false,
      });
      return null;
    }

    const client = makeQueryClient();
    render(
      <PersistQueryClientProvider client={client} persistOptions={persistOptionsFor(storage)}>
        <Probe />
      </PersistQueryClientProvider>,
    );

    // Every query settled in memory, including the ones that must not be saved.
    await waitFor(() => {
      expect(client.getQueryState(["matchup-lens-context", GAME_ID])?.status).toBe("success");
      expect(client.getQueryState(["admin-claim-health-season", 2026, "season"])?.status).toBe("success");
      expect(client.getQueryState(["failing"])?.status).toBe("error");
    });

    await waitFor(
      () => expect(savedKeys(storage.getItem(CACHE_KEY)).sort()).toEqual(["nfl-game", "nfl-schedule"]),
      { timeout: 4000 },
    );
    expect(JSON.parse(storage.getItem(CACHE_KEY) as string).buster).toBe("v2-calibration");
    expect(storage.getItem(GUIDE_KEY)).toBe("seen");
  }, 15000);
});
