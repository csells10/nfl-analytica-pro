import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  isAdmin: false,
  signOut: vi.fn(async () => undefined),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { name: "Christian", email: "christian@gamelens.io" },
    signOut: mocks.signOut,
  }),
}));
vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({ theme: "dark", toggle: vi.fn() }),
}));
vi.mock("@/lib/admin-api", () => ({
  useMe: () => ({ data: { is_admin: mocks.isAdmin } }),
  useClaimHealth: () => ({ data: undefined, isLoading: false, isFetching: false, error: null }),
  isClaimHealthGrain: (v: string | null) => v === "week" || v === "season_phase",
}));
vi.mock("@/lib/firebase", () => ({
  getAuthToken: vi.fn(async () => "test-token"),
}));
vi.mock("@/components/admin/HistoricalPreview", () => ({
  default: () => <div data-testid="report-2026">2026 report body</div>,
}));

import AppShell from "@/components/AppShell";
import AdminClaimHealth from "@/pages/AdminClaimHealth";

function renderShell(entry = "/") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AppShell>
        <p>Page</p>
      </AppShell>
    </MemoryRouter>,
  );
}

function CurrentLocation() {
  const location = useLocation();
  return <output data-testid="current-location">{`${location.pathname}${location.search}`}</output>;
}

describe("AppShell navigation and account menu", () => {
  beforeEach(() => {
    mocks.isAdmin = false;
    mocks.signOut.mockClear();
    localStorage.clear();
  });

  it("keeps Matchups as the only primary destination on desktop and mobile", () => {
    renderShell();
    expect(screen.getAllByRole("link", { name: "Matchups" })).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Matchup Lens" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
    expect(screen.getByRole("button", { name: "Open guide" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Switch to light theme" })).toBeTruthy();
  });

  it("shows the centered Lab heading only on the exact Matchup Lens route", () => {
    const view = renderShell("/matchup-lens?view=overview");
    const lab = screen.getByTestId("lab-context");
    expect(lab.tagName).toBe("H1");
    expect(screen.getByRole("heading", { level: 1, name: "Lab" })).toBe(lab);
    expect(lab.closest("header")).toBeTruthy();
    expect(lab.parentElement?.className).toContain("grid-cols-[1fr_auto_1fr]");
    expect(screen.getAllByText("Lab")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Return to Matchup Lab overview" })).toBeTruthy();

    view.unmount();
    for (const route of ["/", "/matchup/123", "/settings", "/admin/claim-health", "/login", "/other"]) {
      const standard = renderShell(route);
      expect(screen.queryByText("Lab")).toBeNull();
      expect(standard.container.querySelector("header > div")?.className).toContain("flex justify-between");
      standard.unmount();
    }
  });

  it.each(["constellation", "gaps", "lenses", "lens"])(
    "returns the %s view to the same matchup Overview without child state",
    async (viewName) => {
      const user = userEvent.setup();
      const rendered = render(
        <MemoryRouter initialEntries={[`/matchup-lens?a=DET&b=BUF&view=${viewName}&game=20260917_DET%40BUF&lens=drive-control&from=constellation&layout=side&trace=tag%3Aearly_down&mode=collision&collision=run`]}>
          <AppShell><CurrentLocation /></AppShell>
        </MemoryRouter>,
      );
      expect(screen.getByRole("link", { name: "GameLens GameLens" })).toHaveAttribute("href", "/");
      expect(screen.getAllByRole("link", { name: "Matchups" })[0]).toHaveAttribute("href", "/");
      await user.click(screen.getByRole("link", { name: "Return to Matchup Lab overview" }));
      expect(screen.getByTestId("current-location").textContent).toBe(
        "/matchup-lens?a=DET&b=BUF&view=overview&game=20260917_DET%40BUF",
      );
      rendered.unmount();
    },
  );

  it("returns to the original Matchups date from a game page header link", () => {
    const view = renderShell("/matchup/20260924_BUF%40DET?date=2026-09-24");
    const links = screen.getAllByRole("link", { name: "Matchups" });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute("href", "/?date=2026-09-24");
    view.unmount();

    const invalid = renderShell("/matchup/20260924_BUF%40DET?date=2026-13-40");
    for (const link of screen.getAllByRole("link", { name: "Matchups" })) {
      expect(link).toHaveAttribute("href", "/");
    }
    invalid.unmount();

    const missing = renderShell("/matchup/20260924_BUF%40DET");
    for (const link of screen.getAllByRole("link", { name: "Matchups" })) {
      expect(link).toHaveAttribute("href", "/");
    }
    missing.unmount();
  });

  it("opens the non-admin account menu from the keyboard and signs out", async () => {
    const user = userEvent.setup();
    renderShell();
    const trigger = screen.getByRole("button", { name: "Open account menu for Christian" });
    trigger.focus();
    await user.keyboard("{Enter}");

    expect(await screen.findByRole("menuitem", { name: "Settings" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Admin" })).toBeNull();
    const signOut = screen.getByRole("menuitem", { name: "Sign out" });
    signOut.focus();
    await user.keyboard("{Enter}");
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it("shows Admin in the account menu only for an authorized user", async () => {
    mocks.isAdmin = true;
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Open account menu for Christian" }));
    expect(await screen.findByRole("menuitem", { name: "Admin" })).toHaveAttribute(
      "href",
      "/admin/claim-health?report=2026",
    );
  });

  it("opens the 2026 report from the Admin menu and switches between 2023–2025 and 2026 tabs", async () => {
    mocks.isAdmin = true;
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<AppShell><p>Home</p></AppShell>} />
          <Route path="/admin/claim-health" element={<><AdminClaimHealth /><CurrentLocation /></>} />
        </Routes>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("button", { name: "Open account menu for Christian" }));
    await user.click(await screen.findByRole("menuitem", { name: "Admin" }));

    expect(await screen.findByTestId("report-2026")).toBeInTheDocument();
    expect(screen.getByTestId("current-location")).toHaveTextContent("/admin/claim-health?report=2026");
    const tab2026 = screen.getByRole("link", { name: "2026" });
    const tabPilot = screen.getByRole("link", { name: "2023–2025" });
    expect(tab2026).toHaveAttribute("aria-current", "page");
    expect(tabPilot).toHaveAttribute("href", "/admin/claim-health");
    expect(tabPilot).not.toHaveAttribute("aria-current");

    await user.click(tabPilot);
    expect(screen.getByTestId("current-location")).toHaveTextContent("/admin/claim-health");
    expect(screen.queryByTestId("report-2026")).toBeNull();
    expect(screen.getByText("No claim health data available.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "2023–2025" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "2026" })).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("link", { name: "2026" }));
    expect(await screen.findByTestId("report-2026")).toBeInTheDocument();
    expect(screen.getByTestId("current-location")).toHaveTextContent("/admin/claim-health?report=2026");
    expect(screen.getByRole("link", { name: "2026" })).toHaveAttribute("aria-current", "page");
  });
});