import { useState } from "react";
import { Link, ManagerLink, PlayerLink, useArchive } from "./archive";
import { useJson } from "./data";
import { score } from "./format";
import { scoreTrade, type TradeReport } from "./trades";

type Result = ReturnType<typeof scoreTrade>;
type Side = Result["sides"][number];

function Received({ side, manager }: { side: Side; manager?: string }) {
  return (
    <td className="received">
      <div className="trade-team">
        <ManagerLink id={manager} badge />
        <strong>{score.format(side.points)}</strong>
      </div>
      <small>{side.team}</small>
      <ul>
        {side.players.map(p => (
          <li key={p.id}>
            <span><PlayerLink id={p.id}>{p.name}</PlayerLink> · {p.starts} {p.starts === 1 ? "start" : "starts"}</span>
            <span>{score.format(p.points)}</span>
          </li>
        ))}
      </ul>
    </td>
  );
}

function Balance({ result, leader }: { result: Result; leader: string }) {
  const { balance, gap } = result;
  if (balance == null) return <td className="balance">Unrated<small>No points</small></td>;
  return (
    <td className="balance">
      <span><strong>{balance.toFixed(1)}</strong> / 100</span>
      <span className="balance-track" aria-hidden="true"><i style={{ width: `${balance}%` }} /></span>
      <small>{gap ? `${leader} +${score.format(gap)}` : "Even trade"}</small>
    </td>
  );
}

function compare(a: Result, b: Result, sort: string) {
  if (sort === "gap") return b.gap - a.gap;
  if (sort === "newest") return b.year - a.year || b.week - a.week;
  if (a.balance == null || b.balance == null) return Number(a.balance == null) - Number(b.balance == null);
  return (sort === "balanced" ? b.balance - a.balance : a.balance - b.balance) || b.gap - a.gap;
}

export default function TradeTable() {
  const { keyOf, managers } = useArchive();
  const { data, error, retry } = useJson<TradeReport[]>("trades.json");
  const [season, setSeason] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [scope, setScope] = useState("all");
  if (error) return <p role="alert">{error} <button className="action" onClick={retry}>Try again</button></p>;
  if (!data) return <p role="status">Loading trades…</p>;

  const years = [...new Set(data.map(t => t.year))].sort((a, b) => b - a);
  const manager = (year: number, side: Pick<Side, "teamId" | "team">) =>
    managers.get(keyOf(year, side.teamId) ?? "")?.label ?? side.team;
  const search = query.trim().toLowerCase();
  const rows = data.filter(t => (!season || String(t.year) === season) && t.sides.some(s =>
    [manager(t.year, s), s.team, ...s.players.map(p => p.name)].some(v => v.toLowerCase().includes(search))
  )).map(t => scoreTrade(t, scope === "regular")).sort((a, b) => compare(a, b, sort));

  return (
    <section className="panel trade-report">
      <div className="section-heading">
        <h2>Trade history</h2>
        <span role="status">{rows.length} of {data.length} trades</span>
      </div>
      <p className="method-note">Points count when the receiving manager started the player. Trade Balance runs from 0 (one-sided) to 100 (even).</p>
      <details className="trade-method">
        <summary>How trades are scored</summary>
        <p>We count starts from the trade week through the last scheduled game that season, including playoffs and consolation games by default. A player’s first week off the receiving roster ends the count, even if the manager later gets that player back.</p>
        <p>Trade Balance = 100 × (1 − point gap ÷ sum of absolute point totals). A 60–40 split scores 80. A 0–0 result is unrated. The manager shown under the score got more points, by the amount shown.</p>
        <p>This measures points used in hindsight. Injuries, bench depth and unequal numbers of games can affect the outcome. Nine early 2010 deals were recovered from the original NFL transaction pages.</p>
      </details>
      <div className="book-tools trade-tools">
        <label>Find a trade<input type="search" placeholder="Name or team" value={query} onChange={e => setQuery(e.target.value)} /></label>
        <label>Season<select value={season} onChange={e => setSeason(e.target.value)}>
          <option value="">All seasons</option>
          {years.map(year => <option key={year}>{year}</option>)}
        </select></label>
        <label>Games<select value={scope} onChange={e => setScope(e.target.value)}>
          <option value="all">All games</option>
          <option value="regular">Regular season</option>
        </select></label>
        <label>Sort by<select value={sort} onChange={e => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="one-sided">Most one-sided</option>
          <option value="balanced">Most balanced</option>
          <option value="gap">Largest point gap</option>
        </select></label>
      </div>
      {rows.length ? (
        <table className="trade-table" aria-label="Trade returns by receiving manager">
          <thead>
            <tr><th scope="col">Trade</th><th scope="col">Side A received</th><th scope="col">Side B received</th><th scope="col">Trade Balance</th></tr>
          </thead>
          <tbody>
            {rows.map(result => {
              const { year, week, date, sides } = result;
              const leader = sides[0].points > sides[1].points ? sides[0] : sides[1];
              return (
                <tr key={year + date + sides.map(s => s.teamId).join("-")}>
                  <td className="trade-date">
                    <Link to={{ view: "season", year, section: "Transactions", type: "Trade" }}>{year} · W{week}</Link>
                    <small>{date.split(",")[0]}</small>
                  </td>
                  {sides.map(s => <Received key={s.teamId} side={s} manager={keyOf(year, s.teamId)} />)}
                  <Balance result={result} leader={manager(year, leader)} />
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <p role="status">No matching trades. Try a different season or search.</p>}
    </section>
  );
}
