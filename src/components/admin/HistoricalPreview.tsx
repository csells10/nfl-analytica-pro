import { type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Ban,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Equal,
  History,
  Minus,
  X,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useMe } from "@/lib/admin-api";
import { formatGameDate } from "@/lib/game-display";
import { getKnownTeam } from "@/lib/nfl-teams";
import { cn } from "@/lib/utils";
import {
  EXPECTED_TOTALS,
  areaBreakdown,
  countClaims,
  findGame,
  formatRate,
  parsePreviewExport,
  pickOutcome,
  previewHref,
  reconcileExport,
  splitBySource,
  summarizeGames,
  summarizeWeeks,
  type ClaimGrade,
  type EvidenceSource,
  type GroupSummary,
  type PickOutcome,
  type PreviewClaim,
  type PreviewExport,
  type PreviewGame,
  type Reconciliation,
  type WeekSummary,
} from "@/lib/claim-health-preview";

const LINK_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

async function loadPreviewExport(): Promise<PreviewExport | null> {
  const module = await import("@/data/claim-health-games-2026.json");
  return parsePreviewExport(module.default as unknown);
}

function usePreviewExport() {
  return useQuery({
    queryKey: ["admin-claim-health-preview", "2026"],
    queryFn: loadPreviewExport,
    staleTime: Infinity,
    retry: false,
    // A bundled file: keep it out of the persisted browser cache.
    meta: { persist: false },
  });
}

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
  return <PreviewReport />;
}

