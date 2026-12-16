import { useMemo, useState } from "react";
import { TeamManagerLink } from "../archive";
import StandingsRace from "../charts/StandingsRace";
import { lower, score } from "../format";
import { lineupStats } from "../maxScore";
import type { SeasonData, TeamResult } from "../types";
import LineupBreakdown from "./LineupBreakdown";

export default function Standings({ season, managerOf, autoReplay = false }: { season: SeasonData; managerOf: (teamId: string) => string | undefined; autoReplay?: boolean }) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("rank");
  const [selected, setSelected] = useState<TeamResult | null>(null);
  const stats = useMemo(() => lineupStats(season), [season]);
  const query = search.toLowerCase();
  const rows = season.standings.filter((item) => lower(`${item.team} ${managerOf(item.teamId) ?? ""}`).includes(query));
  const finalPlace = (teamId: string) => season.placements.find((p) => p.teamId === teamId)?.place ?? "—";
  const sortValue = (team: TeamResult) => {
    const data = stats.get(team.teamId);
    if (sort === "rank") return team.rank;
    if (!data) return Infinity;
    if (sort === "efficiency") return -(data.efficiency ?? -Infinity);
    return sort === "missed" ? data.missed : -data.max;
  };
  rows.sort((a, b) => sortValue(a) - sortValue(b) || a.rank - b.rank);
  const detail = selected && stats.get(selected.teamId);

  return (
    <section className="panel">
      <div className="section-heading"><h2>Regular-season standings</h2><span>{season.standings.length} teams</span></div>
      <div className="standings-tools">
        <label className="field-label">Find a team or manager<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <label className="field-label">Sort by
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="rank">Regular-season rank</option>
            <option value="efficiency">Highest efficiency</option>
            <option value="max">Highest Max Score</option>
            <option value="missed">Fewest points missed</option>
          </select>
        </label>
      </div>
      <p className="standings-guide">Select a <strong>Max Score</strong> to see weekly substitutions. Efficiency shows what percentage of the maximum each team scored.</p>
      <div className="table-scroll season-standings" role="region" aria-label="Season standings" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col" aria-sort={sort === "rank" ? "ascending" : undefined}>Rank</th>
              <th scope="col">Team / manager</th>
              <th scope="col" className="wide-stat">Record</th>
              <th scope="col" className="wide-stat">Win %</th>
              <th scope="col" className="wide-stat">PF</th>
              <th scope="col" className="max-column" aria-sort={sort === "max" ? "descending" : undefined}>Max Score<span className="compact-stat">PF</span></th>
              <th scope="col" className="wide-stat" aria-sort={sort === "missed" ? "ascending" : undefined}>Missed</th>
              <th scope="col" aria-sort={sort === "efficiency" ? "descending" : undefined}>Efficiency<span className="compact-stat">Missed</span></th>
              <th scope="col">PA</th>
              <th scope="col">Final</th>
              <th scope="col">Streak</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(item => {
              const data = stats.get(item.teamId);
              const record = `${item.wins}–${item.losses}–${item.ties}`;
              const winPct = item.winPct?.toFixed(3).replace(/^0/, "") ?? "—";
              return (
                <tr key={item.teamId}>
                  <td><span className="rank-chip">{item.rank}</span></td>
                  <td>
                    <strong>{item.team}</strong>
                    <small><TeamManagerLink year={season.year} teamId={item.teamId}>{managerOf(item.teamId)}</TeamManagerLink></small>
                    <span className="compact-stat">{record} · {winPct}</span>
                  </td>
                  <td className="wide-stat">{record}</td>
                  <td className="wide-stat">{winPct}</td>
                  <td className="wide-stat">{score.format(item.pointsFor)}</td>
                  <td className="max-column">
                    {data ? <button className="max-score" aria-haspopup="dialog" aria-label={`Max Score ${score.format(data.max)} for ${item.team}, weekly breakdown`} onClick={() => setSelected(item)}>{score.format(data.max)}</button> : "—"}
                    <span className="compact-stat">{score.format(item.pointsFor)}</span>
                  </td>
                  <td className="wide-stat">{data ? score.format(data.missed) : "—"}</td>
                  <td>
                    {data?.efficiency != null ? <>
                      <strong>{(data.efficiency * 100).toFixed(1)}%</strong>
                      <span className="efficiency-track" aria-hidden="true"><i style={{ width: `${data.efficiency * 100}%` }} /></span>
                    </> : "—"}
                    <span className="compact-stat">{data ? score.format(data.missed) : "—"}</span>
                  </td>
                  <td>{score.format(item.pointsAgainst)}</td>
                  <td>{finalPlace(item.teamId)}</td>
                  <td>{item.streak}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length && <p role="status">No matching teams or managers.</p>}
      <details className="stats-details">
        <summary>About these stats</summary>
        <p>Rank, records, points for (PF) and points against (PA) cover the regular season. Final includes the playoffs.</p>
        <p><strong>Max Score</strong> adds up each week’s best possible score using that week’s starters and bench. It respects the season’s positions and flex rules, excludes reserve players and keeps filled slots filled. Empty slots can be filled if an eligible player improves the score.</p>
        <p><strong>Missed</strong> is Max Score minus PF. If your best bench quarterback outscored your starter by 12, that adds 12 points. Official scoring adjustments stay in both totals.</p>
        <p><strong>Efficiency</strong> is PF divided by Max Score. A perfect season is 100%. This measures hindsight, including unexpected injuries and breakout games. A dash indicates incomplete data.</p>
      </details>
      {selected && detail && <LineupBreakdown team={selected} year={season.year} stats={detail} onClose={() => setSelected(null)} />}
      <StandingsRace season={season} autoReplay={autoReplay} />
    </section>
  );
}
