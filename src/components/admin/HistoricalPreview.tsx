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
  areaByWeek,
  areaFromSlug,
  areaSlug,
  claimsByPickOutcome,
  countClaims,
  findGame,
  formatRate,
  lowestWeekCount,
  parsePreviewExport,
  pickOutcome,
  previewHref,
  rankAreas,
  rate,
  reconcileExport,
  savedPregameClaims,
  splitBySource,
  summarizeArea,
  summarizeGames,
  summarizeWeeks,
  type AreaWeekResult,
  type ClaimCounts,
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
  // The selected football area is address state only; an unknown value is ignored.
  const area = areaFromSlug(searchParams.get("area"));

  return (
    <div className="space-y-6">
      <PreviewBanner data={data} />
      <Breadcrumb week={week} game={game} area={area} />
      {gameId && !game ? (
        <Notice title="Game not found in the preview export." detail="Choose a week to see its games." />
      ) : game ? (
        <GameDetail game={game} area={area} />
      ) : searchParams.get("week") && !week ? (
        <Notice title="Week not found in the preview export." detail="Return to the season to choose a week." />
      ) : week ? (
        <WeekDetail week={week} area={area} />
      ) : (
        <SeasonOverview data={data} weeks={weeks} area={area} />
      )}
    </div>
  );
}

function PreviewBanner({ data }: { data: PreviewExport }) {
  return (
    <section aria-label="Report scope">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{data.season} Season</h2>
        <span className="text-sm text-muted-foreground">Through {formatGameDate(data.through_date)}</span>
        <Badge variant="outline" className="border-dashed font-normal text-muted-foreground">
          Preview data · not a live track record
        </Badge>
      </div>
    </section>
  );
}

