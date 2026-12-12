import { type ReactNode } from "react";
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
  shareOf,
  weekFromParams,
  weekKey,
  weekRef,
  type AreaWeekResult,
  type WeekRef,
} from "@/lib/claim-health-preview";
import {
  coverageNote,
  formatChange,
  outcomeBreakdown,
  outcomeMovementSummary,
  validationTrend,
  weekRangeLabel,
  type AreaTrend,
  type ChangeDirection,
  type WindowRate,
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
        <SeasonOverview data={data} area={area} />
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
          detail={`${claims.validated.toLocaleString()} of ${claims.eligible.toLocaleString()} eligible claims`}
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

// ---------- 1. Season overview ----------

function SeasonOverview({ data, area }: { data: SeasonResponse; area: string | null }) {
  return (
    <div className="space-y-6">
      <PickRecord summary={data.summary} />
      <ValidationTrendSection weeks={data.weeks} />
      <AreaComparison summary={data.summary} weeks={data.weeks} selected={area} />
      <WeekList weeks={data.weeks} />
      <DataDetails data={data} />
    </div>
  );
}

function PickRecord({ summary }: { summary: Summary }) {
  const { picks, by_evidence: split, claims_by_pick: held } = summary;
  const reconstructedPicks = split.reconstructed.picks.decided;
  const sourceNote =
    picks.decided > 0 && reconstructedPicks === picks.decided
      ? `All ${picks.decided.toLocaleString()} decided picks were reconstructed.`
      : `${reconstructedPicks.toLocaleString()} reconstructed and ${split.saved_pregame.picks.decided.toLocaleString()} saved-pregame decided picks.`;
  const pending = pendingText(summary);
  return (
    <Card data-testid="pick-record">
      <CardContent className="p-0">
        <div className="space-y-2.5 p-4 sm:space-y-3 sm:p-6">
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Winner-pick accuracy</h3>
            <div className="mt-1 text-4xl font-semibold tabular-nums text-foreground">
              {formatFraction(picks.accuracy)}
            </div>
            <p className="mt-1 text-sm text-foreground">
              {picks.correct.toLocaleString()} correct of {picks.decided.toLocaleString()} decided picks
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{sourceNote}</p>
          </div>
          <p className="border-t border-border pt-2.5 text-xs text-muted-foreground sm:pt-3 sm:text-sm" data-testid="coverage-line">
            {summary.graded.toLocaleString()} of {summary.finals.toLocaleString()} finals graded ·{" "}
            {split.reconstructed.graded.toLocaleString()} reconstructed · {split.saved_pregame.graded.toLocaleString()}{" "}
            saved pregame
            {pending && <span data-testid="coverage-pending"> · {pending}</span>}
          </p>
        </div>
        <Details label="Pick details" testId="pick-details" className="rounded-t-none border-x-0 border-b-0">
          <p className="text-sm text-muted-foreground">
            An observed relationship, not a cause: how often eligible claims were validated in games where the winner
            pick was correct, against games where it missed.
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
      </CardContent>
    </Card>
  );
}

const TREND_GRID = "sm:grid-cols-[minmax(11rem,1.4fr)_1fr_1fr_minmax(7rem,auto)]";
const DIRECTION_LABEL: Record<ChangeDirection, string> = { up: "Up", down: "Down", flat: "No change" };

/** Latest four closed regular-season weeks against the four before them, per area. */
function ValidationTrendSection({ weeks }: { weeks: SeasonWeek[] }) {
  const trend = validationTrend(weeks);
  return (
    <section aria-labelledby="trend-heading" className="space-y-2" data-testid="validation-trend">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id="trend-heading" className="text-base font-semibold text-foreground">
          Claim validation trend
        </h3>
        {trend.status === "ready" && (
          <p className="text-xs text-muted-foreground" data-testid="trend-ranges">
            {weekRangeLabel(trend.earlier)} → {weekRangeLabel(trend.latest)}
          </p>
        )}
      </div>
      {trend.status === "unavailable" ? (
        <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground" data-testid="trend-empty">
          {trend.needed
            ? `Not enough closed weeks to compare yet: ${weekRangeLabel(trend.needed)} must all be reported with every final game accounted for.`
            : "Not enough closed weeks to compare yet: eight consecutive regular-season weeks are needed."}
        </p>
      ) : (
        <>
          <ul className="overflow-hidden rounded-lg border border-border bg-card">
            {trend.areas.map((entry) => (
              <TrendRow
                key={entry.area}
                entry={entry}
                earlierLabel={weekRangeLabel(trend.earlier)}
                latestLabel={weekRangeLabel(trend.latest)}
              />
            ))}
          </ul>
          <p className="text-xs text-muted-foreground" data-testid="trend-note">
            Validated claims of eligible claims, summed across each four-week range. The latest week stays out until
            the next week appears and its final games are accounted for. {coverageNote(trend.earlier)}{" "}
            {coverageNote(trend.latest)} A change describes these ranges only.
          </p>
        </>
      )}
    </section>
  );
}

function TrendRow({ entry, earlierLabel, latestLabel }: { entry: AreaTrend; earlierLabel: string; latestLabel: string }) {
  const change = formatChange(entry.changePoints);
  const movementSummary = outcomeMovementSummary(entry);
  return (
    <li
      data-testid={`trend-row-${areaSlug(entry.area)}`}
      className={cn(
        TREND_GRID,
        "grid grid-cols-2 items-center gap-x-4 gap-y-1.5 border-b border-border px-4 py-2.5 last:border-b-0 sm:py-3",
      )}
    >
      <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 sm:col-span-1">
        <Link
          to={previewHref({ area: entry.area })}
          className={cn("text-sm font-medium text-foreground underline-offset-4 hover:underline", LINK_FOCUS)}
        >
          {entry.area}
        </Link>
        {entry.largestDrop && (
          <span className="rounded-full border border-border px-1.5 text-[11px] text-muted-foreground">Largest drop</span>
        )}
      </span>
      <TrendWindowRate label={earlierLabel} window={entry.earlier} />
      <TrendWindowRate label={latestLabel} window={entry.latest} />
      <span
        className="col-span-2 flex items-baseline gap-1.5 text-sm tabular-nums sm:col-span-1 sm:justify-end"
        data-testid="trend-change"
      >
        <span className={cn("text-foreground", entry.largestDrop ? "font-semibold" : "font-medium")}>{change.text}</span>
        {change.direction && <span className="text-xs text-muted-foreground">{DIRECTION_LABEL[change.direction]}</span>}
      </span>
      <details className="col-span-2 min-w-0 sm:col-span-4">
        <summary className={cn("w-fit cursor-pointer rounded-sm text-xs text-muted-foreground underline-offset-4 hover:underline", LINK_FOCUS)}>
          What changed?<span className="sr-only"> {entry.area}</span>
        </summary>
        <div className="mt-2 space-y-2 border-t border-border pt-2">
          {movementSummary && <p className="text-xs text-muted-foreground">{movementSummary}</p>}
          <p className="text-xs text-muted-foreground">All three outcomes use the same eligible claims denominator.</p>
          {outcomeBreakdown(entry).map((outcome) => {
            const movement = formatChange(outcome.changePoints);
            return (
              <div key={outcome.key} className={cn(TREND_GRID, "grid grid-cols-2 items-baseline gap-x-4 gap-y-1 text-sm")} data-testid={`trend-outcome-${outcome.key}`}>
                <span className="col-span-2 font-medium sm:col-span-1">{outcome.label}</span>
                <span>
                  <span className="block text-[11px] text-muted-foreground">{earlierLabel}</span>
                  {outcome.earlierRate === null ? "—" : <RateWithCounts rate={outcome.earlierRate} numerator={outcome.earlierCount} denominator={entry.earlier.eligible} />}
                </span>
                <span>
                  <span className="block text-[11px] text-muted-foreground">{latestLabel}</span>
                  {outcome.latestRate === null ? "—" : <RateWithCounts rate={outcome.latestRate} numerator={outcome.latestCount} denominator={entry.latest.eligible} />}
                </span>
                <span className="col-span-2 flex items-baseline gap-1.5 tabular-nums sm:col-span-1 sm:justify-end">
                  {movement.text}
                  {movement.direction && <span className="text-xs text-muted-foreground">{DIRECTION_LABEL[movement.direction]}</span>}
                </span>
              </div>
            );
          })}
        </div>
      </details>
    </li>
  );
}

function TrendWindowRate({ label, window }: { label: string; window: WindowRate }) {
  return (
    <span className="text-sm">
      <span className="block text-[11px] text-muted-foreground">{label}</span>
      <RateWithCounts rate={window.rate} numerator={window.validated} denominator={window.eligible} />
    </span>
  );
}

const AREA_GRID = "sm:grid-cols-[minmax(13rem,1.2fr)_minmax(6rem,2fr)_auto]";

function AreaComparison({
  summary,
  weeks,
  selected,
}: {
  summary: Summary;
  weeks: SeasonWeek[];
  selected: string | null;
}) {
  const ranked = rankAreas(summary.areas);
  return (
    <section aria-labelledby="areas-heading" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id="areas-heading" className="text-base font-semibold text-foreground">
          Football areas
        </h3>
        <p className="text-xs text-muted-foreground">Claims validated · lowest rate first</p>
      </div>
      {ranked.length === 0 ? (
        <Notice title="No eligible claims yet." detail="No football area has a validation rate to show." />
      ) : (
        <ul className="overflow-hidden rounded-lg border border-border bg-card">
          {ranked.map((counts) => {
            const { area } = counts;
            const isSelected = area === selected;
            return (
              <li key={area} className="border-b border-border last:border-b-0">
                <Link
                  to={previewHref({ area: isSelected ? null : area })}
                  aria-expanded={isSelected}
                  data-testid={`area-row-${areaSlug(area)}`}
                  className={cn(
                    AREA_GRID,
                    "grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-2.5 hover:bg-muted/40 sm:py-3",
                    isSelected && "bg-muted/40",
                    LINK_FOCUS,
                  )}
                >
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-foreground">
                    {area}
                    {isSelected && (
                      <span className="rounded-full border border-border px-1.5 text-[11px] font-normal text-muted-foreground">
                        Selected
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-2 tabular-nums sm:order-3">
                    <span className="text-base font-semibold text-foreground sm:w-14 sm:text-right">
                      {formatFraction(counts.validation_rate)}
                    </span>
                    <span className="text-xs text-muted-foreground sm:w-20 sm:text-right">
                      {counts.validated.toLocaleString()}/{counts.eligible.toLocaleString()}
                    </span>
                    <ChevronDown
                      className={cn("h-4 w-4 text-muted-foreground transition-transform", isSelected && "rotate-180")}
                      aria-hidden
                    />
                  </span>
                  <span className="col-span-2 sm:order-2 sm:col-span-1">
                    <RateBar rate={counts.validation_rate} />
                  </span>
                </Link>
                {isSelected && <AreaDetail counts={counts} summary={summary} weeks={weeks} />}
              </li>
            );
          })}
        </ul>
      )}
      <SavedPregameNote count={savedPregameEligible(summary)}>
        Select an area to see what happened. Rates are validated claims of eligible claims, ranked by rate only; a low
        rank alone does not establish statistical significance or call for a model change.
      </SavedPregameNote>
    </section>
  );
}

function AreaDetail({ counts, summary, weeks }: { counts: AreaCounts; summary: Summary; weeks: SeasonWeek[] }) {
  const { area } = counts;
  const { lowest, gradedWeeks } = lowestWeekCount(weeks, area);
  const share = (count: number) => `${formatFraction(shareOf(count, counts.eligible))} of eligible`;
  return (
    <div
      role="region"
      aria-label={`${area} detail`}
      data-testid="area-detail"
      className="space-y-4 border-t border-border bg-muted/20 px-4 py-4"
    >
      <dl className="grid grid-cols-3 gap-3">
        <OutcomeCount grade="validated" count={counts.validated} share={share(counts.validated)} />
        <OutcomeCount grade="not_validated" count={counts.not_validated} share={share(counts.not_validated)} />
        <OutcomeCount grade="neutral_mixed" count={counts.neutral_mixed} share={share(counts.neutral_mixed)} />
      </dl>
      <div className="space-y-0.5">
        <p className="text-sm text-foreground" data-testid="area-lowest-weeks">
          Lowest-rated area in {lowest} of {gradedWeeks} graded weeks.
        </p>
        <SavedPregameNote count={savedPregameEligible(summary, area)} />
      </div>
      <div className="space-y-1.5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{area} by week</h4>
        <ul className="overflow-hidden rounded-md border border-border bg-card">
          {areaByWeek(weeks, area).map((result) => (
            <li key={weekKey(weekRef(result.week))} className="border-b border-border last:border-b-0">
              <AreaWeekRow area={area} result={result} />
            </li>
          ))}
        </ul>
      </div>
    </div>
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
          <span className="text-xs text-muted-foreground">No eligible claims</span>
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
    <section aria-labelledby="weeks-heading" className="space-y-2">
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
          className={cn(WEEK_GRID, "hidden border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground sm:grid")}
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

function CoverageSource({ source, count }: { source: EvidenceSource; count: number }) {
  return (
    <div>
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
  const split = summary.by_evidence;
  const through = formatGameDate(data.through_date);
  return (
    <Details label="Data details" testId="data-details">
      <dl className="grid gap-3 sm:grid-cols-3">
        <CoverageSource source="saved_pregame" count={split.saved_pregame.games} />
        <CoverageSource source="reconstructed" count={split.reconstructed.games} />
        <CoverageSource source="unavailable" count={split.unavailable.games} />
      </dl>
      <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
        <li>
          Read from the development API candidate, read-only. Reconstructed results were rebuilt after the games and
          are not a live track record.
        </li>
        <li>
          Claim validation is validated claims divided by eligible claims. Neutral/mixed claims are eligible;
          unavailable claims are not.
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
