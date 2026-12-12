import { Fragment, useLayoutEffect, useRef } from "react";
import { Link, ManagerLink, SeasonLink, useArchive } from "./archive";
import { useJson } from "./data";
import { formatScore, ordinal } from "./format";
import { isFinal, matchupRoute, titleRun } from "./history";
import type { ArchiveGame, LeagueIndex } from "./types";

// Editorial milestones from the archived Settings tabs. Avoid downloading every
// season's lineups and transaction log just to compare historical rule labels.
const milestones: Record<number, string> = {
  2010: "The inaugural season opened with three divisions and six points per passing touchdown.",
  2011: "A receiver or running back could fill the new flex slot in place of a third wide receiver.",
  2012: "Passing touchdowns dropped from six points to four. Waivers shortened to one day.",
  2013: "The trade review window shrank from two days to one.",
  2014: "Half a point per reception arrived. Divisions disappeared and points scored became the standings tiebreaker.",
  2015: "Tight ends became eligible for the flex slot and a reserve spot opened up.",
  2019: "A 100-unit waiver budget replaced priority based on the standings.",
  2020: "Starting lineups added a third wide receiver and benches grew to seven spots.",
  2021: "The playoffs moved to weeks 16 and 17. Benches went back to six spots.",
  2023: "Kickers left the starting lineup.",
  2024: "The league dropped trade reviews and cut benches to five spots.",
};

export default function Timeline({ league, year, onYear }: { league: LeagueIndex; year: number; onYear: (year: number) => void }) {
  const { managers, keyOf } = useArchive();
  const { data, error, retry } = useJson<{ games: ArchiveGame[] }>("games.json");
  const rail = useRef<HTMLDivElement>(null);
  const years = [...league.seasons].sort((a, b) => a.year - b.year);
  const index = years.findIndex(s => s.year === year);
  const season = years[index];
  const previous = years[index - 1];
  const people = [...managers.values()];
  const champ = managers.get(keyOf(year, season.championTeamId) ?? "");
  const run = champ && titleRun(champ, year);
  const games = data?.games ?? [];
  const final = games.find(g => g.year === year && isFinal(g));
  const regular = games.filter(g => g.kind === "regular" && g.year === year);
  const high = (g: ArchiveGame) => Math.max(...g.teams.map(t => t.score));
  const margin = (g: ArchiveGame) => Math.round(Math.abs(g.teams[0].score - g.teams[1].score) * 100);
  const best = [...regular].sort((a, b) => high(b) - high(a))[0];
  const closest = [...regular].sort((a, b) => margin(a) - margin(b))[0];
  const newRecord = previous && best && !games.some(g => g.kind === "regular" && g.year < year && high(g) >= high(best));
  const rosters = people.map(m => ({ m, now: m.seasons.find(s => s.year === year), then: m.seasons.find(s => s.year === year - 1) }));
  const changes = rosters.filter(r => r.then && r.now && r.then.team !== r.now.team);
  const groups = [
    { label: previous ? "Debuts" : "Founding managers", members: people.filter(m => m.seasons[0]?.year === year) },
    { label: "Returned", members: rosters.filter(r => r.now && !r.then && r.m.seasons[0].year < year).map(r => r.m) },
    { label: "Sat out or left", members: rosters.filter(r => r.then && !r.now).map(r => r.m) },
  ];

  useLayoutEffect(() => {
    const el = rail.current;
    const current = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !current) return;
    const center = () => { el.scrollLeft = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2; };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(el);
    return () => observer.disconnect();
  }, [year]);

  return (
    <div className="content-stack">
      <header className="profile-heading">
        <p className="eyebrow">{league.firstSeason} – {league.lastSeason} · {league.provider}</p>
        <h1>League timeline</h1>
      </header>
      <nav className="history-nav" aria-label="Explore league history">
        <button disabled={!previous} onClick={() => onYear(previous.year)} aria-label="Previous season">←</button>
        <div ref={rail}>
          {years.map(s => <button key={s.year} onClick={() => onYear(s.year)} aria-pressed={s.year === year}>
            {s.year}<small>{managers.get(keyOf(s.year, s.championTeamId) ?? "")?.name}</small>
          </button>)}
        </div>
        <button disabled={index === years.length - 1} onClick={() => onYear(years[index + 1].year)} aria-label="Next season">→</button>
      </nav>
      <section className="history-lead" aria-live="polite">
        <b>{year}</b>
        <div>
          <p className="eyebrow">{champ && <ManagerLink id={champ.id} />} · {run && ordinal(run.count)} title{run && run.streak > 1 && " · " + run.streak + " straight"}</p>
          <h2>{season.champion}</h2>
          {final && <Link to={matchupRoute(final, managers)}>
            {final.teams.slice().sort((a, b) => b.score - a.score).map(t => formatScore(t.score)).join(" – ")} vs {final.teams.find(t => t.managerId !== champ?.id)?.team} →
          </Link>}
        </div>
        <SeasonLink year={year}>Explore season →</SeasonLink>
      </section>
      {error ? <p role="alert">{error} <button className="action" onClick={retry}>Try again</button></p>
        : !data ? <p role="status">Loading highlights…</p> :
        <section className="two-column" aria-label="Regular-season highlights">
          {[{ game: best, label: newRecord ? "New regular-season scoring record" : "Highest team score" },
            { game: closest, label: "Closest finish" }].map(({ game, label }) => game && (
            <Link key={label} to={matchupRoute(game, managers)} className="entry-card">
              <span className="entry-kicker">{label} · Week {game.week}</span>
              {game.teams.slice().sort((a, b) => b.score - a.score).map(t => <span key={t.managerId} className="history-result">
                <span>{t.team}</span><strong>{formatScore(t.score)}</strong>
              </span>)}
            </Link>
          ))}
        </section>}
      <section className="panel">
        <div className="section-heading"><h2>Inside the {year} season</h2><span>{season.teamCount} teams</span></div>
        <dl className="history-events">
          {previous && previous.teamCount !== season.teamCount && <><dt>League size</dt><dd>{previous.teamCount} → {season.teamCount} teams</dd></>}
          {milestones[year] && <><dt>Rulebook</dt><dd>{milestones[year]} <SeasonLink year={year} section="Settings">See settings</SeasonLink></dd></>}
          {groups.map(({ label, members }) => members.length > 0 && <Fragment key={label}>
            <dt>{label}</dt><dd>{members.map((m, i) => <Fragment key={m.id}>{i > 0 && ", "}<ManagerLink id={m.id} /></Fragment>)}</dd>
          </Fragment>)}
          <dt>Draft</dt><dd><SeasonLink year={year} section="Draft">{season.draftPicks} picks →</SeasonLink></dd>
        </dl>
        {changes.length > 0 && <details className="stats-details" key={year}>
          <summary>Team name changes ({changes.length})</summary>
          {changes.map(({ m, now, then }) => <p key={m.id}><ManagerLink id={m.id} /> · {then?.team} → {now?.team}</p>)}
        </details>}
      </section>
      {year === 2025 && <p className="method-note">PacNation moved to ESPN in 2026. The timeline includes completed seasons in the published archive.</p>}
    </div>
  );
}
