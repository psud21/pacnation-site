import { ManagerLink } from "../archive";
import { score } from "../format";
import type { ManagerProfile } from "../types";
import { careerLineup, efficiencyLabel } from "./efficiency";

type Props = { managers: ManagerProfile[]; minimum: number; onMinimum: (minimum: number) => void };

export default function EfficiencyTable({ managers, minimum, onMinimum }: Props) {
  const longest = Math.max(...managers.map(m => m.seasons.length));
  const options = [1, 3, 5, 10, longest].filter((n, i, values) => n <= longest && values.indexOf(n) === i);
  const threshold = options.includes(minimum) ? minimum : 1;
  const eligible = managers.filter(m => m.seasons.length >= threshold);
  const rows = eligible.flatMap(manager => {
    const stats = careerLineup(manager.seasons);
    return stats ? [{ manager, stats }] : [];
  }).sort((a, b) => b.stats.efficiency - a.stats.efficiency);

  return (
    <section className="panel efficiency-board" aria-label="Career lineup efficiency">
      <div className="section-heading efficiency-tools">
        <div>
          <h2>Career lineup efficiency</h2>
          <p className="method-note">Regular-season points scored divided by Max Score across all seasons played. Higher is better.</p>
        </div>
        <label className="field-label">Minimum seasons
          <select value={threshold} onChange={e => onMinimum(Number(e.target.value))}>
            {options.map(n => <option key={n} value={n}>{n === 1 ? "All managers" : `${n}+ seasons`}</option>)}
          </select>
        </label>
      </div>
      <div className="table-scroll" role="region" aria-label="Lineup efficiency rankings" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col" aria-label="Rank">#</th>
              <th scope="col">Manager</th>
              <th scope="col" aria-sort="descending">Efficiency<small className="mobile-missed">Missed / week</small></th>
              <th scope="col" className="tenure">Seasons</th>
              <th scope="col" className="totals">Weeks</th>
              <th scope="col" className="totals">PF<small>Max Score</small></th>
              <th scope="col" className="missed">Missed / week</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ manager, stats }, i) => (
              <tr key={manager.id}>
                <td><span className="rank-chip">{i + 1}</span></td>
                <td>
                  <ManagerLink id={manager.id} badge />
                  <small className="mobile-tenure">{manager.seasons.length} {manager.seasons.length === 1 ? "season" : "seasons"}</small>
                </td>
                <td>
                  <strong>{efficiencyLabel(stats)}</strong>
                  <small className="mobile-missed">{score.format(stats.missedPerWeek)}</small>
                </td>
                <td className="tenure">{manager.seasons.length}</td>
                <td className="totals">{stats.weeks}</td>
                <td className="totals">{score.format(stats.points)}<small>{score.format(stats.max)}</small></td>
                <td className="missed">{score.format(stats.missedPerWeek)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length < eligible.length && <p className="method-note">Managers with incomplete lineup data are excluded.</p>}
    </section>
  );
}
