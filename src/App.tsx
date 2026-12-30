import { forwardRef, lazy, Suspense } from "react";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import Login from "@/pages/Login";
import { perfMark, perfNow, perfTime } from "@/lib/perf";
import { currentHostname, resolveCacheVersion } from "@/lib/api-origin";

// Heavy/route-level pages are lazy-loaded so the initial bundle is small and
// the app shell can paint before page code is parsed.
const Slate = lazy(() => import("@/pages/Slate"));
const Matchup = lazy(() => import("@/pages/Matchup"));
const SettingsPage = lazy(() => import("@/pages/Settings"));

const MatchupLens = lazy(() => import("@/pages/MatchupLens"));
const AdminClaimHealth = lazy(() => import("@/pages/AdminClaimHealth"));

// Persist React Query cache so revisits/refreshes hydrate instantly
// from the previous successful response and only re-fetch in the
// background. The full loading animation is reserved for true cold loads.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 24 * 60 * 60 * 1000, // keep cached entries around for 24h
      refetchOnWindowFocus: false,
    },
  },
});

const persister = createSyncStoragePersister({
  storage: typeof window !== "undefined" ? window.localStorage : undefined,
  key: "gamelens.query-cache",
});

const restoreStart = perfNow();
perfMark("app module evaluated");
if (typeof window !== "undefined") {
  // eslint-disable-next-line no-console
  console.log("[boot] initial URL", window.location.href, "pathname=", window.location.pathname);
}

// Empty themed surface used while lazy chunks load — matches background so
// there is no white/blank flash between shell and route content.
const RouteFallback = forwardRef<HTMLDivElement>(function RouteFallback(_, ref) {
  return <div ref={ref} className="min-h-screen bg-background" aria-hidden />;
});
RouteFallback.displayName = "RouteFallback";

const App = () => (
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister,
      maxAge: 24 * 60 * 60 * 1000,
      // Bump if the response shape changes so old cache is discarded.
      buster: resolveCacheVersion(currentHostname()),
      dehydrateOptions: {
        // Only persist successful queries — never store error states.
        // Operational queries opt out with meta.persist = false.
        shouldDehydrateQuery: (query) =>
          query.state.status === "success" && query.meta?.persist !== false,
      },

    }}
    onSuccess={() => perfTime("query cache restore", restoreStart)}
  >
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/" element={<ProtectedRoute><Slate /></ProtectedRoute>} />
              <Route path="/matchup/:id" element={<ProtectedRoute><Matchup /></ProtectedRoute>} />
              <Route path="/matchup-lens" element={<ProtectedRoute><MatchupLens /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
              <Route path="/admin/claim-health" element={<ProtectedRoute><AdminClaimHealth /></ProtectedRoute>} />
              {/* Unknown paths (including the retired run-visibility page) return to the slate. */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </PersistQueryClientProvider>
);

export default App;
