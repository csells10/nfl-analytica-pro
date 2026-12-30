import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/firebase", () => ({ getAuthToken: async () => "test-token", firebaseAuth: {} }));
vi.mock("firebase/auth", () => ({ signOut: vi.fn(async () => undefined) }));

import {
  LAST_MEETING_DEV_API_ORIGIN,
  LAST_MEETING_DRAFT_HOST,
  PRODUCTION_API_ORIGIN,
  resolveApiOrigin,
  resolveCacheVersion,
} from "@/lib/api-origin";
import { API_BASE } from "@/lib/nfl-api";
import { CLAIM_HEALTH_ORIGIN } from "@/lib/claim-health-season-api";

const PRODUCTION_HOSTS = [
  "gamelens.io",
  "www.gamelens.io",
  "nfl-analytica-pro.lovable.app",
  "id-preview--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app",
  "id-preview-3--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app",
  "id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app.example.com",
  "x-id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app",
  "localhost",
  "",
  null,
  undefined,
];

describe("API origin selection", () => {
  it("uses the development API only on the exact draft preview host", () => {
    expect(resolveApiOrigin(LAST_MEETING_DRAFT_HOST)).toBe(LAST_MEETING_DEV_API_ORIGIN);
    expect(resolveApiOrigin(LAST_MEETING_DRAFT_HOST.toUpperCase())).toBe(LAST_MEETING_DEV_API_ORIGIN);
  });

  it.each(PRODUCTION_HOSTS)("keeps production for host %s", (host) => {
    expect(resolveApiOrigin(host)).toBe(PRODUCTION_API_ORIGIN);
    expect(resolveCacheVersion(host)).toBe("v2-calibration");
  });

  it("gives the draft host its own saved-data version", () => {
    expect(resolveCacheVersion(LAST_MEETING_DRAFT_HOST)).not.toBe("v2-calibration");
  });

  it("leaves the default host and the season claim-health origin on production", () => {
    expect(API_BASE).toBe(PRODUCTION_API_ORIGIN);
    expect(CLAIM_HEALTH_ORIGIN).toBe(PRODUCTION_API_ORIGIN);
  });
});
