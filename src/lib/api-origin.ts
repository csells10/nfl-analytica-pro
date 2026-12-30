// Chooses the API origin once, from the page's exact host. There is no
// per-request fallback: whichever origin is chosen serves the whole session.

export const PRODUCTION_API_ORIGIN =
  "https://nfl-games-app-main-362530996210.us-central1.run.app";

/** Isolated Last Meeting development API (2025 replay data). */
export const LAST_MEETING_DEV_API_ORIGIN =
  "https://last-meeting-cp2-candidate---nfl-games-app-dev-ids7lwjjta-uc.a.run.app";

/** The only host that uses the development API: this draft's preview. */
export const LAST_MEETING_DRAFT_HOST =
  "id-preview-2--a37ecb52-9bbe-4bac-a777-e82669f80951.lovable.app";

const PRODUCTION_CACHE_VERSION = "v2-calibration";
const LAST_MEETING_DEV_CACHE_VERSION = "dev-last-meeting-cp3";

export function isLastMeetingDraftHost(hostname: string | null | undefined): boolean {
  return (hostname ?? "").toLowerCase() === LAST_MEETING_DRAFT_HOST;
}

export function resolveApiOrigin(hostname: string | null | undefined): string {
  return isLastMeetingDraftHost(hostname) ? LAST_MEETING_DEV_API_ORIGIN : PRODUCTION_API_ORIGIN;
}

/** Saved-response version, so development and production data never mix. */
export function resolveCacheVersion(hostname: string | null | undefined): string {
  return isLastMeetingDraftHost(hostname) ? LAST_MEETING_DEV_CACHE_VERSION : PRODUCTION_CACHE_VERSION;
}

export function currentHostname(): string | null {
  return typeof window === "undefined" ? null : window.location.hostname;
}
