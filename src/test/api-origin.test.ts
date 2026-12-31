import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ getAuthToken: async () => "test-token", firebaseAuth: {} }));
vi.mock("firebase/auth", () => ({ signOut: vi.fn(async () => undefined) }));

import * as apiOrigin from "@/lib/api-origin";
import { API_BASE } from "@/lib/nfl-api";
import { CLAIM_HEALTH_ORIGIN } from "@/lib/claim-health-season-api";

const PRODUCTION = "https://nfl-games-app-main-362530996210.us-central1.run.app";

describe("API origin constants", () => {
  it("exports only the production origin and the saved-data version", () => {
    expect({ ...apiOrigin }).toEqual({
      PRODUCTION_API_ORIGIN: PRODUCTION,
      PRODUCTION_CACHE_VERSION: "v2-calibration",
    });
  });

  it("uses the production origin for the shared API base", () => {
    expect(API_BASE).toBe(PRODUCTION);
  });

  it("keeps the season claim-health origin as its own production constant", () => {
    expect(CLAIM_HEALTH_ORIGIN).toBe(PRODUCTION);
  });
});
