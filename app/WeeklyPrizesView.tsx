import { useState } from "react";
import { Link, ManagerLink, PlayerLink, useArchive } from "./archive";
import { useJson } from "./data";
import { formatScore } from "./format";
import type { Prize } from "./weeklyPrizes";

function PrizeLeaders({ prizes, year }: { prizes: Prize[]; year: number }) {
  const { managers } = useArchive();
  const [all, setAll] = useState(false);
  const counts = new Map<string, number>();
  let reported = 0;
  for (const prize of prizes) {
    if (!all && prize.year !== year) continue;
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
    <aside className="panel prize-leaders">
      <div className="section-heading"><h2>Prizes won</h2></div>
      <div className="tabbed-list" role="group" aria-label="Prize totals">
        <button className={!all ? "active" : ""} aria-pressed={!all} onClick={() => setAll(false)}>{year}</button>
        <button className={all ? "active" : ""} aria-pressed={all} onClick={() => setAll(true)}>All seasons</button>
      </div>
      <ol>
        {leaders.map(([id, n]) => (
          <li key={id}>
            <ManagerLink id={id} badge />
            <strong>{n}</strong>
            <span className="prize-bar"><i style={{ width: n / high * 100 + "%", background: n === high ? "var(--gold)" : undefined }} /></span>
          </li>
        ))}
      </ol>
      {reported > 0 && <p>Includes {reported} reported {reported === 1 ? "win" : "wins"} awaiting verification.</p>}
    </aside>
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

export default function WeeklyPrizes({ selected }: { selected: number }) {
  const { open } = useArchive();
  const { data, error, retry } = useJson<Prize[]>("prizes.json");
  if (error) return <section className="panel" role="alert"><p>{error}</p><button className="action" onClick={retry}>Try again</button></section>;
  if (!data?.length) return <section className="panel" role="status">Loading weekly prizes…</section>;
  const years = [...new Set(data.map(p => p.year))].sort((a, b) => b - a);
  const year = years.includes(selected) ? selected : years[0];
  const rows = data.filter(p => p.year === year);
  const verified = rows.filter(p => p.status === "Verified").length;
  const reported = rows.filter(p => p.status === "Reported").length;
  return (
    <div className="prize-layout">
      <section className="panel prize-report">
        <div className="section-heading">
          <h2>Weekly prizes</h2>
          <select aria-label="Prize season" value={year} onChange={e => open({ view: "all-time", section: "Prizes", year: e.target.value })}>
            {years.map(y => <option key={y}>{y}</option>)}
          </select>
        </div>
        <p className="prize-note">
          {verified} of {rows.length} weeks verified{year === 2026 ? " against ESPN box scores." : ". Select a week to open its box score."}
          {reported > 0 && " Reported winners come from the league sheet. Their final scores are missing from the archive."}
        </p>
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
      <PrizeLeaders prizes={data} year={year} />
    </div>
  );
}
