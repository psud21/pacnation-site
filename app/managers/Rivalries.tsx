import { useState } from "react";
import { Link, ManagerLink } from "../archive";
import { useJson } from "../data";
import type { HeadToHead, RecordBookData } from "../types";

function percentage(p: HeadToHead) {
  return (p.wins + p.ties / 2) / (p.wins + p.losses + p.ties) * 100;
}

export default function Rivalries() {
  const { data, error, retry } = useJson<RecordBookData>("all-time.json");
  const [minimum, setMinimum] = useState(1);
  const [row, setRow] = useState("");
  if (error) return <p role="alert">{error} <button className="action" onClick={retry}>Try again</button></p>;
  if (!data) return <p role="status">Loading rivalries…</p>;

  const managers = [...data.managers].sort((a, b) => a.label.localeCompare(b.label));
  const records = new Map(data.eras.all.headToHead.map(p => [p.managerId + "/" + p.opponentId, p]));
  const rows = managers.filter(m => !row || m.id === row);

  return (
    <div className="content-stack">
      <header className="profile-heading">
        <p className="eyebrow">Regular season</p><h1>Rivalries</h1>
        <p>Read across a manager’s row for their win percentage against each opponent. Select a percentage to see the full series.</p>
      </header>
      <section className="panel">
        <div className="section-heading"><h2>Head-to-head heatmap</h2></div>
        <div className="map-tools">
          <label className="field-label">Manager
            <select value={row} onChange={e => setRow(e.target.value)}>
              <option value="">All managers</option>
              {managers.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
          <label className="field-label">Minimum games
            <select value={minimum} onChange={e => setMinimum(Number(e.target.value))}>
              {[1, 5, 10].map(n => <option key={n}>{n}</option>)}
            </select>
          </label>
          <div className="heat-key"><span>0%</span><i /><span>50%</span><i /><span>100%</span></div>
        </div>
        <div className="heat-scroll" role="region" aria-label="Manager win percentages" tabIndex={0}>
          <table className="heatmap">
            <thead><tr><th scope="col">Win %</th>{managers.map(m =>
              <th scope="col" key={m.id}><span>{m.label}</span></th>)}</tr></thead>
            <tbody>{rows.map(a => <tr key={a.id}>
              <th scope="row"><ManagerLink id={a.id} /></th>
              {managers.map(b => {
                const p = records.get(a.id + "/" + b.id);
                if (a.id === b.id) return <td key={b.id} className="self" aria-label="Same manager" />;
                if (!p || p.wins + p.losses + p.ties < minimum) return <td key={b.id}>—</td>;
                const pct = percentage(p);
                const label = a.label + " vs " + b.label + " · " + p.wins + "–" + p.losses + "–" + p.ties + " · " + pct.toFixed(1) + "%";
                const tone = pct < 30 ? "cold" : pct < 50 ? "cool" : pct === 50 ? "even" : pct < 70 ? "warm" : "hot";
                return <td key={b.id} title={label}>
                  <Link className={tone} label={label} to={{ view: "rivalry", a: a.id, b: b.id }}>{Math.round(pct)}</Link>
                </td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>
        <p className="method-note">Ties count as half a win. A dash means no meetings or fewer than the minimum. Stripes mark the same manager.</p>
      </section>
    </div>
  );
}