function PreviewReport() {
  const { data, isLoading, isError } = usePreviewExport();
  if (isLoading) return <Notice title="Loading 2026 historical preview…" />;
  if (isError || !data) {
    return (
      <Notice
        title="2026 historical preview unavailable."
        detail="The preview export could not be read in a supported shape."
      />
    );
  }
  const reconciliation = reconcileExport(data);
  if (!reconciliation.ok) return <ReconciliationFailure result={reconciliation} />;
  return <PreviewLevels data={data} />;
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

function ReconciliationFailure({ result }: { result: Reconciliation }) {
  const rows: Array<[string, number, number]> = [
    ["Final games", result.finals, EXPECTED_TOTALS.finals],
    ["Graded games", result.graded, EXPECTED_TOTALS.graded],
    ["Claim rows", result.claims, EXPECTED_TOTALS.claims],
    ["Repeated game IDs", result.duplicateGameIds, 0],
  ];
  return (
    <Card>
      <CardContent className="space-y-3 p-6">
        <div className="text-base font-medium text-foreground">Export does not reconcile.</div>
        <p className="text-sm text-muted-foreground">
          The preview export does not match the expected totals, so no figures are shown.
        </p>
        <ul className="space-y-1 text-sm text-muted-foreground">
          {rows.map(([label, found, expected]) => (
            <li key={label}>
              {label}: found <span className="tabular-nums text-foreground">{found.toLocaleString()}</span>, expected{" "}
              <span className="tabular-nums text-foreground">{expected.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ---------- Levels ----------

function PreviewLevels({ data }: { data: PreviewExport }) {
  const [searchParams] = useSearchParams();
  const weeks = summarizeWeeks(data);
  const gameId = searchParams.get("game");
  const game = findGame(data, gameId);
  const weekParam = Number(searchParams.get("week"));
  const week = weeks.find((w) => w.week === (game ? game.week : weekParam)) ?? null;

  return (
    <div className="space-y-6">
      <PreviewBanner data={data} />
      <Breadcrumb week={week} game={game} />
      {gameId && !game ? (
        <Notice title="Game not found in the preview export." detail="Choose a week to see its games." />
      ) : game ? (
        <GameDetail game={game} />
      ) : searchParams.get("week") && !week ? (
        <Notice title="Week not found in the preview export." detail="Return to the season to choose a week." />
      ) : week ? (
        <WeekDetail week={week} />
      ) : (
        <SeasonOverview data={data} weeks={weeks} />
      )}
    </div>
  );
}

function PreviewBanner({ data }: { data: PreviewExport }) {
  return (
    <section className="space-y-1" aria-label="Report scope">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{data.season} Season</h2>
        <span className="text-sm text-muted-foreground">Through {formatGameDate(data.through_date)}</span>
        <Badge variant="outline" className="border-dashed font-normal text-muted-foreground">
          Preview data
        </Badge>
      </div>
      <p className="max-w-3xl text-xs text-muted-foreground">
        Frozen development export, read-only. Reconstructed results were rebuilt after the games and are not a live
        track record.
      </p>
    </section>
  );
}

function Breadcrumb({ week, game }: { week: WeekSummary | null; game: PreviewGame | null }) {
  if (!week) return null;
  return (
    <nav aria-label="Preview levels" className="flex flex-wrap items-center gap-1 text-sm">
      <CrumbLink to={previewHref()}>Season</CrumbLink>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      {game ? (
        <>
          <CrumbLink to={previewHref({ week: week.week })}>{week.label}</CrumbLink>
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
};

function PickLabel({ game, showTeam = true }: { game: PreviewGame; showTeam?: boolean }) {
  const outcome = pickOutcome(game);
  const { label, icon: Icon, tone } = PICK[outcome];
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

/** Claim validation and pick accuracy for one evidence source, never blended. */
function SourceResults({ source, summary }: { source: "saved_pregame" | "reconstructed"; summary: GroupSummary }) {
  const { claims, picks } = summary;
  const notes = [
    `${picks.noPick.toLocaleString()} no-pick ${picks.noPick === 1 ? "game" : "games"}`,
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
          value={formatRate(claims.validated, claims.eligible)}
          detail={`${claims.validated.toLocaleString()} of ${claims.eligible.toLocaleString()} eligible claims`}
        />
        <Figure
          label="Pick accuracy"
          value={formatRate(picks.correct, picks.decided)}
          detail={`${picks.correct.toLocaleString()} of ${picks.decided.toLocaleString()} decided picks · ${notes.join(" · ")}`}
        />
      </CardContent>
    </Card>
  );
}

function ResultsBySource({ games }: { games: PreviewGame[] }) {
  const split = splitBySource(games);
  const hasSaved = split.savedPregame.finals > 0;
  const hasReconstructed = split.reconstructed.finals > 0;
  if (!hasSaved && !hasReconstructed) return null;
  return (
    <section aria-label="Results by evidence source" className="grid gap-4 md:grid-cols-2">
      {hasSaved && <SourceResults source="saved_pregame" summary={split.savedPregame} />}
      {hasReconstructed && <SourceResults source="reconstructed" summary={split.reconstructed} />}
    </section>
  );
}

// ---------- 1. Season overview ----------

function SeasonOverview({ data, weeks }: { data: PreviewExport; weeks: WeekSummary[] }) {
  const all = summarizeGames(data.games);
  const split = splitBySource(data.games);
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">How much of the season can be evaluated</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Figure
              label="Final games graded"
              value={`${all.graded.toLocaleString()} of ${all.finals.toLocaleString()}`}
              detail={`${formatRate(all.graded, all.finals)} of final games`}
            />
            <Figure label="Claims graded" value={all.claims.total.toLocaleString()} />
          </div>
          <dl className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
            <CoverageSource source="saved_pregame" count={split.savedPregame.finals} />
            <CoverageSource source="reconstructed" count={split.reconstructed.finals} />
            <CoverageSource source="unavailable" count={split.unavailable.finals} />
          </dl>
        </CardContent>
      </Card>

      <ResultsBySource games={data.games} />

      <section aria-labelledby="weeks-heading" className="space-y-2">
        <div>
          <h3 id="weeks-heading" className="text-base font-semibold text-foreground">
            Weeks
          </h3>
          <p className="text-xs text-muted-foreground">
            Select a week to see its games. Claim validation is from reconstructed games unless marked saved pregame.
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
            <span className="text-right">Claims</span>
            <span>Claim validation</span>
            <span />
          </div>
          <ul>
            {weeks.map((week) => (
              <WeekRow key={week.week} week={week} />
            ))}
          </ul>
        </div>
      </section>
    </div>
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

const WEEK_GRID =
  "sm:grid-cols-[minmax(5rem,1fr)_4rem_4rem_5rem_minmax(13rem,2fr)_1rem] items-center gap-x-4";

function RateWithCounts({ validated, eligible }: { validated: number; eligible: number }) {
  return (
    <span className="tabular-nums">
      <span className="font-medium text-foreground">{formatRate(validated, eligible)}</span>{" "}
      <span className="text-xs text-muted-foreground">
        {validated.toLocaleString()}/{eligible.toLocaleString()}
      </span>
    </span>
  );
}

function WeekValidation({ week }: { week: WeekSummary }) {
  const { savedPregame, reconstructed } = week.bySource;
  if (week.all.graded === 0) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium text-foreground" aria-label="No validation rate">
          —
        </span>
        <span className="text-xs text-muted-foreground">Pregame inputs unavailable</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-0.5">
      {reconstructed.graded > 0 && (
        <RateWithCounts validated={reconstructed.claims.validated} eligible={reconstructed.claims.eligible} />
      )}
      {savedPregame.graded > 0 && (
        <span className="text-xs text-primary">
          Saved pregame {formatRate(savedPregame.claims.validated, savedPregame.claims.eligible)}{" "}
          <span className="tabular-nums">
            {savedPregame.claims.validated}/{savedPregame.claims.eligible}
          </span>
        </span>
      )}
    </span>
  );
}

function MobileStat({ label, value }: { label: string; value: string }) {
  return (
    <span className="text-sm tabular-nums text-foreground sm:text-right">
      <span className="mr-1 text-xs text-muted-foreground sm:hidden">{label}</span>
      {value}
    </span>
  );
}

function WeekRow({ week }: { week: WeekSummary }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={previewHref({ week: week.week })}
        data-testid={`week-row-${week.week}`}
        className={cn(
          WEEK_GRID,
          "relative flex flex-wrap gap-y-1 px-4 py-3 pr-9 hover:bg-muted/40 sm:grid sm:pr-4",
          LINK_FOCUS,
        )}
      >
        <span className="w-full text-sm font-medium text-foreground sm:w-auto">{week.label}</span>
        <MobileStat label="Finals" value={String(week.all.finals)} />
        <MobileStat label="Graded" value={String(week.all.graded)} />
        <MobileStat label="Claims" value={week.all.claims.total.toLocaleString()} />
        <span className="w-full text-sm sm:w-auto">
          <WeekValidation week={week} />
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

function WeekDetail({ week }: { week: WeekSummary }) {
  const { all } = week;
  const { savedPregame, reconstructed } = week.bySource;
  const nothingGraded = all.graded === 0;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{week.label} coverage</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <Figure label="Finals" value={String(all.finals)} />
          <Figure label="Games graded" value={String(all.graded)} detail={`${formatRate(all.graded, all.finals)} of finals`} />
          <Figure label="Claims graded" value={all.claims.total.toLocaleString()} />
          {nothingGraded ? (
            <Figure label="Claim validation" value="—" detail="Nothing to grade" />
          ) : (
            <Figure
              label="Evidence"
              value={`${reconstructed.graded} + ${savedPregame.graded}`}
              detail={`${reconstructed.graded} reconstructed, ${savedPregame.graded} saved pregame. Results are shown separately below.`}
            />
          )}
        </CardContent>
      </Card>

      {nothingGraded ? (
        <Card data-testid="week-unavailable">
          <CardContent className="space-y-2 p-6">
            <EvidenceLabel source="unavailable" />
            <p className="text-sm text-muted-foreground">
              None of this week's {all.finals} final games had usable inputs dated before game day, so GameLens has no
              pregame analysis to grade. The games are listed below with their final scores.
            </p>
          </CardContent>
        </Card>
      ) : (
        <ResultsBySource games={week.games} />
      )}

      <section aria-labelledby="matchups-heading" className="space-y-2">
        <div>
          <h3 id="matchups-heading" className="text-base font-semibold text-foreground">
            Matchups
          </h3>
          <p className="text-xs text-muted-foreground">
            Every final this week. Pick result and claim validation are separate measures.
          </p>
        </div>
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div
            className={cn(GAME_GRID, "hidden border-b border-border px-4 py-2 text-xs font-medium text-muted-foreground md:grid")}
            aria-hidden
          >
            <span>Final score</span>
            <span>Evidence</span>
            <span>Winner pick</span>
            <span>Claims validated</span>
            <span />
          </div>
          <ul>
            {week.games.map((game) => (
              <GameRow key={game.game_id} game={game} />
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

const GAME_GRID =
  "md:grid-cols-[minmax(11rem,1.4fr)_minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(8rem,1fr)_1rem] items-center gap-x-4";

function ScoreLine({ game }: { game: PreviewGame }) {
  const { away_score: away, home_score: home } = game;
  const hasScore = away !== null && home !== null;
  const awayWon = hasScore && away > home;
  const homeWon = hasScore && home > away;
  return (
    <span className="tabular-nums text-foreground">
      <span className={cn(awayWon && "font-semibold")}>
        {game.away_team} {away ?? "—"}
      </span>
      <span className="mx-1.5 text-muted-foreground">at</span>
      <span className={cn(homeWon && "font-semibold")}>
        {game.home_team} {home ?? "—"}
      </span>
      {game.status === "Final/OT" && <span className="ml-1.5 text-xs text-muted-foreground">OT</span>}
    </span>
  );
}

function ClaimsCell({ game }: { game: PreviewGame }) {
  if (!game.graded) {
    return (
      <span className="text-sm text-muted-foreground" aria-label="No claims graded">
        —
      </span>
    );
  }
  const counts = countClaims(game.claims);
  return (
    <span className="text-sm tabular-nums">
      <span className="font-medium text-foreground">
        {counts.validated}/{counts.eligible}
      </span>{" "}
      <span className="text-xs text-muted-foreground">{formatRate(counts.validated, counts.eligible)}</span>
    </span>
  );
}

function GameRow({ game }: { game: PreviewGame }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={previewHref({ gameId: game.game_id })}
        data-testid={`game-row-${game.game_id}`}
        className={cn(
          GAME_GRID,
          "relative grid grid-cols-2 gap-y-2 px-4 py-3 pr-9 hover:bg-muted/40 md:pr-4",
          game.evidence_source === "saved_pregame" && "bg-primary/5",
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
          <ClaimsCell game={game} />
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

function resultSentence(game: PreviewGame): string {
  const { away_score: away, home_score: home } = game;
  if (away === null || home === null) return "Final score unavailable";
  if (away === home) return `Tied ${away}–${home}`;
  const awayWon = away > home;
  const winner = teamName(awayWon ? game.away_team : game.home_team);
  return `${winner} won ${Math.max(away, home)}–${Math.min(away, home)}`;
}

function GameDetail({ game }: { game: PreviewGame }) {
  const counts = countClaims(game.claims);
  const outcome = pickOutcome(game);
  const inputsUnavailable = game.evidence_source === "unavailable";
  return (
    <div className="space-y-6">
      <Link
        to={previewHref({ week: game.week })}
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
        <p className="text-sm text-foreground" data-testid="game-result">
          {resultSentence(game)}
          <span className="text-muted-foreground">
            {" "}
            · {game.status} · {formatGameDate(game.game_date)}
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <EvidenceLabel source={game.evidence_source} />
          <span className="text-xs text-muted-foreground">{EVIDENCE[game.evidence_source].meaning}</span>
        </div>
      </header>

      {inputsUnavailable ? (
        <Notice
          title="Pregame inputs unavailable."
          detail="GameLens had no usable inputs dated before this game, so there is no pick and no claims to grade. This is different from an explicit no pick."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card data-testid="pick-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Winner pick</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-lg font-semibold text-foreground">
                  {game.picked_team ? `Picked ${teamName(game.picked_team)}` : "No pick"}
                </div>
                {outcome !== "no_pick" && <PickLabel game={game} showTeam={false} />}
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

            <Card data-testid="claims-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Claim outcomes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-lg font-semibold text-foreground">
                  {counts.validated} of {counts.eligible} claims validated{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({formatRate(counts.validated, counts.eligible)})
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm sm:grid-cols-4">
                  <OutcomeCount grade="validated" count={counts.validated} />
                  <OutcomeCount grade="not_validated" count={counts.missed} />
                  <OutcomeCount grade="neutral_mixed" count={counts.neutralMixed} />
                  <OutcomeCount grade="unavailable" count={counts.unavailable} />
                </dl>
              </CardContent>
            </Card>
          </div>

          <AreaResults game={game} />
          <ClaimList game={game} />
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

function OutcomeCount({ grade, count }: { grade: ClaimGrade; count: number }) {
  return (
    <div>
      <dt>
        <GradeLabel grade={grade} />
      </dt>
      <dd className="text-lg font-semibold tabular-nums text-foreground">{count}</dd>
    </div>
  );
}

function AreaResults({ game }: { game: PreviewGame }) {
  const areas = areaBreakdown(game);
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Football areas</CardTitle>
        <CardDescription className="text-xs">Validated claims out of eligible claims in each area.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {areas.map(({ area, validated, eligible }) => (
            <li key={area} data-testid={`area-${area}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
              <span className="text-sm text-foreground">{area}</span>
              <span className="text-sm font-medium tabular-nums text-foreground">
                {validated}/{eligible}
              </span>
              <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${eligible > 0 ? (validated / eligible) * 100 : 0}%` }}
                />
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function groupClaimsByArea(game: PreviewGame): Array<{ area: string; claims: PreviewClaim[] }> {
  return areaBreakdown(game).map(({ area }) => ({
    area,
    claims: game.claims.filter((claim) => claim.core_area === area),
  }));
}

function ClaimList({ game }: { game: PreviewGame }) {
  return (
    <Collapsible className="rounded-lg border border-border bg-card">
      <CollapsibleTrigger
        className={cn(
          "group flex min-h-[44px] w-full items-center justify-between rounded-lg px-4 py-3 text-left text-sm font-medium text-foreground hover:bg-muted/40",
          LINK_FOCUS,
        )}
      >
        View claims ({game.claims.length})
        <ChevronDown
          className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          aria-hidden
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-5 border-t border-border px-4 py-4">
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
      </CollapsibleContent>
    </Collapsible>
  );
}
