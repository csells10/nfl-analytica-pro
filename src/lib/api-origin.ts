// The shared API origin and the saved-data version. Every host uses these;
// there is no per-host or per-request alternative.

export const PRODUCTION_API_ORIGIN =
  "https://nfl-games-app-main-362530996210.us-central1.run.app";

/** Version of the saved query cache; a saved copy with another version is discarded. */
export const PRODUCTION_CACHE_VERSION = "v2-calibration";
