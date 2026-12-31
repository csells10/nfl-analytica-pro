// @vitest-environment jsdom
// The former draft preview host stays here only as a regression fixture: it must behave like any other host.
// @vitest-environment-options {"url":"https://id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app/"}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  firebaseSignOut: vi.fn(async () => undefined),
  contextSignOut: vi.fn(async () => undefined),
  auth: {
    user: { id: "u1", email: "qa@gamelens.io", name: "QA" } as { id: string; email: string; name: string } | null,
    isReady: true,
  },
}));

vi.mock("@/lib/firebase", () => ({ getAuthToken: async () => "test-token", firebaseAuth: {} }));
vi.mock("firebase/auth", () => ({ signOut: mocks.firebaseSignOut }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ ...mocks.auth, signOut: mocks.contextSignOut }),
}));

import { PRODUCTION_API_ORIGIN } from "@/lib/api-origin";
import { API_BASE, ApiError, fetchNflSchedule, useGameDetails } from "@/lib/nfl-api";
import { fetchMatchupLensContext } from "@/lib/matchup-lens-live";
import { useMe } from "@/lib/admin-api";
import ProtectedRoute from "@/components/ProtectedRoute";

// Negative fixtures: values that must never be requested again.
const RETIRED_DEV_ORIGIN =
  "https://last-meeting-cp2-candidate---nfl-games-app-dev-ids7lwjjta-uc.a.run.app";
const FORMER_DRAFT_HOST = "id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app";

const GAME_A = "20251207_NO@TB";
const GAME_B = "20251005_DEN@PHI";

const fetchMock = vi.fn();

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function requestedUrls(): URL[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input)));
}

function expectOnlyProductionOrigin() {
  const urls = requestedUrls();
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    expect(url.origin).toBe(PRODUCTION_API_ORIGIN);
    expect(url.origin).not.toBe(RETIRED_DEV_ORIGIN);
  }
}

function expectBearerOnEveryRequest() {
  for (const [, init] of fetchMock.mock.calls) {
    expect((init as RequestInit).headers).toEqual({ Authorization: "Bearer test-token" });
  }
}

function renderProtected() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/matchup/20251207_NO%40TB?date=2025-12-07"]}>
        <Routes>
          <Route path="/login" element={<div>Sign-in screen</div>} />
          <Route
            path="/matchup/:id"
            element={
              <ProtectedRoute>
                <div>Protected content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  mocks.firebaseSignOut.mockClear();
  mocks.contextSignOut.mockClear();
  mocks.auth.user = { id: "u1", email: "qa@gamelens.io", name: "QA" };
  mocks.auth.isReady = true;
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("production-only requests", () => {
  it("uses production on the former draft preview host", () => {
    expect(window.location.hostname).toBe(FORMER_DRAFT_HOST);
    expect(API_BASE).toBe(PRODUCTION_API_ORIGIN);
  });

  it("sends sign-in, schedule, game details and Matchup Lab requests only to production, retries included", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));

    const me = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(me.result.current.isError).toBe(true), { timeout: 5000 });

    await expect(fetchNflSchedule("2025-12-07")).rejects.toBeTruthy();

    for (const gameId of [GAME_A, GAME_B]) {
      const details = renderHook(() => useGameDetails(gameId), { wrapper });
      await waitFor(() => expect(details.result.current.isError).toBe(true), { timeout: 5000 });
      await expect(fetchMatchupLensContext(gameId)).rejects.toBeTruthy();
    }

    expectOnlyProductionOrigin();
    const urls = requestedUrls();
    const paths = urls.map((url) => url.pathname);
    expect(paths).toContain("/me");
    expect(urls.some((url) => url.pathname === "/games" && url.search === "?date=2025-12-07")).toBe(true);
    for (const gameId of [GAME_A, GAME_B]) {
      expect(paths).toContain(`/game/${encodeURIComponent(gameId)}`);
      expect(paths).toContain(`/game/${encodeURIComponent(gameId)}/lens-context`);
    }
    expect(paths.some((path) => path.includes("@"))).toBe(false);
    // The automatic retries repeated the same origin instead of switching.
    expect(paths.filter((path) => path === "/me").length).toBe(2);
    expect(paths.filter((path) => path === `/game/${encodeURIComponent(GAME_A)}`).length).toBe(2);
    expectBearerOnEveryRequest();
  }, 20000);

  it("stays on production when the network fails, including manual retries", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const me = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(me.result.current.isError).toBe(true), { timeout: 5000 });
    await me.result.current.refetch();

    const details = renderHook(() => useGameDetails(GAME_A), { wrapper });
    await waitFor(() => expect(details.result.current.isError).toBe(true), { timeout: 5000 });
    await details.result.current.refetch();

    await expect(fetchNflSchedule("2025-12-07")).rejects.toMatchObject({ kind: "network" });
    await expect(fetchMatchupLensContext(GAME_A)).rejects.toMatchObject({ kind: "network" });

    expectOnlyProductionOrigin();
    expectBearerOnEveryRequest();
  }, 20000);

  it("signs out on a 401 and not on a 403 from a data request", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 403 }));
    const forbidden = await fetchNflSchedule("2025-12-07").catch((err: unknown) => err);
    expect(forbidden).toBeInstanceOf(ApiError);
    expect(forbidden).toMatchObject({ kind: "forbidden", status: 403 });
    expect(mocks.firebaseSignOut).not.toHaveBeenCalled();

    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    await expect(fetchNflSchedule("2025-12-07")).rejects.toMatchObject({ kind: "unauthenticated", status: 401 });
    expect(mocks.firebaseSignOut).toHaveBeenCalledTimes(1);
    expectOnlyProductionOrigin();
  });
});

describe("protected route", () => {
  it("shows nothing and requests nothing while the session is being restored", () => {
    mocks.auth.isReady = false;
    mocks.auth.user = null;
    renderProtected();

    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(screen.queryByText("Sign-in screen")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to sign-in without any request", () => {
    mocks.auth.user = null;
    renderProtected();

    expect(screen.getByText("Sign-in screen")).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("checks access with production before showing the page", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ active: true }), { status: 200 }));
    renderProtected();

    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(await screen.findByText("Protected content")).toBeInTheDocument();
    expect(requestedUrls().map((url) => url.href)).toEqual([`${PRODUCTION_API_ORIGIN}/me`]);
    expectBearerOnEveryRequest();
  });

  it("shows access denied on a 403 from the access check, without retrying or signing out", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 403 }));
    renderProtected();

    expect(await screen.findByText("Access denied")).toBeInTheDocument();
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.contextSignOut).not.toHaveBeenCalled();
    expectOnlyProductionOrigin();
  });

  it("signs out on a 401 from the access check, without retrying", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 401 }));
    renderProtected();

    await waitFor(() => expect(mocks.contextSignOut).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expectOnlyProductionOrigin();
  });
});
