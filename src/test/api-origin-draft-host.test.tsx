// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app/"}
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/firebase", () => ({ getAuthToken: async () => "test-token", firebaseAuth: {} }));
vi.mock("firebase/auth", () => ({ signOut: vi.fn(async () => undefined) }));

import { LAST_MEETING_DEV_API_ORIGIN, PRODUCTION_API_ORIGIN } from "@/lib/api-origin";
import { API_BASE, fetchNflSchedule, useGameDetails } from "@/lib/nfl-api";
import { fetchMatchupLensContext } from "@/lib/matchup-lens-live";
import { useMe } from "@/lib/admin-api";

const POSITIVE = "20251207_NO@TB";
const NULL_CONTROL = "20251005_DEN@PHI";

const fetchMock = vi.fn();

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function requestedUrls(): URL[] {
  return fetchMock.mock.calls.map(([input]) => new URL(String(input)));
}

function expectOnlyDevelopmentOrigin() {
  const urls = requestedUrls();
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) {
    expect(url.origin).toBe(LAST_MEETING_DEV_API_ORIGIN);
    expect(url.origin).not.toBe(PRODUCTION_API_ORIGIN);
  }
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("draft preview host routing", () => {
  it("resolves the development API for this host", () => {
    expect(window.location.hostname).toBe(
      "id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app",
    );
    expect(API_BASE).toBe(LAST_MEETING_DEV_API_ORIGIN);
  });

  it("sends sign-in, schedule, game details and Matchup Lab requests only to the development API", async () => {
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));

    const me = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(me.result.current.isError).toBe(true), { timeout: 5000 });

    await expect(fetchNflSchedule("2025-12-07")).rejects.toBeTruthy();

    for (const gameId of [POSITIVE, NULL_CONTROL]) {
      const details = renderHook(() => useGameDetails(gameId), { wrapper });
      await waitFor(() => expect(details.result.current.isError).toBe(true), { timeout: 5000 });
      await expect(fetchMatchupLensContext(gameId)).rejects.toBeTruthy();
    }

    expectOnlyDevelopmentOrigin();
    const paths = requestedUrls().map((url) => url.pathname);
    expect(paths).toContain("/me");
    expect(paths).toContain("/games");
    expect(paths).toContain(`/game/${encodeURIComponent(POSITIVE)}`);
    expect(paths).toContain(`/game/${encodeURIComponent(NULL_CONTROL)}`);
    expect(paths).toContain(`/game/${encodeURIComponent(POSITIVE)}/lens-context`);
    expect(paths).toContain(`/game/${encodeURIComponent(NULL_CONTROL)}/lens-context`);
    // The automatic retries repeated the same origin instead of switching.
    expect(paths.filter((path) => path === "/me").length).toBeGreaterThan(1);
    for (const [, init] of fetchMock.mock.calls) {
      expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer test-token" });
    }
  }, 20000);

  it("never contacts production when the development API is unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const me = renderHook(() => useMe(), { wrapper });
    await waitFor(() => expect(me.result.current.isError).toBe(true), { timeout: 5000 });
    await me.result.current.refetch();

    const details = renderHook(() => useGameDetails(POSITIVE), { wrapper });
    await waitFor(() => expect(details.result.current.isError).toBe(true), { timeout: 5000 });
    await details.result.current.refetch();

    await expect(fetchNflSchedule("2025-12-07")).rejects.toBeTruthy();
    await expect(fetchMatchupLensContext(POSITIVE)).rejects.toBeTruthy();

    expectOnlyDevelopmentOrigin();
  }, 20000);
});
