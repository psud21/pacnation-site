import { useState } from "react";
import { Link, ManagerLink, PlayerLink, useArchive } from "./archive";
import { useJson } from "./data";
import { formatScore } from "./format";
import { playerPrizeTotals, type Prize } from "./weeklyPrizes";

function ManagerTotals({ prizes }: { prizes: Prize[] }) {
  const { managers } = useArchive();
  const counts = new Map<string, number>();
  let reported = 0;
  for (const prize of prizes) {
    if (prize.status !== "Verified" && prize.status !== "Reported") continue;
    const id = prize.winner?.id ?? prize.reported;
    if (!id) continue;
    if (prize.status === "Reported") reported++;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const label = (id: string) => managers.get(id)?.label ?? id;
  const leaders = [...counts].sort(([a, x], [b, y]) => y - x || label(a).localeCompare(label(b)));
  const high = leaders[0]?.[1];
  return (
    <>
      <ol>
        {leaders.map(([id, n]) => (
          <li key={id}>
            <ManagerLink id={id} badge />
            <strong>{n}</strong>
            <PrizeBar wins={n} high={high} />
          </li>
        ))}
      </ol>
      {reported > 0 && <p>Includes {reported} reported {reported === 1 ? "win" : "wins"} awaiting verification.</p>}
    </>
  );
}

function PrizeBar({ wins, high }: { wins: number; high: number }) {
  return <span className="prize-bar"><i style={{ width: wins / high * 100 + "%", background: wins === high ? "var(--gold)" : undefined }} /></span>;
}

function PlayerTotals({ prizes }: { prizes: Prize[] }) {
  const [expanded, setExpanded] = useState(false);
  const leaders = playerPrizeTotals(prizes);
  const repeat = leaders.filter(p => p.wins > 1);
  const collapsible = leaders.length > 15 && repeat.length > 0 && repeat.length < leaders.length;
  const visible = collapsible && !expanded ? repeat : leaders;
  return (
    <>
      <p className="player-prize-note">Verified wins only. Team weeks are excluded.</p>
      <ol className="player-prizes" aria-label="NFL player prizes">
        {visible.map(({ name, playerId, wins }) => (
          <li key={playerId ?? name}>
            <span><PlayerLink id={playerId}>{name}</PlayerLink></span>
            <strong>{wins}</strong>
            <PrizeBar wins={wins} high={leaders[0].wins} />
          </li>
        ))}
      </ol>
      {!leaders.length && <p>No verified player prizes yet.</p>}
      {collapsible && <button className="prize-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Show repeat winners only" : `Show all ${leaders.length} players`}
      </button>}
    </>
  );
}

function PrizeRow({ prize }: { prize: Prize }) {
  const { week, year, rule, winner, reported, status } = prize;
  const owner = winner?.id ?? (status === "Reported" ? reported : undefined);
  const name = winner && <PlayerLink id={winner.playerId}>{winner.name}</PlayerLink>;
  const statusText = <span className={"prize-status " + status}>{status}</span>;
  return (
    <tr>
      <td>{winner?.game
        ? <Link to={{ view: "season", year, section: "Matchups", week, game: winner.game }} label={`Open Week ${week} box score`}>{week} ↗</Link>
        : week}</td>
      <td><span className="prize-rule">{rule === "TEAM" ? "Team" : rule}</span></td>
      <td>
        {owner ? <ManagerLink id={owner} badge /> : "—"}
        {status === "Disputed" && <small>Reported winner <ManagerLink id={reported} /></small>}
        <small className="prize-compact">{name}</small>
      </td>
      <td className="prize-wide">{name ?? "—"}</td>
      <td className="prize-score">
        <strong>{formatScore(winner?.points)}</strong>
        {winner?.tiebreak && <small>DEF {formatScore(winner.defense)}</small>}
        <small className="prize-compact">{statusText}</small>
      </td>
      <td className="prize-wide">{statusText}</td>
    </tr>
  );
}

export default function WeeklyPrizes({ params }: { params: Record<string, string> }) {
  const { open } = useArchive();
  const { data, error, retry } = useJson<Prize[]>("prizes.json");
  if (error) return <section className="panel" role="alert"><p>{error}</p><button className="action" onClick={retry}>Try again</button></section>;
  if (!data?.length) return <section className="panel" role="status">Loading weekly prizes…</section>;
  const years = [...new Set(data.map(p => p.year))].sort((a, b) => b - a);
  const selected = Number(params.year);
  const year = years.includes(selected) ? selected : years[0];
  const players = params.by === "players";
  const all = params.scope === "all";
  const update = (patch: Record<string, string>) => open({ ...params, ...patch });
  const rows = data.filter(p => p.year === year);
  const verified = rows.filter(p => p.status === "Verified").length;
  const reported = rows.filter(p => p.status === "Reported").length;
  return (
    <div className="prize-layout">
      <section className="panel prize-report">
        <div className="section-heading">
          <h2>Weekly prizes</h2>
          <select aria-label="Prize season" value={year} onChange={e => update({ year: e.target.value })}>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
        <p className="prize-note">
          {verified} of {rows.length} weeks verified{year === 2026 ? " against ESPN box scores." : ". Select a week to open its box score."}
          {reported > 0 && " Reported winners come from the league sheet. Their final scores are missing from the archive."}
        </p>
        <a className="archive-link prize-jump" href="#prize-leaders">Manager and NFL player totals ↓</a>
        <details className="trade-method">
          <summary>How winners are decided</summary>
          <p>Each week awards one prize. QB, RB, WR and TE go to the highest-scoring starter at that position, including eligible players in FLEX. FLEX counts only the player in the FLEX spot. Team uses the official team total.</p>
          <p>The higher starting defense score breaks a tie. If both scores are tied, the prize stays unresolved. Bench players never count. The rotation changes by season.</p>
        </details>
        <table className="prize-table" aria-label={`${year} weekly high scorers`}>
          <thead><tr>
            <th>Week</th><th>Rule</th><th>Winner</th><th className="prize-wide">Player or team</th>
            <th className="prize-score">Points</th><th className="prize-wide">Status</th>
          </tr></thead>
          <tbody>{rows.map(p => <PrizeRow key={p.week} prize={p} />)}</tbody>
        </table>
      </section>
      <aside className="panel prize-leaders" id="prize-leaders">
        <div className="section-heading"><h2>Prizes won</h2></div>
        <div className="tabbed-list" role="group" aria-label="Group prizes by">
          <button className={!players ? "active" : ""} aria-pressed={!players} onClick={() => update({ by: "managers" })}>Managers</button>
          <button className={players ? "active" : ""} aria-pressed={players} onClick={() => update({ by: "players" })}>NFL players</button>
        </div>
        <div className="prize-period" role="group" aria-label="Prize totals">
          <button aria-pressed={!all} onClick={() => update({ scope: "season" })}>{year}</button>
          <button aria-pressed={all} onClick={() => update({ scope: "all" })}>All seasons</button>
        </div>
        {players ? <PlayerTotals key={all ? "all" : year} prizes={all ? data : rows} /> : <ManagerTotals prizes={all ? data : rows} />}
      </aside>
    </div>
  );
}
