import { useMemo, useState } from "react";
import { Link, ManagerLink, useArchive } from "./archive";
import Championship from "./Championship";
import { isFinal, matchupRoute } from "./history";
import { useJson } from "./data";
import { formatScore, whole } from "./format";
import { CountUp } from "./motion";
import type { ArchiveGame, LeagueIndex } from "./types";

type Classic = { game: ArchiveGame; why: string };

/** The NFL week being played today (kickoff is the Thursday after Labor Day), or null in the offseason. */
export function nflWeek(now = new Date()): number | null {
  const year = now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
  const sept1 = new Date(year, 8, 1);
  const laborDay = 1 + ((8 - sept1.getDay()) % 7);
  const kickoff = new Date(year, 8, laborDay + 3);
  const week = Math.floor((now.getTime() - kickoff.getTime()) / (7 * 86_400_000)) + 1;
  return week >= 1 && week <= 17 ? week : null;
}

const margin = (g: ArchiveGame) => Math.abs(g.teams[0].score - g.teams[1].score);
const top = (g: ArchiveGame) => Math.max(g.teams[0].score, g.teams[1].score);

/** The most memorable games played in a given week across every season. */
function weekClassics(games: ArchiveGame[], week: number): Classic[] {
  const pool = games.filter((g) => g.week === week && g.kind !== "consolation");
  if (!pool.length) return [];
  const picks: Classic[] = [];
  const add = (game: ArchiveGame | undefined, why: string) => { if (game && !picks.some((p) => p.game === game)) picks.push({ game, why }); };
  add([...pool].sort((a, b) => top(b) - top(a))[0], "Highest score");
  add([...pool].sort((a, b) => margin(b) - margin(a))[0], "Biggest blowout");
  add([...pool].sort((a, b) => margin(a) - margin(b))[0], "Closest finish");
  return picks;
}

/** Games worth a random pull: photo finishes, routs, shootouts and title games. */
function classicPool(games: ArchiveGame[]): Classic[] {
  return games.flatMap((g): Classic[] => {
    if (isFinal(g)) return [{ game: g, why: "Title game" }];
    if (g.kind === "consolation") return [];
    if (margin(g) < 1) return [{ game: g, why: "Photo finish" }];
    if (margin(g) > 80) return [{ game: g, why: "Rout" }];
    if (top(g) > 175) return [{ game: g, why: "Shootout" }];
    return [];
  });
}

function GameCard({ classic }: { classic: Classic }) {
  const { managers } = useArchive();
  const { game, why } = classic;
  const [a, b] = [...game.teams].sort((x, y) => y.score - x.score);
  return (
    <article className="classic-card">
      <p className="eyebrow">{why} · {game.year}, week {game.week}{game.label ? ` · ${game.label}` : ""}</p>
      {[a, b].map((team, index) => (
        <div key={team.managerId + index} className={`classic-team ${index === 0 && a.score !== b.score ? "won" : ""}`}>
          <ManagerLink id={team.managerId} badge>{team.team}</ManagerLink>
          <strong>{formatScore(team.score)}</strong>
        </div>
      ))}
      <Link to={matchupRoute(game, managers)}>Open box score →</Link>
    </article>
  );
}

export default function Home({ league }: { league: LeagueIndex }) {
  const { managers, open } = useArchive();
  const games = useJson<{ games: ArchiveGame[] }>("games.json");
  const all = games.data?.games ?? [];
  const liveWeek = nflWeek();
  // In the offseason, feature a different week each day.
  const week = liveWeek ?? (Math.floor(Date.now() / 86_400_000) % 14) + 1;
  const classics = useMemo(() => weekClassics(all, week), [all, week]);
  const pool = useMemo(() => classicPool(all), [all]);
  const [random, setRandom] = useState<Classic | null>(null);

  const picks = league.seasons.reduce((n, s) => n + s.draftPicks, 0);
  const total = league.seasons.reduce((n, s) => n + s.matchups, 0);

  return (
    <div className="home">
      <Championship league={league} games={all} />
      <section className="archive-totals">
        <h2>Every season. Every matchup. Every bad trade.</h2>
        <dl className="home-stats">
            <div><dt>Seasons</dt><dd><CountUp value={league.seasonCount} /></dd></div>
            <div><dt>Managers</dt><dd><CountUp value={managers.size} /></dd></div>
            <div><dt>Games</dt><dd><CountUp value={total} format={(n) => whole.format(n)} /></dd></div>
            <div><dt>Draft picks</dt><dd><CountUp value={picks} format={(n) => whole.format(n)} /></dd></div>
        </dl>
      </section>

      <section className="entry-cards" aria-label="Start exploring">
        <button className="entry-card" onClick={() => open({ view: "timeline" })}>
          <span className="entry-kicker">League timeline</span><strong>{league.firstSeason} – {league.lastSeason} →</strong><small>Follow the dynasties, rule changes and records.</small>
        </button>
        <button className="entry-card" onClick={() => open({ view: "managers" })}>
          <span className="entry-kicker">Trophy cases</span><strong>{managers.size} manager careers →</strong><small>Explore every title and the teams that won them.</small>
        </button>
        <button className="entry-card" onClick={() => open({ view: "rivalries" })}>
          <span className="entry-kicker">Rivalries</span><strong>Head-to-head heatmap →</strong><small>Pick a matchup to see every meeting.</small>
        </button>
      </section>

      <section className="panel">
        <div className="section-heading">
          <h2>{liveWeek ? `This week in PacNation history` : `From the archive`}</h2>
          <span>Week {week}</span>
        </div>
        <p className="method-note">{liveWeek ? `It's week ${week} of the NFL season. Here's what happened in week ${week} across ${league.seasonCount} PacNation seasons.` : `It's the offseason, so here's a different week from the archive each day.`}</p>
        {games.error ? <p role="alert">{games.error} <button className="action" onClick={games.retry}>Try again</button></p>
          : !games.data ? <p role="status">Loading games…</p>
          : <div className="classic-grid">{classics.map((c) => <GameCard key={`${c.game.year}-${c.why}`} classic={c} />)}</div>}
      </section>

      <section className="panel random-classic">
        <div className="section-heading"><h2>Random classic</h2><span>{whole.format(pool.length)} memorable games</span></div>
        <p className="method-note">Photo finishes under a point, routs over 80, shootouts over 175 and every title game.</p>
        <button className="action" disabled={!pool.length} onClick={() => setRandom(pool[Math.floor(Math.random() * pool.length)])}>{random ? "Another one" : "Pull a classic game"}</button>
        {random && <div className="classic-grid single" role="status"><GameCard classic={random} /></div>}
      </section>
    </div>
  );
}