function Breadcrumb({
  week,
  game,
  area,
}: {
  week: WeekSummary | null;
  game: PreviewGame | null;
  area: string | null;
}) {
  if (!week) return null;
  return (
    <nav aria-label="Preview levels" className="flex flex-wrap items-center gap-1 text-sm">
      <CrumbLink to={previewHref({ area })}>Season</CrumbLink>
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      {game ? (
        <>
          <CrumbLink to={previewHref({ week: week.week, area })}>{week.label}</CrumbLink>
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

/** Claim validation and pick accuracy for one evidence source, shown in the data details. */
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

// ---------- Shared pieces ----------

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

/** One bar on the shared 0–100% scale. The figures beside it carry the meaning. */
function RateBar({ validated, eligible }: { validated: number; eligible: number }) {
  const width = (rate(validated, eligible) ?? 0) * 100;
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
      <span className="block h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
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

function LabelledRate({
  label,
  validated,
  eligible,
  testId,
}: {
  label: string;
  validated: number;
  eligible: number;
  testId: string;
}) {
  return (
    <div data-testid={testId}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base">
        <RateWithCounts validated={validated} eligible={eligible} />
      </dd>
    </div>
  );
}

// ---------- 1. Season overview ----------

function SeasonOverview({ data, weeks, area }: { data: PreviewExport; weeks: WeekSummary[]; area: string | null }) {
  return (
    <div className="space-y-6">
      <PickRecord games={data.games} />
      <AreaComparison games={data.games} weeks={weeks} selected={area} />
      <WeekList weeks={weeks} />
      <DataDetails data={data} />
    </div>
  );
}

function PickRecord({ games }: { games: PreviewGame[] }) {
  const all = summarizeGames(games);
  const split = splitBySource(games);
  const { picks } = all;
  const held = claimsByPickOutcome(games);
  const reconstructedPicks = split.reconstructed.picks.decided;
  const sourceNote =
    picks.decided > 0 && reconstructedPicks === picks.decided
      ? `All ${picks.decided.toLocaleString()} decided picks in this preview were reconstructed.`
      : `${reconstructedPicks.toLocaleString()} reconstructed and ${split.savedPregame.picks.decided.toLocaleString()} saved-pregame decided picks.`;
  return (
    <Card data-testid="pick-record">
      <CardContent className="p-0">
        <div className="space-y-2.5 p-4 sm:space-y-3 sm:p-6">
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Winner-pick accuracy</h3>
            <div className="mt-1 text-4xl font-semibold tabular-nums text-foreground">
              {formatRate(picks.correct, picks.decided)}
            </div>
            <p className="mt-1 text-sm text-foreground">
              {picks.correct.toLocaleString()} correct of {picks.decided.toLocaleString()} decided picks
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">{sourceNote}</p>
          </div>
          <p className="border-t border-border pt-2.5 text-xs text-muted-foreground sm:pt-3 sm:text-sm" data-testid="coverage-line">
            {all.graded.toLocaleString()} of {all.finals.toLocaleString()} finals graded ·{" "}
            {split.reconstructed.graded.toLocaleString()} reconstructed · {split.savedPregame.graded.toLocaleString()}{" "}
            saved pregame
          </p>
        </div>
        <Details label="Pick details" testId="pick-details" className="rounded-t-none border-x-0 border-b-0">
          <p className="text-sm text-muted-foreground">
            An observed relationship, not a cause: how often eligible claims were validated in games where the winner
            pick was correct, against games where it missed.
          </p>
          <dl className="grid grid-cols-2 gap-4">
            <LabelledRate
              label="Correct-pick games"
              validated={held.correctPick.validated}
              eligible={held.correctPick.eligible}
              testId="held-correct"
            />
            <LabelledRate
              label="Missed-pick games"
              validated={held.missedPick.validated}
              eligible={held.missedPick.eligible}
              testId="held-missed"
            />
          </dl>
          <p className="text-xs text-muted-foreground" data-testid="picks-left-out">
            Left out of pick accuracy: {picks.noPick.toLocaleString()} no-pick {picks.noPick === 1 ? "game" : "games"} ·{" "}
            {picks.undecided.toLocaleString()} {picks.undecided === 1 ? "tie" : "ties"} ·{" "}
            {picks.unavailable.toLocaleString()} with pregame inputs unavailable.
          </p>
        </Details>
      </CardContent>
    </Card>
  );
}

const AREA_GRID = "sm:grid-cols-[minmax(13rem,1.2fr)_minmax(6rem,2fr)_auto]";

function AreaComparison({
  games,
  weeks,
  selected,
}: {
  games: PreviewGame[];
  weeks: WeekSummary[];
  selected: string | null;
}) {
  return (
    <section aria-labelledby="areas-heading" className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id="areas-heading" className="text-base font-semibold text-foreground">
          Football areas
        </h3>
        <p className="text-xs text-muted-foreground">Claims validated · lowest rate first</p>
      </div>
      <ul className="overflow-hidden rounded-lg border border-border bg-card">
        {rankAreas(games).map(({ area, counts }) => {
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
                    {formatRate(counts.validated, counts.eligible)}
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
                  <RateBar validated={counts.validated} eligible={counts.eligible} />
                </span>
              </Link>
              {isSelected && <AreaDetail area={area} counts={counts} games={games} weeks={weeks} />}
            </li>
          );
        })}
      </ul>
      <SavedPregameNote count={savedPregameClaims(games)}>
        Select an area to see what happened. Rates are validated claims of eligible claims, ranked by rate only; a low
        rank alone does not establish statistical significance or call for a model change.
      </SavedPregameNote>
    </section>
  );
}

function AreaDetail({
  area,
  counts,
  games,
  weeks,
}: {
  area: string;
  counts: ClaimCounts;
  games: PreviewGame[];
  weeks: WeekSummary[];
}) {
  const { lowest, gradedWeeks } = lowestWeekCount(weeks, area);
  const share = (count: number) => `${formatRate(count, counts.eligible)} of eligible`;
  return (
    <div
      role="region"
      aria-label={`${area} detail`}
      data-testid="area-detail"
      className="space-y-4 border-t border-border bg-muted/20 px-4 py-4"
    >
      <dl className="grid grid-cols-3 gap-3">
        <OutcomeCount grade="validated" count={counts.validated} share={share(counts.validated)} />
        <OutcomeCount grade="not_validated" count={counts.missed} share={share(counts.missed)} />
        <OutcomeCount grade="neutral_mixed" count={counts.neutralMixed} share={share(counts.neutralMixed)} />
      </dl>
      <div className="space-y-0.5">
        <p className="text-sm text-foreground" data-testid="area-lowest-weeks">
          Lowest-rated area in {lowest} of {gradedWeeks} graded weeks.
        </p>
        <SavedPregameNote count={savedPregameClaims(games, area)} />
      </div>
      <div className="space-y-1.5">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{area} by week</h4>
        <ul className="overflow-hidden rounded-md border border-border bg-card">
          {areaByWeek(weeks, area).map((result) => (
            <li key={result.week} className="border-b border-border last:border-b-0">
              <AreaWeekRow area={area} result={result} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AreaWeekRow({ area, result }: { area: string; result: AreaWeekResult }) {
  const { validated, eligible } = result.counts;
  const lowestNote = result.lowest ? "Lowest area this week" : null;
  return (
    <Link
      to={previewHref({ week: result.week, area })}
      data-testid={`area-week-${result.week}`}
      className={cn(
        "grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 gap-y-1.5 px-3 py-2 hover:bg-muted/40 sm:grid-cols-[4rem_minmax(0,1fr)_auto_1rem]",
        LINK_FOCUS,
      )}
    >
      <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium text-foreground">
        {result.label}
        {lowestNote && <span className="text-[11px] font-normal text-muted-foreground sm:hidden">{lowestNote}</span>}
      </span>
      <span className="order-last col-span-3 flex flex-col gap-1 sm:order-none sm:col-span-1">
        {eligible > 0 ? (
          <RateBar validated={validated} eligible={eligible} />
        ) : (
          <span className="text-xs text-muted-foreground">No eligible claims</span>
        )}
        {lowestNote && (
          <span className="hidden text-[11px] leading-none text-muted-foreground sm:block">{lowestNote}</span>
        )}
      </span>
      <span className="text-sm">
        {eligible > 0 ? (
          <RateWithCounts validated={validated} eligible={eligible} />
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

function WeekList({ weeks }: { weeks: WeekSummary[] }) {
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
            <WeekRow key={week.week} week={week} />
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

function DataDetails({ data }: { data: PreviewExport }) {
  const split = splitBySource(data.games);
  const tableName = data.source_table.split(".").pop();
  return (
    <Details label="Data details" testId="data-details">
      <dl className="grid gap-3 sm:grid-cols-3">
        <CoverageSource source="saved_pregame" count={split.savedPregame.finals} />
        <CoverageSource source="reconstructed" count={split.reconstructed.finals} />
        <CoverageSource source="unavailable" count={split.unavailable.finals} />
      </dl>
      <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
        <li>
          This is a frozen development export, read-only. Reconstructed results were rebuilt after the games and are
          not a live track record.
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
          {split.unavailable.finals.toLocaleString()} final games had no usable inputs dated before game day and are
          not graded.
        </li>
      </ul>
      <ResultsBySource games={data.games} />
      <p className="text-xs text-muted-foreground">
        Frozen export of {tableName}, exported {formatGameDate(data.exported_at.slice(0, 10))}.
      </p>
    </Details>
  );
}

function WeekValidation({ week }: { week: WeekSummary }) {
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
  return <RateWithCounts validated={week.all.claims.validated} eligible={week.all.claims.eligible} />;
}

function WeekPicks({ week }: { week: WeekSummary }) {
  const { correct, decided } = week.all.picks;
  if (decided === 0) {
    return (
      <span className="font-medium text-foreground" aria-label="No decided picks">
        —
      </span>
    );
  }
  return <RateWithCounts validated={correct} eligible={decided} />;
}

function MobileLabel({ children }: { children: ReactNode }) {
  return <span className="mr-1 text-xs text-muted-foreground sm:hidden">{children}</span>;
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
        <span className="text-sm tabular-nums text-foreground sm:text-right">
          <MobileLabel>Finals</MobileLabel>
          {week.all.finals}
        </span>
        <span className="text-sm tabular-nums text-foreground sm:text-right">
          <MobileLabel>Graded</MobileLabel>
          {week.all.graded}
        </span>
        <span className="w-full text-sm sm:w-auto" data-testid={`week-validation-${week.week}`}>
          <MobileLabel>Claims</MobileLabel>
          <WeekValidation week={week} />
        </span>
        <span className="w-full text-sm sm:w-auto" data-testid={`week-picks-${week.week}`}>
          <MobileLabel>Picks</MobileLabel>
          <WeekPicks week={week} />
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

function WeekDetail({ week, area }: { week: WeekSummary; area: string | null }) {
  const { all } = week;
  const nothingGraded = all.graded === 0;
  const areaCounts = area ? summarizeArea(week.games, area) : null;
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{week.label} results</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Figure label="Finals" value={String(all.finals)} />
            <Figure label="Games graded" value={String(all.graded)} detail={`${formatRate(all.graded, all.finals)} of finals`} />
            <div data-testid="week-overall">
              <Figure
                label="Overall claim validation"
                value={formatRate(all.claims.validated, all.claims.eligible)}
                detail={
                  nothingGraded
                    ? "Nothing to grade"
                    : `${all.claims.validated.toLocaleString()} of ${all.claims.eligible.toLocaleString()} eligible claims · all areas`
                }
              />
            </div>
            <Figure
              label="Winner-pick accuracy"
              value={formatRate(all.picks.correct, all.picks.decided)}
              detail={`${all.picks.correct} correct of ${all.picks.decided} decided picks`}
            />
          </div>
          <SavedPregameNote count={savedPregameClaims(week.games)} />
          {area && areaCounts && (
            <div className="space-y-2 border-t border-border pt-4" data-testid="week-area">
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <Figure
                  label={`${area} claim validation`}
                  value={formatRate(areaCounts.validated, areaCounts.eligible)}
                  detail={
                    areaCounts.eligible > 0
                      ? `${areaCounts.validated.toLocaleString()} of ${areaCounts.eligible.toLocaleString()} eligible claims · this area only`
                      : "No eligible claims"
                  }
                />
                <Link
                  to={previewHref({ week: week.week })}
                  className={cn(
                    "inline-flex min-h-[44px] items-center rounded-sm text-sm text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-primary",
                    LINK_FOCUS,
                  )}
                >
                  Show all areas
                </Link>
              </div>
              <SavedPregameNote count={savedPregameClaims(week.games, area)} />
            </div>
          )}
        </CardContent>
      </Card>

      {nothingGraded && (
        <Card data-testid="week-unavailable">
          <CardContent className="space-y-2 p-6">
            <EvidenceLabel source="unavailable" />
            <p className="text-sm text-muted-foreground">
              None of this week's {all.finals} final games had usable inputs dated before game day, so GameLens has no
              pregame analysis to grade. The games are listed below with their final scores.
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
            Every final this week. Pick result and claim validation are separate measures.
            {area && ` Each game shows its all-areas result and its ${area} result.`}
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
              <GameRow key={game.game_id} game={game} area={area} />
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

const GAME_GRID =
  "md:grid-cols-[minmax(11rem,1.4fr)_minmax(12rem,1.2fr)_minmax(10rem,1fr)_minmax(10rem,1.2fr)_1rem] items-center gap-x-4";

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

function CountsWithRate({ validated, eligible }: { validated: number; eligible: number }) {
  if (eligible === 0) return <span className="text-xs text-muted-foreground">No eligible claims</span>;
  return (
    <span className="tabular-nums">
      <span className="font-medium text-foreground">
        {validated}/{eligible}
      </span>{" "}
      <span className="text-xs text-muted-foreground">{formatRate(validated, eligible)}</span>
    </span>
  );
}

/** A game's all-areas result and, when an area is in view, that area's result, each labelled. */
function ClaimsCell({ game, area }: { game: PreviewGame; area: string | null }) {
  if (!game.graded) {
    return (
      <span className="text-sm text-muted-foreground" aria-label="No claims graded">
        —
      </span>
    );
  }
  const overall = countClaims(game.claims);
  if (!area) {
    return (
      <span className="text-sm">
        <CountsWithRate validated={overall.validated} eligible={overall.eligible} />
      </span>
    );
  }
  const inArea = summarizeArea([game], area);
  return (
    <span className="flex flex-col gap-1 text-sm">
      <span data-testid="game-overall-result">
        <span className="block text-[11px] text-muted-foreground">All areas</span>
        <CountsWithRate validated={overall.validated} eligible={overall.eligible} />
      </span>
      <span data-testid="game-area-result">
        <span className="block text-[11px] text-muted-foreground">{area}</span>
        <CountsWithRate validated={inArea.validated} eligible={inArea.eligible} />
      </span>
    </span>
  );
}

function GameRow({ game, area }: { game: PreviewGame; area: string | null }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to={previewHref({ gameId: game.game_id, area })}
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

function resultSentence(game: PreviewGame): string {
  const { away_score: away, home_score: home } = game;
  if (away === null || home === null) return "Final score unavailable";
  if (away === home) return `Tied ${away}–${home}`;
  const awayWon = away > home;
  const winner = teamName(awayWon ? game.away_team : game.home_team);
  return `${winner} won ${Math.max(away, home)}–${Math.min(away, home)}`;
}

function GameDetail({ game, area }: { game: PreviewGame; area: string | null }) {
  const counts = countClaims(game.claims);
  const outcome = pickOutcome(game);
  const inputsUnavailable = game.evidence_source === "unavailable";
  return (
    <div className="space-y-6">
      <Link
        to={previewHref({ week: game.week, area })}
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

            <AreaResults game={game} selected={area} />
          </div>

          <Card data-testid="claims-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Claim outcomes, all areas</CardTitle>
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

function AreaResults({ game, selected }: { game: PreviewGame; selected: string | null }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Football areas</CardTitle>
        <CardDescription className="text-xs">Validated claims out of eligible claims in each area.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-3">
          {areaBreakdown(game).map(({ area, validated, eligible }) => (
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
                <span className="text-xs font-normal text-muted-foreground">{formatRate(validated, eligible)}</span>
              </span>
              <span className="col-span-2">
                <RateBar validated={validated} eligible={eligible} />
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
