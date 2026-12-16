import { useMemo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Ban,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Equal,
  History,
  Minus,
  TrendingDown,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useMe } from "@/lib/admin-api";
import { formatGameDate } from "@/lib/game-display";
import { ApiError } from "@/lib/nfl-api";
import { getKnownTeam } from "@/lib/nfl-teams";
import { cn } from "@/lib/utils";
import {
  useGameDetail,
  useSeasonOverview,
  useWeekDetail,
  type AreaCounts,
  type BasicSummary,
  type ClaimCounts,
  type ClaimGrade,
  type EvidenceSource,
  type GameCapture,
  type GameClaim,
  type PickOutcome,
  type ReportGame,
  type ReportGameDetail,
  type ReportStatus,
  type SeasonResponse,
  type SeasonWeek,
  type Summary,
  type WeekResponse,
} from "@/lib/claim-health-season-api";
import {
  areaByWeek,
  areaFromSlug,
  areaSlug,
  findArea,
  formatCaptureTime,
  formatFraction,
  lowestWeekCount,
  orderAreas,
  previewHref,
  rankAreas,
  reportView,
  shareOf,
  weekFromParams,
  weekKey,
  weekRef,
  type AreaWeekResult,
  type ReportView,
  type WeekRef,
} from "@/lib/claim-health-preview";
import {
  coverageNote,
  formatChange,
  outcomeBreakdown,
  thingsToWatch,
  validationTrend,
  whatChangedSummary,
  weekRangeLabel,
  type AreaTrend,
  type ChangeDirection,
  type WatchItem,
} from "@/lib/claim-health-trend";

const LINK_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

// ---------- Entry (admin gate) ----------

export default function HistoricalPreview() {
  const me = useMe();
  if (me.isLoading) return <Notice title="Checking admin access…" />;
  if (!me.data?.is_admin) {
    return (
      <Notice
        title="Admin access required."
        detail="Your account does not have admin privileges for this report."
      />
    );
  }
  return <LiveReport />;
}

function LiveReport() {
  const [searchParams] = useSearchParams();
  const season = useSeasonOverview();
  if (season.isLoading) return <Notice title="Loading 2026 season…" />;
  if (season.error || !season.data) {
    return (
      <LoadError
        error={season.error}
        subject="the 2026 season"
        onRetry={() => void season.refetch()}
        retrying={season.isFetching}
      />
    );
  }
  const data = season.data;
  const gameId = searchParams.get("game")?.trim() || null;
  const weekRequested = !gameId && Boolean(searchParams.get("week")?.trim());
  const week = weekRequested ? weekFromParams(searchParams, data.weeks) : null;
  // The selected football area is address state only; an unknown value is ignored.
  const area = areaFromSlug(searchParams.get("area"));

  return (
    <div className="space-y-6">
      <ReportBanner data={data} />
      {gameId ? (
        <GameScope gameId={gameId} area={area} />
      ) : weekRequested ? (
        week ? (
          <WeekScope week={week} area={area} />
        ) : (
          <Notice title="Week not found." detail="Return to the season to choose a week." />
        )
      ) : data.weeks.length === 0 ? (
        <Notice title="No 2026 games reported yet." detail="The season has no weeks to show." />
      ) : (
        <SeasonLevel data={data} area={area} view={reportView(searchParams)} />
      )}
    </div>
  );
}

function Notice({ title, detail }: { title: string; detail?: string }) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="text-base font-medium text-foreground">{title}</div>
        {detail && <div className="mt-1 text-sm text-muted-foreground">{detail}</div>}
      </CardContent>
    </Card>
  );
}

