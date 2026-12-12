import { useEffect, useState } from "react";
import { Link, ManagerLink, SeasonLink, useArchive } from "./archive";
import { formatScore, ordinal } from "./format";
import { championGames, isFinal, matchupRoute, titleRun, type Meeting } from "./history";
import type { ArchiveGame, LeagueIndex, SeasonSummary } from "./types";

/** Shared title and regular-season record on the timeline and season overview. */
export function SeasonChampion({ season, heading: Heading }: { season: SeasonSummary; heading: "h1" | "h2" }) {
  const { managers, keyOf } = useArchive();
  const champ = managers.get(keyOf(season.year, season.championTeamId) ?? "");
  const record = champ?.seasons.find(s => s.year === season.year);
  const run = champ && titleRun(champ, season.year);
  return (
    <>
      <b>{season.year}</b>
      <div>
        <p className="eyebrow">PacNation champion</p>
        <Heading>{season.champion}</Heading>
        {champ && run && <p className="champion-details">
          <ManagerLink id={champ.id} /> · {ordinal(run.count)} title{run.streak > 1 && " · " + run.streak + " straight"}
          {record && <> · {record.wins}–{record.losses}{record.ties ? "–" + record.ties : ""} regular season</>}
        </p>}
      </div>
    </>
  );
}

/** One mark for the championship banner and the smaller trophy case plaques. */
export function Cup() {
  return (
    <svg viewBox="0 0 100 96" aria-hidden="true" className="title-cup">
      <path d="M24 17H7q0 34 30 34m39-34h17q0 34-30 34" stroke="currentColor" strokeWidth="6" fill="none" />
      <path fill="currentColor" d="M20 6h60l-3 26Q75 52 55 59v10l12 7H33l12-7V59Q25 52 23 32ZM29 80h42l3 10H26Z" />
      <path fill="var(--gold-soft)" d="M50 14l4.6 10 11 1.2-8.1 7.4 2.1 10.7-9.6-5.4-9.6 5.4 2.1-10.7-8.1-7.4 11-1.2Z" />
      <path d="M28 12h4l2 18-4 1Z" fill="var(--gold-soft)" />
    </svg>
  );
}

function Replay({ series, year }: { series: Meeting[]; year: number }) {
  const { managers } = useArchive();
  const last = series.length - 1;
  const [index, setIndex] = useState(last);
  const [playing, setPlaying] = useState(false);
  const { game, a, b, margin } = series[index];
  function seek(i: number) {
    setPlaying(false);
    setIndex(i);
  }
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === last) setPlaying(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [playing, index, last]);

  return (
    <div className="title-replay">
      <div className="title-score" aria-live={playing ? "off" : "polite"} aria-atomic="true">
        <p className="eyebrow">{isFinal(game) ? "Championship" : game.label || "Regular season"} · Week {game.week}</p>
        {[a, b].map(t => <div className={t.score === Math.max(a.score, b.score) && margin !== 0 ? "leading" : ""} key={t.managerId}>
          <ManagerLink id={t.managerId}>{t.team}</ManagerLink><strong>{formatScore(t.score)}</strong>
        </div>)}
      </div>
      <div className="title-weeks" role="group" aria-label="Champion’s results by week">
        {series.map(({ game: g, margin: m }, i) => {
          const result = m > 0 ? "Win" : m < 0 ? "Loss" : "Tie";
          const label = "Week " + g.week + " · " + result + (g.label ? " · " + g.label : "");
          return <button key={g.week} title={label} aria-label={label} aria-pressed={index === i}
            className={m > 0 ? "won" : ""} onClick={() => seek(i)}>{result[0]}</button>;
        })}
      </div>
      <div className="title-tools">
        <button className="action" aria-label={playing ? "Pause" : index === last ? "Replay " + year + " champion’s games" : "Resume"} disabled={last === 0} onClick={() => {
          if (index === last) setIndex(0);
          setPlaying(!playing);
        }}>{playing ? "Ⅱ Pause" : index === last ? "▶ Replay " + year : "▶ Resume"}</button>
        <button disabled={!index} aria-label="Previous week" onClick={() => seek(index - 1)}>←</button>
        <button disabled={index === last} aria-label="Next week" onClick={() => seek(index + 1)}>→</button>
        <Link to={matchupRoute(game, managers)}>Box score →</Link>
        <Link to={{ view: "season", year, section: "Standings", replay: 1 }}>Standings race →</Link>
      </div>
    </div>
  );
}

export default function Championship({ league, games }: { league: LeagueIndex; games: ArchiveGame[] }) {
  const { managers, keyOf } = useArchive();
  const [year, setYear] = useState(league.lastSeason);
  const season = league.seasons.find(s => s.year === year)!;
  const champion = managers.get(keyOf(year, season.championTeamId) ?? "");
  const record = champion?.seasons.find(s => s.year === year);
  const series = champion ? championGames(games, champion, year) : [];
  const { streak, count } = champion ? titleRun(champion, year) : { streak: 0, count: 0 };
  const headline = streak > 3 ? streak + " straight." : streak === 3 ? "Three-peat." : streak === 2 ? "Back to back."
    : count === 1 ? "First crown." : "Title No. " + count + ".";
  return (
    <section className="championship" aria-label="Championship history">
      <div className="title-cover">
        <div className="title-flag" aria-hidden="true">
          <span>★ ★ ★</span><Cup /><b>{year}</b><small>Champions</small>
        </div>
        <div className="title-copy">
          <div className="title-season">
            <select aria-label="Championship season" value={year} onChange={e => setYear(Number(e.target.value))}>
              {league.seasons.map(s => <option key={s.year}>{s.year}</option>)}
            </select>
            <span className="eyebrow">PacNation champions</span>
          </div>
          <h1>{count ? headline : "Champions"}</h1>
          <SeasonLink year={year}>{season.champion}</SeasonLink>
          {champion && record && <p><ManagerLink id={champion.id} /> · {ordinal(count)} title
            {record.rank && " · No. " + record.rank + " seed"} · {record.wins}–{record.losses}{record.ties ? "–" + record.ties : ""}</p>}
        </div>
      </div>
      {series.length ? <Replay key={year} year={year} series={series} /> : <p className="method-note"><SeasonLink year={year}>Explore the {year} season →</SeasonLink></p>}
    </section>
  );
}