/** A failed request, told apart by cause. Raw server text is never shown. */
function LoadError({
  error,
  subject,
  notFound,
  onRetry,
  retrying,
}: {
  error: unknown;
  subject: string;
  notFound?: { title: string; detail: string };
  onRetry: () => void;
  retrying: boolean;
}) {
  const kind = error instanceof ApiError ? error.kind : "unknown";
  let title = `Could not load ${subject}.`;
  let detail = "The dev API did not respond successfully. Try again.";
  let canRetry = true;
  if (kind === "unauthenticated") {
    title = "Not signed in.";
    detail = "Your session has expired. Sign in again to view this report.";
    canRetry = false;
  } else if (kind === "forbidden") {
    title = "Admin access required.";
    detail = "The dev API did not accept this account as an admin for this report.";
    canRetry = false;
  } else if (kind === "not-found" && notFound) {
    ({ title, detail } = notFound);
    canRetry = false;
  } else if (kind === "network") {
    title = "Network error.";
    detail = "The dev API could not be reached. Check your connection and try again.";
  } else if (kind === "invalid-response") {
    title = "2026 report unavailable.";
    detail = "The dev API returned a response this page does not support, so no figures are shown.";
  }
  return (
    <Card role="alert" data-testid="load-error" data-error-kind={kind}>
      <CardContent className="space-y-3 p-6">
        <div>
          <div className="text-base font-medium text-foreground">{title}</div>
          <div className="mt-1 text-sm text-muted-foreground">{detail}</div>
        </div>
        {canRetry && (
          <Button variant="outline" size="sm" onClick={onRetry} disabled={retrying}>
            {retrying ? "Retrying…" : "Try again"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function ReportBanner({ data }: { data: SeasonResponse }) {
  const through = formatGameDate(data.through_date);
  return (
    <section aria-label="Report scope">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{data.season} Season</h2>
        <span className="text-sm text-muted-foreground" data-testid="through-date">
          {through ? `Through ${through}` : "Through date not reported"}
        </span>
        <Badge variant="outline" className="border-dashed font-normal text-muted-foreground">
          Dev API preview · not a live track record
        </Badge>
      </div>
    </section>
  );
}

function Breadcrumb({ week, game, area }: { week: WeekRef; game?: ReportGame; area: string | null }) {
  return (
    <nav aria-label="Preview levels" className="flex flex-wrap items-center gap-1 text-sm">
      <CrumbLink to={previewHref({ area })}>Season</CrumbLink>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      {game ? (
        <>
          <CrumbLink to={previewHref({ week, area })}>{week.label}</CrumbLink>
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <span className="font-medium text-foreground" aria-current="page">
            {game.away_team} at {game.home_team}
          </span>
        </>
      ) : (
        <span className="font-medium text-foreground" aria-current="page">
          {week.label}
        </span>
      )}
    </nav>
  );
}

function CrumbLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className={cn(
        "rounded-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-primary",
        LINK_FOCUS,
      )}
    >
      {children}
    </Link>
  );
}

// ---------- Shared labels ----------

const EVIDENCE: Record<EvidenceSource, { label: string; meaning: string; icon: LucideIcon; tone: string }> = {
  saved_pregame: {
    label: "Saved pregame",
    meaning: "What GameLens actually showed before kickoff.",
    icon: BookmarkCheck,
    tone: "border-primary/50 text-primary",
  },
  reconstructed: {
    label: "Reconstructed",
    meaning: "Rebuilt later using inputs dated before game day. Not a live track record.",
    icon: History,
    tone: "border-border text-muted-foreground",
  },
  unavailable: {
    label: "Pregame inputs unavailable",
    meaning: "No usable inputs dated before game day, so there is nothing to grade.",
    icon: Ban,
    tone: "border-dashed border-border text-muted-foreground",
  },
};

function EvidenceLabel({ source }: { source: EvidenceSource }) {
  const { label, icon: Icon, tone } = EVIDENCE[source];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs", tone)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}

const PICK: Record<PickOutcome, { label: string; icon: LucideIcon; tone: string }> = {
  correct: { label: "Pick correct", icon: Check, tone: "text-[hsl(var(--success))]" },
  incorrect: { label: "Pick missed", icon: X, tone: "text-destructive" },
  no_pick: { label: "No pick", icon: Minus, tone: "text-foreground" },
  undecided: { label: "Pick undecided (tie)", icon: Equal, tone: "text-foreground" },
  unavailable: { label: "Not available", icon: Ban, tone: "text-muted-foreground" },
  pending: { label: "Pending", icon: Clock, tone: "text-muted-foreground" },
};

function PickLabel({ game, showTeam = true }: { game: ReportGame; showTeam?: boolean }) {
  const { label, icon: Icon, tone } = PICK[game.pick_outcome] ?? PICK.unavailable;
  return (
    <span className="inline-flex flex-col">
      <span className={cn("inline-flex items-center gap-1.5 text-sm font-medium", tone)}>
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {label}
      </span>
      {showTeam && game.picked_team && (
        <span className="pl-5 text-xs text-muted-foreground">Picked {game.picked_team}</span>
      )}
    </span>
  );
}

const PENDING: Partial<Record<ReportStatus, { label: string; meaning: string }>> = {
  pending_final: { label: "Pending final", meaning: "This game is not final yet." },
  pending_grading: { label: "Pending grading", meaning: "This game is final but has not been graded yet." },
};

/** Grey marker for a result that does not exist yet. Never counted as unavailable or decided. */
function PendingLabel({ status }: { status: ReportStatus }) {
  const pending = PENDING[status];
  if (!pending) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground" data-testid="pending-label">
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {pending.label}
    </span>
  );
}

/** "2 pending final · 1 pending grading", or null when nothing is pending. */
function pendingText(summary: BasicSummary): string | null {
  const parts = [
    ...(summary.pending_final > 0 ? [`${summary.pending_final.toLocaleString()} pending final`] : []),
    ...(summary.pending_grading > 0 ? [`${summary.pending_grading.toLocaleString()} pending grading`] : []),
  ];
  return parts.length > 0 ? parts.join(" · ") : null;
}

function teamName(abbr: string): string {
  return getKnownTeam(abbr)?.fullName ?? abbr;
}

function Figure({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div>
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</div>
      {detail && <div className="mt-0.5 text-xs text-muted-foreground">{detail}</div>}
    </div>
  );
}

/** Claim validation and pick accuracy for one evidence source, shown in the data details. */
function SourceResults({ source, summary }: { source: "saved_pregame" | "reconstructed"; summary: BasicSummary }) {
  const { claims, picks } = summary;
  const notes = [
    `${picks.no_pick.toLocaleString()} no-pick ${picks.no_pick === 1 ? "game" : "games"}`,
    ...(picks.undecided > 0 ? [`${picks.undecided} undecided (tie)`] : []),
  ];
  return (
    <Card data-testid={`results-${source}`}>
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <EvidenceLabel source={source} />
          <span className="text-xs text-muted-foreground">
            {summary.graded.toLocaleString()} graded {summary.graded === 1 ? "game" : "games"}
          </span>
        </div>
        <CardDescription className="text-xs">{EVIDENCE[source].meaning}</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-4">
        <Figure
          label="Claim validation"
          value={formatFraction(claims.validation_rate)}
          detail={`${claims.validated.toLocaleString()} of ${claims.eligible.toLocaleString()} claims we could grade`}
        />
        <Figure
          label="Pick accuracy"
          value={formatFraction(picks.accuracy)}
          detail={`${picks.correct.toLocaleString()} of ${picks.decided.toLocaleString()} decided picks · ${notes.join(" · ")}`}
        />
      </CardContent>
    </Card>
  );
}

function ResultsBySource({ summary }: { summary: Summary }) {
  const { saved_pregame: saved, reconstructed } = summary.by_evidence;
  const hasSaved = saved.games > 0;
  const hasReconstructed = reconstructed.games > 0;
  if (!hasSaved && !hasReconstructed) return null;
  return (
    <section aria-label="Results by evidence source" className="grid gap-4 md:grid-cols-2">
      {hasSaved && <SourceResults source="saved_pregame" summary={saved} />}
      {hasReconstructed && <SourceResults source="reconstructed" summary={reconstructed} />}
    </section>
  );
}

// ---------- Shared pieces ----------

interface RateProps {
  /** The server's rate for these counts; null when it reported none. */
  rate: number | null;
  numerator: number;
  denominator: number;
}

function RateWithCounts({ rate, numerator, denominator }: RateProps) {
  return (
    <span className="tabular-nums">
      <span className="font-medium text-foreground">{formatFraction(rate)}</span>{" "}
      <span className="text-xs text-muted-foreground">
        {numerator.toLocaleString()}/{denominator.toLocaleString()}
      </span>
    </span>
  );
}

function claimRate(counts: ClaimCounts): RateProps {
  return { rate: counts.validation_rate, numerator: counts.validated, denominator: counts.eligible };
}

/** One bar on the shared 0–100% scale. The figures beside it carry the meaning. */
function RateBar({ rate }: { rate: number | null }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
      <span className="block h-full rounded-full bg-primary" style={{ width: `${(rate ?? 0) * 100}%` }} />
    </span>
  );
}

/** Saved-pregame claims counted for the view on screen; silent when there are none. */
function SavedPregameNote({ count, children }: { count: number; children?: ReactNode }) {
  if (count === 0 && !children) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {count > 0 && `Includes ${count.toLocaleString()} saved-pregame ${count === 1 ? "claim" : "claims"}. `}
      {children}
    </p>
  );
}

function savedPregameEligible(summary: Summary, area?: string | null): number {
  const saved = summary.by_evidence.saved_pregame;
  return area ? (findArea(saved.areas, area)?.eligible ?? 0) : saved.claims.eligible;
}

function Details({
  label,
  testId,
  className,
  children,
}: {
  label: string;
  testId?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Collapsible className={cn("rounded-lg border border-border bg-card", className)} data-testid={testId}>
      <CollapsibleTrigger
        className={cn(
          "group flex min-h-[44px] w-full items-center justify-between rounded-lg px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/40",
          LINK_FOCUS,
        )}
      >
        {label}
        <ChevronDown
          className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4 border-t border-border px-4 py-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function LabelledRate({ label, counts, testId }: { label: string; counts: ClaimCounts; testId: string }) {
  return (
    <div data-testid={testId}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base">
        <RateWithCounts {...claimRate(counts)} />
      </dd>
    </div>
  );
}

// ---------- 1. Season level: Overview and Claim Trends ----------

const SECTION_RULE = "border-t-2 border-foreground/60 pt-2";
const KICKER = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";

const VIEWS: ReadonlyArray<{ view: ReportView; label: string }> = [
  { view: "overview", label: "Overview" },
  { view: "trends", label: "Claim Trends" },
];

function SeasonLevel({ data, area, view }: { data: SeasonResponse; area: string | null; view: ReportView }) {
  return (
    <div className="space-y-5">
      <ViewSwitch view={view} />
      {view === "trends" ? <ClaimTrendsView data={data} area={area} /> : <OverviewView data={data} />}
    </div>
  );
}

function ViewSwitch({ view }: { view: ReportView }) {
  return (
    <nav aria-label="Report views" className="flex gap-5 border-b border-border">
      {VIEWS.map((item) => {
        const current = item.view === view;
        return (
          <Link
            key={item.view}
            to={previewHref({ view: item.view })}
            aria-current={current ? "page" : undefined}
            data-testid={`view-${item.view}`}
            className={cn(
              "-mb-px inline-flex min-h-[44px] items-center rounded-sm border-b-2 px-0.5 text-sm font-semibold",
              current
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
              LINK_FOCUS,
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

// ---------- 1a. Overview ----------

function OverviewView({ data }: { data: SeasonResponse }) {
  return (
    <div className="space-y-6">
      <Scoreboard summary={data.summary} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start">
        <WeekList weeks={data.weeks} />
        <div className="space-y-5">
          <ThingsToWatch weeks={data.weeks} />
          <EvidenceCoverage summary={data.summary} />
        </div>
      </div>
      <div className="space-y-3">
        <PickDetails summary={data.summary} />
        <DataDetails data={data} />
      </div>
    </div>
  );
}

/** Where the decided picks came from, e.g. "all reconstructed"; null when no pick is decided. */
function pickProvenance(summary: Summary): string | null {
  const decided = summary.picks.decided;
  const reconstructed = summary.by_evidence.reconstructed.picks.decided;
  const saved = summary.by_evidence.saved_pregame.picks.decided;
  if (decided === 0) return null;
  if (reconstructed === decided) return "all reconstructed";
  if (saved === decided) return "all saved pregame";
  return `${reconstructed.toLocaleString()} reconstructed, ${saved.toLocaleString()} saved pregame`;
}

function ScoreCell({
  label,
  value,
  testId,
  className,
  children,
}: {
  label: string;
  value: string;
  testId: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("bg-card px-4 py-3", className)} data-testid={testId}>
      <h3 className={KICKER}>{label}</h3>
      <div className="mt-0.5 text-3xl font-semibold leading-tight tracking-tight tabular-nums text-foreground">{value}</div>
      <div className="mt-0.5 text-xs text-muted-foreground">{children}</div>
    </div>
  );
}

function Scoreboard({ summary }: { summary: Summary }) {
  const { picks, claims, by_evidence: split } = summary;
  const provenance = pickProvenance(summary);
  const pending = pendingText(summary);
  return (
    <section
      aria-label="Season scoreboard"
      className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:grid-cols-[1.4fr_1fr_1fr]"
    >
      <ScoreCell
        label="Winner-pick accuracy"
        value={formatFraction(picks.accuracy)}
        testId="pick-record"
        className="col-span-2 lg:col-span-1"
      >
        <span className="text-foreground">
          {picks.correct.toLocaleString()} of {picks.decided.toLocaleString()} decided picks
        </span>
        {provenance && ` · ${provenance}`}
      </ScoreCell>
      <ScoreCell label="Claim validation" value={formatFraction(claims.validation_rate)} testId="claim-validation">
        <span className="text-foreground">
          {claims.validated.toLocaleString()} of {claims.eligible.toLocaleString()}
        </span>{" "}
        claims we could grade
      </ScoreCell>
      <ScoreCell
        label="Finals graded"
        value={`${summary.graded.toLocaleString()}/${summary.finals.toLocaleString()}`}
        testId="coverage-line"
      >
        {split.reconstructed.graded.toLocaleString()} reconstructed · {split.saved_pregame.graded.toLocaleString()} saved
        pregame
        {pending && (
          <span className="block" data-testid="coverage-pending">
            {pending}
          </span>
        )}
      </ScoreCell>
    </section>
  );
}

function EvidenceCoverage({ summary }: { summary: Summary }) {
  const split = summary.by_evidence;
  return (
    <aside aria-labelledby="coverage-heading" className={cn(SECTION_RULE, "space-y-2")} data-testid="evidence-coverage">
      <h3 id="coverage-heading" className="text-base font-semibold text-foreground">
        Evidence coverage
      </h3>
      <dl className="space-y-3 rounded-lg border border-border bg-card px-4 py-3">
        <CoverageSource source="saved_pregame" count={split.saved_pregame.games} />
        <CoverageSource source="reconstructed" count={split.reconstructed.games} />
        <CoverageSource source="unavailable" count={split.unavailable.games} />
      </dl>
      <p className="text-xs text-muted-foreground">Results by source are in Data details.</p>
    </aside>
  );
}

const WATCH_KIND = {
  decline: { label: "Largest decline", icon: TrendingDown, cue: "border-l-accent-warm", tone: "text-accent-warm", verb: "Down", tie: "drop" },
  improvement: { label: "Largest improvement", icon: TrendingUp, cue: "border-l-primary", tone: "text-primary", verb: "Up", tie: "rise" },
  "saved-pregame": { label: "Saved pregame coverage", icon: BookmarkCheck, cue: "border-l-primary", tone: "text-primary", verb: "", tie: "" },
} as const;

const WATCH_LINK = cn("group flex items-center gap-2 px-4 py-2.5 hover:bg-muted/50", LINK_FOCUS);
const SWIPE_DISTANCE = 40;

function watchItemKey(item: WatchItem): string {
  return item.kind === "saved-pregame"
    ? `week-${weekKey(weekRef(item.week))}`
    : `${item.kind}-${item.areas.map((entry) => areaSlug(entry.area)).join("+")}`;
}

/** One slide: a kicker naming what it shows, then one link per area or week. */
function WatchCard({ item }: { item: WatchItem }) {
  const kind = WATCH_KIND[item.kind];
  const Icon = kind.icon;
  return (
    <div className={cn("h-full overflow-hidden rounded-lg border border-l-2 border-border bg-card", kind.cue)}>
      <p className={cn(KICKER, "flex items-center gap-1.5 px-4 pt-3")}>
        <Icon className={cn("h-3.5 w-3.5 shrink-0", kind.tone)} aria-hidden />
        {kind.label}
      </p>
      {item.kind === "saved-pregame" ? (
        <Link
          to={previewHref({ week: weekRef(item.week) })}
          data-testid={`watch-link-week-${weekKey(weekRef(item.week))}`}
          className={WATCH_LINK}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground group-hover:underline">{item.week.week_label}</span>
            <span className="mt-0.5 block text-sm tabular-nums text-foreground">
              {item.savedPregameGraded.toLocaleString()} of {item.graded.toLocaleString()} graded{" "}
              {item.graded === 1 ? "final" : "finals"} from saved pregame snapshots
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Latest week with every final accounted for.
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      ) : (
        <>
          {item.areas.length > 1 && (
            <p className="px-4 pt-1 text-xs text-muted-foreground">Tied for the largest {kind.tie} in claims that held up.</p>
          )}
          <ul className="divide-y divide-border">
            {item.areas.map((entry) => (
              <li key={entry.area}>
                <Link
                  to={previewHref({ area: entry.area })}
                  data-testid={`watch-link-${item.kind}-${areaSlug(entry.area)}`}
                  className={WATCH_LINK}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground group-hover:underline">{entry.area}</span>
                    <span className="mt-0.5 block text-sm text-foreground">
                      {kind.verb} {Math.abs(entry.changePoints ?? 0).toFixed(1)} percentage points
                    </span>
                    <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
                      {weekRangeLabel(item.earlier)} to {weekRangeLabel(item.latest)} · {entry.latest.validated.toLocaleString()} of{" "}
                      {entry.latest.eligible.toLocaleString()} claims held up in {weekRangeLabel(item.latest)}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Up to three data-driven slides, one shown at a time; hidden when the report supports none. */
function ThingsToWatch({ weeks }: { weeks: SeasonWeek[] }) {
  const items = useMemo(() => thingsToWatch(weeks), [weeks]);
  // Keyed by its slides, so a changed report starts again at the first one.
  return items.length > 0 ? <WatchCarousel key={items.map(watchItemKey).join("|")} items={items} /> : null;
}

function WatchCarousel({ items }: { items: WatchItem[] }) {
  const [current, setCurrent] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const many = items.length > 1;
  const move = (step: number) => setCurrent((index) => (index + step + items.length) % items.length);

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || !many) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
  };

  return (
    <aside
      aria-labelledby="watch-heading"
      aria-roledescription={many ? "carousel" : undefined}
      className={cn(SECTION_RULE, "min-w-0 space-y-2")}
      data-testid="things-to-watch"
    >
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 id="watch-heading" className="text-base font-semibold text-foreground">
          Things to watch
        </h3>
        {many && (
          <div className="flex items-center gap-0.5">
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="Previous thing to watch" onClick={() => move(-1)}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
            <span className="min-w-[2.75rem] text-center text-xs tabular-nums text-muted-foreground" aria-live="polite" data-testid="watch-position">
              <span className="sr-only">Showing </span>
              {current + 1} of {items.length}
            </span>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="Next thing to watch" onClick={() => move(1)}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>
      {/* Slides share one grid cell, so the card keeps its height; hidden ones are invisible, which also keeps their links out of the tab order. */}
      <div
        className="grid touch-pan-y"
        onTouchStart={(event) => {
          touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        }}
        onTouchEnd={onTouchEnd}
      >
        {items.map((item, index) => {
          const hidden = index !== current;
          return (
            <div
              key={watchItemKey(item)}
              role={many ? "group" : undefined}
              aria-roledescription={many ? "slide" : undefined}
              aria-label={many ? `${index + 1} of ${items.length}: ${WATCH_KIND[item.kind].label}` : undefined}
              aria-hidden={hidden || undefined}
              data-testid={`watch-slide-${item.kind}`}
              className={cn("col-start-1 row-start-1 min-w-0", hidden && "invisible")}
            >
              <WatchCard item={item} />
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function PickDetails({ summary }: { summary: Summary }) {
  const { picks, claims_by_pick: held } = summary;
  return (
    <Details label="Pick details" testId="pick-details">
      <p className="text-sm text-muted-foreground">
        An observed relationship, not a cause: how often claims we could grade were validated in games where the winner pick
        was correct, against games where it missed.
      </p>
      <dl className="grid grid-cols-2 gap-4">
        <LabelledRate label="Correct-pick games" counts={held.correct} testId="held-correct" />
        <LabelledRate label="Missed-pick games" counts={held.incorrect} testId="held-missed" />
      </dl>
      <p className="text-xs text-muted-foreground" data-testid="picks-left-out">
        Left out of pick accuracy: {picks.no_pick.toLocaleString()} no-pick {picks.no_pick === 1 ? "game" : "games"} ·{" "}
        {picks.undecided.toLocaleString()} {picks.undecided === 1 ? "tie" : "ties"} ·{" "}
        {picks.unavailable.toLocaleString()} with pregame inputs unavailable.
      </p>
    </Details>
  );
}

// ---------- 1b. Claim Trends ----------

const TREND_GRID = "sm:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(5.5rem,1fr))_minmax(6.5rem,1fr)_1rem]";
const SEASON_ONLY_GRID = "sm:grid-cols-[minmax(0,1fr)_8rem_1rem]";
const DIRECTION_LABEL: Record<ChangeDirection, string> = { up: "Up", down: "Down", flat: "No change" };

/**
 * The four areas in one table: season rate, then the latest four closed
 * regular-season weeks against the four before them. The selected area's
 * outcome shares and weekly history sit together beneath it.
 */
function ClaimTrendsView({ data, area }: { data: SeasonResponse; area: string | null }) {
  const { summary, weeks } = data;
  const trend = validationTrend(weeks);
  const ready = trend.status === "ready" ? trend : null;
  const ranked = rankAreas(summary.areas);
  const selected = area ? findArea(ranked, area) : null;
  const selectedTrend = ready && selected ? (ready.areas.find((entry) => entry.area === selected.area) ?? null) : null;
  const grid = ready ? TREND_GRID : SEASON_ONLY_GRID;
  return (
    <div className="space-y-4">
      <section aria-labelledby="trend-heading" className={cn(SECTION_RULE, "space-y-2")} data-testid="validation-trend">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 id="trend-heading" className="text-base font-semibold text-foreground">
            Claim validation by area
          </h3>
          {ready && (
            <p className="text-xs tabular-nums text-muted-foreground" data-testid="trend-ranges">
              {weekRangeLabel(ready.earlier)} → {weekRangeLabel(ready.latest)}
            </p>
          )}
        </div>
        {trend.status === "unavailable" && (
          <p className="text-sm text-muted-foreground" data-testid="trend-empty">
            {trend.needed
              ? `Not enough closed weeks to compare yet: ${weekRangeLabel(trend.needed)} must all be reported with every final game accounted for.`
              : "Not enough closed weeks to compare yet: eight consecutive regular-season weeks are needed."}
          </p>
        )}
        {ranked.length === 0 ? (
          <Notice title="No claims could be graded yet." detail="No football area has a validation rate to show." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div
              className={cn(grid, "hidden gap-x-4 border-b border-border bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground sm:grid")}
              aria-hidden
            >
              <span>Area · lowest season rate first</span>
              <span className="text-right">Season</span>
              {ready && (
                <>
                  <span className="text-right">{weekRangeLabel(ready.earlier)}</span>
                  <span className="text-right">{weekRangeLabel(ready.latest)}</span>
                  <span className="text-right">Change</span>
                </>
              )}
              <span />
            </div>
            <ul className="divide-y divide-border">
              {ranked.map((counts) => (
                <TrendRow
                  key={counts.area}
                  counts={counts}
                  entry={ready?.areas.find((candidate) => candidate.area === counts.area) ?? null}
                  earlierLabel={ready ? weekRangeLabel(ready.earlier) : null}
                  latestLabel={ready ? weekRangeLabel(ready.latest) : null}
                  grid={grid}
                  selected={counts.area === selected?.area}
                />
              ))}
            </ul>
          </div>
        )}
      </section>

      {selected ? (
        <AreaPanel
          counts={selected}
          summary={summary}
          weeks={weeks}
          entry={selectedTrend}
          earlierLabel={ready ? weekRangeLabel(ready.earlier) : null}
          latestLabel={ready ? weekRangeLabel(ready.latest) : null}
        />
      ) : (
        ranked.length > 0 && (
          <p className="text-sm text-muted-foreground" data-testid="area-prompt">
            Select an area to see what changed and its weekly history.
          </p>
        )
      )}

      <p className="border-t border-border pt-3 text-xs text-muted-foreground" data-testid="trend-note">
        Rates are validated claims out of the claims we could grade.{" "}
        {ready &&
          `Each range sums its four weeks. The latest week stays out until the next week appears and its final games are accounted for. ${coverageNote(ready.earlier)} ${coverageNote(ready.latest)} A change describes these ranges only. `}
        {savedPregameEligible(summary) > 0 &&
          `Season rates include ${savedPregameEligible(summary).toLocaleString()} saved-pregame claims. `}
        Areas are ranked by rate only; a low rank alone does not establish statistical significance or call for a model
        change.
      </p>
    </div>
  );
}

function TrendCell({
  label,
  rate,
  numerator,
  denominator,
  className,
}: RateProps & { label: string; className?: string }) {
  return (
    <span className={cn("text-sm tabular-nums sm:text-right", className)}>
      <span className="block text-[11px] text-muted-foreground sm:sr-only">{label}</span>
      <span className="block font-medium text-foreground">{formatFraction(rate)}</span>
      <span className="block text-xs text-muted-foreground">
        {numerator.toLocaleString()}/{denominator.toLocaleString()}
      </span>
    </span>
  );
}

function TrendRow({
  counts,
  entry,
  earlierLabel,
  latestLabel,
  grid,
  selected,
}: {
  counts: AreaCounts;
  entry: AreaTrend | null;
  earlierLabel: string | null;
  latestLabel: string | null;
  grid: string;
  selected: boolean;
}) {
  const { area } = counts;
  const change = entry ? formatChange(entry.changePoints) : null;
  return (
    <li data-testid={`trend-row-${areaSlug(area)}`}>
      <Link
        to={previewHref({ view: "trends", area: selected ? null : area })}
        aria-expanded={selected}
        data-testid={`area-row-${areaSlug(area)}`}
        className={cn(
          grid,
          "grid min-h-[44px] grid-cols-3 items-center gap-x-3 gap-y-1.5 px-4 py-2.5 hover:bg-muted/40 sm:gap-x-4",
          selected && "bg-muted/50",
          LINK_FOCUS,
        )}
      >
        <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-foreground sm:order-1 sm:col-span-1">
          {area}
          {entry?.largestDrop && (
            <span className="rounded-sm border border-accent-warm/50 bg-accent-warm/15 px-1.5 text-[11px] font-medium text-accent-warm-foreground">
              Largest drop
            </span>
          )}
          {selected && (
            <span className="rounded-sm border border-border px-1.5 text-[11px] font-normal text-muted-foreground">
              Selected
            </span>
          )}
        </span>
        {change && (
          <span
            className="flex flex-wrap items-baseline justify-end gap-x-1.5 text-sm tabular-nums sm:order-5"
            data-testid="trend-change"
          >
            <span className="sr-only">Change</span>
            <span className={cn("text-foreground", entry?.largestDrop ? "font-semibold" : "font-medium")}>{change.text}</span>
            {change.direction && <span className="text-xs text-muted-foreground">{DIRECTION_LABEL[change.direction]}</span>}
          </span>
        )}
        <TrendCell label="Season" {...claimRate(counts)} className={cn("sm:order-2", !entry && "text-right")} />
        {entry && earlierLabel && latestLabel && (
          <>
            <TrendCell
              label={earlierLabel}
              rate={entry.earlier.rate}
              numerator={entry.earlier.validated}
              denominator={entry.earlier.eligible}
              className="sm:order-3"
            />
            <TrendCell
              label={latestLabel}
              rate={entry.latest.rate}
              numerator={entry.latest.validated}
              denominator={entry.latest.eligible}
              className="sm:order-4"
            />
          </>
        )}
        <ChevronDown
          className={cn("hidden h-4 w-4 text-muted-foreground transition-transform sm:order-6 sm:block", selected && "rotate-180")}
          aria-hidden
        />
      </Link>
    </li>
  );
}

/** The selected area: what changed between the two ranges, then its weekly history. */
function AreaPanel({
  counts,
  summary,
  weeks,
  entry,
  earlierLabel,
  latestLabel,
}: {
  counts: AreaCounts;
  summary: Summary;
  weeks: SeasonWeek[];
  entry: AreaTrend | null;
  earlierLabel: string | null;
  latestLabel: string | null;
}) {
  const { area } = counts;
  return (
    <div
      role="region"
      aria-label={`${area} detail`}
      data-testid="area-detail"
      className="rounded-lg border border-l-2 border-border border-l-foreground/40 bg-muted/40 px-4 py-4 sm:mx-3"
    >
      <h3 className="text-base font-semibold text-foreground">{area}</h3>
      <div className="mt-3 grid gap-x-8 gap-y-5 lg:grid-cols-2">
        {entry && earlierLabel && latestLabel ? (
          <WhatChanged entry={entry} earlierLabel={earlierLabel} latestLabel={latestLabel} />
        ) : (
          <section className="space-y-2" data-testid="what-changed">
            <h4 className={KICKER}>What changed?</h4>
            <p className="text-sm text-muted-foreground">Not enough closed weeks to compare two ranges yet.</p>
          </section>
        )}
        <WeeklyHistory counts={counts} summary={summary} weeks={weeks} />
      </div>
    </div>
  );
}

type OutcomeKey = ReturnType<typeof outcomeBreakdown>[number]["key"];

/** One colour per outcome, used for its bar segment, legend swatch and row; the text beside it carries the meaning. */
const SHARE_TONE: Record<OutcomeKey, string> = {
  validated: "bg-primary",
  not_validated: "bg-level-elevated",
  neutral_mixed: "bg-level-moderate",
};

const OUTCOME_MEANING: Record<OutcomeKey, string> = {
  validated: "held up",
  not_validated: "evidence went against it",
  neutral_mixed: "no clear result",
};

const OUTCOME_GRID =
  "grid grid-cols-[minmax(0,1fr)_4.75rem_4.75rem_4.25rem] items-baseline gap-x-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_5rem] sm:gap-x-3";

interface OutcomeShare {
  key: OutcomeKey;
  label: string;
  count: number;
  /** Count over the period's eligible claims; null when nothing was eligible. */
  share: number | null;
}

/** One period's eligible claims split into validated, missed and neutral/mixed shares. */
function ShareBar({ period, label, eligible, shares }: { period: string; label: string; eligible: number; shares: OutcomeShare[] }) {
  const description =
    eligible > 0
      ? `${label}: ${shares.map((share) => `${share.count.toLocaleString()} ${share.label.toLowerCase()}`).join(", ")} of ${eligible.toLocaleString()} claims we could grade`
      : `${label}: no claims we could grade`;
  return (
    <div className="space-y-1">
      <p className="text-xs tabular-nums text-foreground" data-testid={`share-period-${period}`}>
        {label} · {eligible.toLocaleString()} {eligible === 1 ? "claim" : "claims"}
      </p>
      <div
        role="img"
        aria-label={description}
        data-testid={`share-bar-${period}`}
        className="flex h-3.5 overflow-hidden rounded-sm border border-border bg-card"
      >
        {shares.map(
          (share) =>
            share.share !== null && (
              <span
                key={share.key}
                data-outcome={share.key}
                className={cn("h-full border-r border-card last:border-r-0", SHARE_TONE[share.key])}
                style={{ width: `${share.share * 100}%` }}
              />
            ),
        )}
      </div>
    </div>
  );
}

function OutcomeCell({ label, rate, count, eligible }: { label: string; rate: number | null; count: number; eligible: number }) {
  return (
    <span className="text-right tabular-nums">
      <span className="sr-only">{label} </span>
      {rate === null ? (
        <span className="text-foreground">—</span>
      ) : (
        <>
          <span className="block font-medium text-foreground">{formatFraction(rate)}</span>
          <span className="block text-xs text-muted-foreground">
            {count.toLocaleString()}/{eligible.toLocaleString()}
          </span>
        </>
      )}
    </span>
  );
}

function WhatChanged({ entry, earlierLabel, latestLabel }: { entry: AreaTrend; earlierLabel: string; latestLabel: string }) {
  const outcomes = outcomeBreakdown(entry);
  const summary = whatChangedSummary(entry);
  return (
    <section aria-labelledby="what-changed-heading" className="space-y-3" data-testid="what-changed">
      <h4 id="what-changed-heading" className={KICKER}>
        What changed?
      </h4>
      {summary && (
        <p className="text-sm leading-relaxed text-foreground" data-testid="what-changed-summary">
          {summary}
        </p>
      )}
      <div className="space-y-2">
        <div>
          <h5 className="text-sm font-semibold text-foreground">How the claims were graded</h5>
          <p className="text-xs text-muted-foreground">
            Each bar is all claims we could grade in that period. Claims without enough postgame evidence are left out.
          </p>
        </div>
        <ShareBar
          period="earlier"
          label={earlierLabel}
          eligible={entry.earlier.eligible}
          shares={outcomes.map((o) => ({ key: o.key, label: o.label, count: o.earlierCount, share: o.earlierRate }))}
        />
        <ShareBar
          period="latest"
          label={latestLabel}
          eligible={entry.latest.eligible}
          shares={outcomes.map((o) => ({ key: o.key, label: o.label, count: o.latestCount, share: o.latestRate }))}
        />
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" data-testid="outcome-legend">
          {outcomes.map((outcome) => (
            <li key={outcome.key} className="flex items-center gap-1.5">
              <span className={cn("h-2.5 w-2.5 shrink-0 rounded-[2px]", SHARE_TONE[outcome.key])} aria-hidden />
              <span>
                <span className="font-medium text-foreground">{outcome.label}</span> · {OUTCOME_MEANING[outcome.key]}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="divide-y divide-border border-y border-border text-sm">
        <div className={cn(OUTCOME_GRID, "py-1.5 text-[11px] text-muted-foreground")} aria-hidden>
          <span>% of claims we could grade</span>
          <span className="text-right">{earlierLabel}</span>
          <span className="text-right">{latestLabel}</span>
          <span className="text-right">Change</span>
        </div>
        {outcomes.map((outcome) => {
          const movement = formatChange(outcome.changePoints);
          return (
            <div key={outcome.key} className={cn(OUTCOME_GRID, "py-1.5")} data-testid={`trend-outcome-${outcome.key}`}>
              <span className="flex items-center gap-1.5 font-medium text-foreground">
                <span className={cn("h-2.5 w-2.5 shrink-0 rounded-[2px]", SHARE_TONE[outcome.key])} aria-hidden />
                {outcome.label}
              </span>
              <OutcomeCell label={earlierLabel} rate={outcome.earlierRate} count={outcome.earlierCount} eligible={entry.earlier.eligible} />
              <OutcomeCell label={latestLabel} rate={outcome.latestRate} count={outcome.latestCount} eligible={entry.latest.eligible} />
              <span className="text-right tabular-nums" data-testid="outcome-change">
                <span className="sr-only">Change </span>
                <span className="block text-foreground">{movement.text}</span>
                {movement.direction && (
                  <span className="block text-xs text-muted-foreground">{DIRECTION_LABEL[movement.direction]}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Each percentage is a share of the same graded claims in its period. The counts describe the arithmetic, not a cause.
      </p>
    </section>
  );
}

const SEASON_OUTCOMES: ReadonlyArray<{ key: OutcomeKey; label: string }> = [
  { key: "validated", label: "Validated" },
  { key: "not_validated", label: "Missed" },
  { key: "neutral_mixed", label: "Neutral / mixed" },
];

function WeeklyHistory({ counts, summary, weeks }: { counts: AreaCounts; summary: Summary; weeks: SeasonWeek[] }) {
  const { area } = counts;
  const { lowest, gradedWeeks } = lowestWeekCount(weeks, area);
  return (
    <section aria-labelledby="weekly-history-heading" className="space-y-3" data-testid="weekly-history">
      <h4 id="weekly-history-heading" className={KICKER}>
        Weekly history
      </h4>
      <dl className="grid grid-cols-3 divide-x divide-border border-y border-border py-2">
        {SEASON_OUTCOMES.map(({ key, label }) => (
          <div key={key} className="px-3 first:pl-0" data-testid={`outcome-${key}`}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd>
              <span className="block text-lg font-semibold tabular-nums text-foreground">{counts[key].toLocaleString()}</span>
              <span className="block text-xs tabular-nums text-muted-foreground">
                {formatFraction(shareOf(counts[key], counts.eligible))} of claims we could grade
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <div className="space-y-0.5">
        <p className="text-sm text-foreground" data-testid="area-lowest-weeks">
          Lowest-rated area in {lowest} of {gradedWeeks} graded weeks.
        </p>
        <SavedPregameNote count={savedPregameEligible(summary, area)} />
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
        {areaByWeek(weeks, area).map((result) => (
          <li key={weekKey(weekRef(result.week))}>
            <AreaWeekRow area={area} result={result} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function AreaWeekRow({ area, result }: { area: string; result: AreaWeekResult }) {
  const week = weekRef(result.week);
  const counts = result.counts && result.counts.eligible > 0 ? result.counts : null;
  const lowestNote = result.lowest ? "Lowest area this week" : null;
  return (
    <Link
      to={previewHref({ week, area })}
      data-testid={`area-week-${weekKey(week)}`}
      className={cn(
        "grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 gap-y-1.5 px-3 py-2 hover:bg-muted/40 sm:grid-cols-[4rem_minmax(0,1fr)_auto_1rem]",
        LINK_FOCUS,
      )}
    >
      <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-foreground">
        {week.label}
        {lowestNote && <span className="text-[11px] font-normal text-muted-foreground sm:hidden">{lowestNote}</span>}
      </span>
      <span className="order-last col-span-3 flex flex-col gap-1 sm:order-none sm:col-span-1">
        {counts ? (
          <RateBar rate={counts.validation_rate} />
        ) : (
          <span className="text-xs text-muted-foreground">No claims could be graded</span>
        )}
        {lowestNote && (
          <span className="hidden text-[11px] leading-none text-muted-foreground sm:block">{lowestNote}</span>
        )}
      </span>
      <span className="text-sm">
        {counts ? (
          <RateWithCounts {...claimRate(counts)} />
        ) : (
          <span className="font-medium text-foreground" aria-label="No validation rate">
            —
          </span>
        )}
      </span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
    </Link>
  );
}

const WEEK_GRID =
  "sm:grid-cols-[minmax(5rem,1fr)_4rem_4rem_minmax(10rem,1.5fr)_minmax(8rem,1fr)_1rem] items-center gap-x-4";

function WeekList({ weeks }: { weeks: SeasonWeek[] }) {
  return (
    <section aria-labelledby="weeks-heading" className={cn(SECTION_RULE, "min-w-0 space-y-2")}>
      <div>
        <h3 id="weeks-heading" className="text-base font-semibold text-foreground">
          Weeks
        </h3>
        <p className="text-xs text-muted-foreground">
          Select a week to see its games. Claim validation covers all areas.
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div
          className={cn(WEEK_GRID, "hidden border-b border-border bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground sm:grid")}
          aria-hidden
        >
          <span>Week</span>
          <span className="text-right">Finals</span>
          <span className="text-right">Graded</span>
          <span>Claim validation</span>
          <span>Winner picks</span>
          <span />
        </div>
        <ul>
          {weeks.map((week) => (
            <WeekRow key={weekKey(weekRef(week))} week={week} />
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Colour cue for each evidence source on Overview; the label and count beside it carry the meaning. */
const COVERAGE_CUE: Record<EvidenceSource, string> = {
  saved_pregame: "border-l-primary",
  reconstructed: "border-l-level-moderate",
  unavailable: "border-l-muted-foreground/40",
};

function CoverageSource({ source, count }: { source: EvidenceSource; count: number }) {
  return (
    <div className={cn("border-l-2 pl-3", COVERAGE_CUE[source])}>
      <dt>
        <EvidenceLabel source={source} />
      </dt>
      <dd className="mt-1.5">
        <span className="text-lg font-semibold tabular-nums text-foreground">{count.toLocaleString()}</span>{" "}
        <span className="text-sm text-muted-foreground">{count === 1 ? "game" : "games"}</span>
        <p className="mt-0.5 text-xs text-muted-foreground">{EVIDENCE[source].meaning}</p>
      </dd>
    </div>
  );
}

function DataDetails({ data }: { data: SeasonResponse }) {
  const { summary } = data;
  const through = formatGameDate(data.through_date);
  return (
    <Details label="Data details" testId="data-details">
      <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
        <li>
          Read from the development API candidate, read-only. Reconstructed results were rebuilt after the games and
          are not a live track record.
        </li>
        <li>
          Claim validation is validated claims divided by the claims we could grade. Neutral/mixed claims count as
          graded; unavailable claims do not.
        </li>
        <li>
          Winner-pick accuracy is correct picks divided by correct plus missed picks. Ties, no-pick games and games
          with unavailable inputs add nothing.
        </li>
        <li>
          Season, area and week figures combine saved-pregame and reconstructed claims. The two sources are shown
          apart below.
        </li>
        <li>
          {summary.unavailable.toLocaleString()} final games had no usable inputs dated before game day and are not
          graded. Pending games are counted separately and are not part of any rate.
        </li>
      </ul>
      <ResultsBySource summary={summary} />
      <p className="text-xs text-muted-foreground">
        Figures as reported by the dev API{through ? `, through ${through}` : ""}.
      </p>
    </Details>
  );
}

function WeekValidation({ summary }: { summary: Summary }) {
  if (summary.graded === 0) {
    const pending = pendingText(summary);
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium text-foreground" aria-label="No validation rate">
          —
        </span>
        <span className="text-xs text-muted-foreground">
          {pending ?? (summary.unavailable > 0 ? "Pregame inputs unavailable" : "Nothing graded")}
        </span>
      </span>
    );
  }
  return <RateWithCounts {...claimRate(summary.claims)} />;
}

function WeekPicks({ summary }: { summary: Summary }) {
  const { correct, decided, accuracy } = summary.picks;
  if (decided === 0) {
    return (
      <span className="font-medium text-foreground" aria-label="No decided picks">
        —
      </span>
    );
  }
  return <RateWithCounts rate={accuracy} numerator={correct} denominator={decided} />;
}

function MobileLabel({ children }: { children: ReactNode }) {
  return <span className="mr-1 text-xs text-muted-foreground sm:hidden">{children}</span>;
}

function WeekRow({ week }: { week: SeasonWeek }) {
  const ref = weekRef(week);
  const key = weekKey(ref);
  const { summary } = week;
  const pending = pendingText(summary);
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={previewHref({ week: ref })}
        data-testid={`week-row-${key}`}
        className={cn(
          WEEK_GRID,
          "relative flex flex-wrap gap-y-1 px-4 py-3 pr-9 hover:bg-muted/40 sm:grid sm:pr-4",
          LINK_FOCUS,
        )}
      >
        <span className="flex w-full flex-col text-sm font-medium text-foreground sm:w-auto">
          {ref.label}
          {pending && summary.graded > 0 && (
            <span className="text-[11px] font-normal text-muted-foreground">{pending}</span>
          )}
        </span>
        <span className="text-sm tabular-nums text-foreground sm:text-right">
          <MobileLabel>Finals</MobileLabel>
          {summary.finals}
        </span>
        <span className="text-sm tabular-nums text-foreground sm:text-right">
          <MobileLabel>Graded</MobileLabel>
          {summary.graded}
        </span>
        <span className="w-full text-sm sm:w-auto" data-testid={`week-validation-${key}`}>
          <MobileLabel>Claims</MobileLabel>
          <WeekValidation summary={summary} />
        </span>
        <span className="w-full text-sm sm:w-auto" data-testid={`week-picks-${key}`}>
          <MobileLabel>Picks</MobileLabel>
          <WeekPicks summary={summary} />
        </span>
        <ChevronRight
          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground sm:static sm:translate-y-0"
          aria-hidden
        />
      </Link>
    </li>
  );
}

// ---------- 2. Week detail ----------

function WeekScope({ week, area }: { week: WeekRef; area: string | null }) {
  const query = useWeekDetail(week);
  return (
    <>
      <Breadcrumb week={week} area={area} />
      {query.isLoading ? (
        <Notice title={`Loading ${week.label}…`} />
      ) : query.error || !query.data ? (
        <LoadError
          error={query.error}
          subject={week.label}
          notFound={{ title: "Week not found.", detail: "Return to the season to choose a week." }}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <WeekDetail data={query.data} week={week} area={area} />
      )}
    </>
  );
}

function WeekDetail({ data, week, area }: { data: WeekResponse; week: WeekRef; area: string | null }) {
  const { summary, games } = data;
  const nothingGraded = summary.graded === 0;
  const areaCounts = area ? findArea(summary.areas, area) : null;
  const pending = pendingText(summary);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{week.label} results</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Figure label="Finals" value={String(summary.finals)} />
            <Figure
              label="Games graded"
              value={String(summary.graded)}
              detail={`${formatFraction(shareOf(summary.graded, summary.finals))} of finals`}
            />
            <div data-testid="week-overall">
              <Figure
                label="Overall claim validation"
                value={formatFraction(summary.claims.validation_rate)}
                detail={
                  nothingGraded
                    ? "Nothing to grade"
                    : `${summary.claims.validated.toLocaleString()} of ${summary.claims.eligible.toLocaleString()} eligible claims · all areas`
                }
              />
            </div>
            <Figure
              label="Winner-pick accuracy"
              value={formatFraction(summary.picks.accuracy)}
              detail={`${summary.picks.correct} correct of ${summary.picks.decided} decided picks`}
            />
          </div>
          {pending && (
            <p className="text-xs text-muted-foreground" data-testid="week-pending">
              {pending}. Pending games are not counted as graded, unavailable or decided.
            </p>
          )}
          <SavedPregameNote count={savedPregameEligible(summary)} />
          {area && (
            <div className="space-y-2 border-t border-border pt-4" data-testid="week-area">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <Figure
                  label={`${area} claim validation`}
                  value={formatFraction(areaCounts?.validation_rate)}
                  detail={
                    areaCounts && areaCounts.eligible > 0
                      ? `${areaCounts.validated.toLocaleString()} of ${areaCounts.eligible.toLocaleString()} eligible claims · this area only`
                      : "No eligible claims"
                  }
                />
                <Link
                  to={previewHref({ week })}
                  className={cn(
                    "inline-flex min-h-[44px] items-center rounded-sm text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-primary",
                    LINK_FOCUS,
                  )}
                >
                  Show all areas
                </Link>
              </div>
              <SavedPregameNote count={savedPregameEligible(summary, area)} />
            </div>
          )}
        </CardContent>
      </Card>

      {summary.finals > 0 && summary.unavailable === summary.finals && (
        <Card data-testid="week-unavailable">
          <CardContent className="space-y-2 p-6">
            <EvidenceLabel source="unavailable" />
            <p className="text-sm text-muted-foreground">
              None of this week's {summary.finals} final games had usable inputs dated before game day, so GameLens has
              no pregame analysis to grade. The games are listed below with their final scores.
            </p>
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="matchups-heading" className="space-y-2">
        <div>
          <h3 id="matchups-heading" className="text-base font-semibold text-foreground">
            Matchups
          </h3>
          <p className="text-xs text-muted-foreground">
            Every game this week. Pick result and claim validation are separate measures.
            {area && ` Each game shows its all-areas result and its ${area} result.`}
          </p>
        </div>
        {games.length === 0 ? (
          <Notice title="No games reported for this week." />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div
              className={cn(GAME_GRID, "hidden border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground md:grid")}
              aria-hidden
            >
              <span>Score</span>
              <span>Evidence</span>
              <span>Winner pick</span>
              <span>Claims validated</span>
              <span />
            </div>
            <ul>
              {games.map((game) => (
                <GameRow key={game.game_id} game={game} area={area} />
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

const GAME_GRID =
  "md:grid-cols-[minmax(11rem,1.4fr)_minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(10rem,1.2fr)_1rem] items-center gap-x-4";

function isPending(game: ReportGame): boolean {
  return game.report_status === "pending_final" || game.report_status === "pending_grading";
}

function ScoreLine({ game }: { game: ReportGame }) {
  const { away_score: away, home_score: home, actual_winner: winner } = game;
  return (
    <span className={cn("tabular-nums", isPending(game) ? "text-muted-foreground" : "text-foreground")}>
      <span className={cn(winner === game.away_team && "font-semibold")}>
        {game.away_team} {away ?? "—"}
      </span>
      <span className="mx-1.5 text-muted-foreground">at</span>
      <span className={cn(winner === game.home_team && "font-semibold")}>
        {game.home_team} {home ?? "—"}
      </span>
      {game.game_status === "Final/OT" && <span className="ml-1.5 text-xs text-muted-foreground">OT</span>}
    </span>
  );
}

function CountsWithRate({ counts }: { counts: ClaimCounts | null }) {
  if (!counts || counts.eligible === 0) return <span className="text-xs text-muted-foreground">No eligible claims</span>;
  return (
    <span className="tabular-nums">
      <span className="font-medium text-foreground">
        {counts.validated}/{counts.eligible}
      </span>{" "}
      <span className="text-xs text-muted-foreground">{formatFraction(counts.validation_rate)}</span>
    </span>
  );
}

/** A game's all-areas result and, when an area is in view, that area's result, each labelled. */
function ClaimsCell({ game, area }: { game: ReportGame; area: string | null }) {
  if (isPending(game)) return <PendingLabel status={game.report_status} />;
  if (!game.graded) {
    return (
      <span className="text-sm text-muted-foreground" aria-label="No claims graded">
        —
      </span>
    );
  }
  if (!area) {
    return (
      <span className="text-sm">
        <CountsWithRate counts={game.claim_counts} />
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1 text-sm">
      <span data-testid="game-overall-result">
        <span className="block text-[11px] text-muted-foreground">All areas</span>
        <CountsWithRate counts={game.claim_counts} />
      </span>
      <span data-testid="game-area-result">
        <span className="block text-[11px] text-muted-foreground">{area}</span>
        <CountsWithRate counts={findArea(game.areas, area)} />
      </span>
    </span>
  );
}

function GameRow({ game, area }: { game: ReportGame; area: string | null }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={previewHref({ gameId: game.game_id, area })}
        data-testid={`game-row-${game.game_id}`}
        data-report-status={game.report_status}
        className={cn(
          GAME_GRID,
          "relative grid grid-cols-2 gap-y-2 px-4 py-3 pr-9 hover:bg-muted/40 md:pr-4",
          game.evidence_source === "saved_pregame" && !isPending(game) && "bg-primary/5",
          LINK_FOCUS,
        )}
      >
        <span className="col-span-2 flex flex-col md:col-span-1">
          <span className="text-sm">
            <ScoreLine game={game} />
          </span>
          <span className="text-xs text-muted-foreground">{formatGameDate(game.game_date)}</span>
        </span>
        <span className="col-span-2 md:col-span-1">
          <EvidenceLabel source={game.evidence_source} />
        </span>
        <span>
          <span className="mb-0.5 block text-[11px] text-muted-foreground md:hidden">Winner pick</span>
          <PickLabel game={game} />
        </span>
        <span>
          <span className="mb-0.5 block text-[11px] text-muted-foreground md:hidden">Claims validated</span>
          <ClaimsCell game={game} area={area} />
        </span>
        <ChevronRight
          className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground md:static md:translate-y-0"
          aria-hidden
        />
      </Link>
    </li>
  );
}

// ---------- 3. Game detail ----------

function GameScope({ gameId, area }: { gameId: string; area: string | null }) {
  const query = useGameDetail(gameId);
  if (query.isLoading) return <Notice title="Loading game…" />;
  if (query.error || !query.data) {
    return (
      <LoadError
        error={query.error}
        subject="this game"
        notFound={{ title: "Game not found.", detail: "Return to the season and choose a week to see its games." }}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  const { game } = query.data;
  return (
    <>
      <Breadcrumb week={weekRef(game)} game={game} area={area} />
      <GameDetail game={game} area={area} />
    </>
  );
}

/** The result as the server recorded it; the winner is never worked out from the score here. */
function resultSentence(game: ReportGame): string {
  const { away_score: away, home_score: home } = game;
  if (!game.is_final) return "Not final yet";
  if (away === null || home === null) return "Final score unavailable";
  if (game.actual_winner) {
    return `${teamName(game.actual_winner)} won ${Math.max(away, home)}–${Math.min(away, home)}`;
  }
  return away === home ? `Tied ${away}–${home}` : `Final ${away}–${home}`;
}

function CaptureDetails({ capture }: { capture: GameCapture }) {
  const captured = formatCaptureTime(capture.captured_at);
  const kickoff = formatCaptureTime(capture.scheduled_kickoff);
  const versions = [
    ...(capture.model_version ? [`Model ${capture.model_version}`] : []),
    ...(capture.ruleset_version ? [`Ruleset ${capture.ruleset_version}`] : []),
  ];
  return (
    <dl
      className="grid gap-x-6 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm sm:grid-cols-2"
      data-testid="capture"
    >
      <div>
        <dt className="text-xs text-muted-foreground">Saved by GameLens (Eastern time)</dt>
        <dd className="tabular-nums text-foreground">{captured ?? "Capture time not stored"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Scheduled kickoff (Eastern time)</dt>
        <dd className="tabular-nums text-foreground">{kickoff ?? "Not stored"}</dd>
      </div>
      {versions.length > 0 && <div className="text-xs text-muted-foreground sm:col-span-2">{versions.join(" · ")}</div>}
    </dl>
  );
}

function GameDetail({ game, area }: { game: ReportGameDetail; area: string | null }) {
  const counts = game.claim_counts;
  const outcome = game.pick_outcome;
  const inputsUnavailable = game.evidence_source === "unavailable" || game.report_status === "unavailable";
  const pending = PENDING[game.report_status];
  const date = formatGameDate(game.game_date);
  return (
    <div className="space-y-6">
      <Link
        to={previewHref({ week: weekRef(game), area })}
        className={cn(
          "inline-flex min-h-[44px] items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground",
          LINK_FOCUS,
        )}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden />
        Back to {game.week_label}
      </Link>

      <header className="space-y-2">
        <h3 className="text-xl font-semibold tracking-tight text-foreground">
          {teamName(game.away_team)} at {teamName(game.home_team)}
        </h3>
        <p className={cn("text-sm", pending ? "text-muted-foreground" : "text-foreground")} data-testid="game-result">
          {resultSentence(game)}
          <span className="text-muted-foreground">
            {game.game_status && ` · ${game.game_status}`}
            {date && ` · ${date}`}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <EvidenceLabel source={game.evidence_source} />
          <span className="text-xs text-muted-foreground">{EVIDENCE[game.evidence_source].meaning}</span>
        </div>
      </header>

      {game.capture && <CaptureDetails capture={game.capture} />}

      {inputsUnavailable ? (
        <Notice
          title="Pregame inputs unavailable."
          detail="GameLens had no usable inputs dated before this game, so there is no pick and no claims to grade. This is different from an explicit no pick."
        />
      ) : (
        <>
          {pending && (
            <Card data-testid="game-pending">
              <CardContent className="space-y-1 p-6 text-muted-foreground">
                <PendingLabel status={game.report_status} />
                <p className="text-sm">
                  {pending.meaning} Nothing here is counted as validated, missed, unavailable or decided yet.
                </p>
              </CardContent>
            </Card>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <Card data-testid="pick-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Winner pick</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-lg font-semibold text-foreground">
                  {game.picked_team ? `Picked ${teamName(game.picked_team)}` : PICK[outcome]?.label ?? "Not available"}
                </div>
                {game.picked_team && <PickLabel game={game} showTeam={false} />}
                {outcome === "no_pick" && (
                  <p className="text-xs text-muted-foreground">
                    GameLens explicitly made no pick. This game adds nothing to pick accuracy.
                  </p>
                )}
                {outcome === "undecided" && (
                  <p className="text-xs text-muted-foreground">The game ended tied, so it adds nothing to pick accuracy.</p>
                )}
                <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Profile strength</dt>
                    <dd className="text-foreground">{game.profile_strength_label ?? "Not available"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Outcome confidence</dt>
                    <dd className="text-foreground">{game.outcome_confidence_label ?? "Not available"}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            {game.graded && <AreaResults game={game} selected={area} />}
          </div>

          {game.graded && (
            <Card data-testid="claims-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Claim outcomes, all areas</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-lg font-semibold text-foreground">
                  {counts.validated} of {counts.eligible} claims validated{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({formatFraction(counts.validation_rate)})
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm sm:grid-cols-4">
                  <OutcomeCount grade="validated" count={counts.validated} />
                  <OutcomeCount grade="not_validated" count={counts.not_validated} />
                  <OutcomeCount grade="neutral_mixed" count={counts.neutral_mixed} />
                  <OutcomeCount grade="unavailable" count={counts.unavailable} />
                </dl>
              </CardContent>
            </Card>
          )}

          {game.claims.length > 0 && <ClaimList game={game} />}
        </>
      )}
    </div>
  );
}

const GRADE: Record<ClaimGrade, { label: string; icon: LucideIcon; tone: string }> = {
  validated: { label: "Validated", icon: Check, tone: "text-[hsl(var(--success))]" },
  not_validated: { label: "Missed", icon: X, tone: "text-destructive" },
  neutral_mixed: { label: "Neutral / mixed", icon: Equal, tone: "text-foreground" },
  unavailable: { label: "Unavailable", icon: Ban, tone: "text-muted-foreground" },
};

function GradeLabel({ grade }: { grade: ClaimGrade }) {
  const { label, icon: Icon, tone } = GRADE[grade];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs font-medium", tone)}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  );
}

function OutcomeCount({ grade, count, share }: { grade: ClaimGrade; count: number; share?: string }) {
  return (
    <div data-testid={`outcome-${grade}`}>
      <dt>
        <GradeLabel grade={grade} />
      </dt>
      <dd>
        <span className="block text-lg font-semibold tabular-nums text-foreground">{count.toLocaleString()}</span>
        {share && <span className="block text-xs tabular-nums text-muted-foreground">{share}</span>}
      </dd>
    </div>
  );
}

function AreaResults({ game, selected }: { game: ReportGame; selected: string | null }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Football areas</CardTitle>
        <CardDescription className="text-xs">Validated claims out of eligible claims in each area.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {orderAreas(game.areas).map(({ area, validated, eligible, validation_rate }) => (
            <li key={area} data-testid={`area-${area}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
              <span className="flex flex-wrap items-center gap-x-2 text-sm text-foreground">
                <span className={cn(area === selected && "font-semibold")}>{area}</span>
                {area === selected && (
                  <span className="rounded-full border border-border px-1.5 text-[11px] text-muted-foreground">
                    Selected area
                  </span>
                )}
              </span>
              <span className="text-sm font-medium tabular-nums text-foreground">
                {validated}/{eligible}{" "}
                <span className="text-xs font-normal text-muted-foreground">{formatFraction(validation_rate)}</span>
              </span>
              <span className="col-span-2">
                <RateBar rate={validation_rate} />
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The game's stored claims grouped under their area, areas in the game's own order. */
function groupClaimsByArea(game: ReportGameDetail): Array<{ area: string; claims: GameClaim[] }> {
  const names = [...new Set([...orderAreas(game.areas).map(({ area }) => area), ...game.claims.map((c) => c.core_area)])];
  return names
    .map((area) => ({ area, claims: game.claims.filter((claim) => claim.core_area === area) }))
    .filter(({ claims }) => claims.length > 0);
}

function ClaimList({ game }: { game: ReportGameDetail }) {
  return (
    <Details label={`View supporting claims (${game.claims.length})`} testId="supporting-claims">
      {groupClaimsByArea(game).map(({ area, claims }) => (
        <section key={area} aria-label={`${area} claims`}>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{area}</h4>
          <ul className="mt-2 divide-y divide-border">
            {claims.map((claim) => (
              <li key={claim.claim_id} className="flex items-start justify-between gap-4 py-2">
                {claim.claim_text ? (
                  <span className="text-sm text-foreground">{claim.claim_text}</span>
                ) : (
                  <span className="text-sm italic text-muted-foreground">Claim text not stored</span>
                )}
                <GradeLabel grade={claim.grade} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Details>
  );
}
