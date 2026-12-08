import { useMemo } from "react";
import { PlayerLink } from "../archive";
import { useJson } from "../data";
import { formatScore } from "../format";
import type { Player } from "../types";

type TopPlayer = { id: string; name: string; pos: string | null; starts: number; points: number; years: number[] };

const LIST_SIZE = 15;
/** Filled in order, so the flex goes to the best RB, WR or TE left over. */
const SLOTS: { slot: string; eligible: string[] }[] = [
  { slot: "QB", eligible: ["QB"] },
  { slot: "RB", eligible: ["RB"] },
  { slot: "RB", eligible: ["RB"] },
  { slot: "WR", eligible: ["WR"] },
  { slot: "WR", eligible: ["WR"] },
  { slot: "TE", eligible: ["TE"] },
  { slot: "Flex", eligible: ["RB", "WR", "TE"] },
];

/** Everyone this manager started, by points scored in their starting lineup. */
function playersOf(players: Player[], managerId: string): TopPlayer[] {
  return players.flatMap((p) => {
    const own = p.managers.find((m) => m.managerId === managerId);
    return own ? [{ id: p.id, name: p.name, pos: p.pos, starts: own.starts, points: own.points, years: own.years }] : [];
  }).sort((a, b) => b.points - a.points);
}

function bestLineup(ranked: TopPlayer[]) {
  const used = new Set<string>();
  return SLOTS.map(({ slot, eligible }) => {
    const player = ranked.find((p) => !used.has(p.id) && p.pos !== null && eligible.includes(p.pos));
    if (player) used.add(player.id);
    return { slot, player };
  });
}

/** [2014, 2015, 2016, 2019] -> "2014–2016, 2019" */
function yearRanges(years: number[]) {
  const ranges: [number, number][] = [];
  for (const year of [...years].sort((a, b) => a - b)) {
    const current = ranges[ranges.length - 1];
    if (current && current[1] === year - 1) current[1] = year;
    else ranges.push([year, year]);
  }
  return ranges.map(([start, end]) => (start === end ? start : `${start}–${end}`)).join(", ");
}

/** A manager's all-time starting lineup and highest-scoring players. */
export default function TopPlayers({ managerId }: { managerId: string }) {
  const { data, error, retry } = useJson<{ players: Player[] }>("players.json");
  const ranked = useMemo(() => (data ? playersOf(data.players, managerId) : []), [data, managerId]);
  const lineup = useMemo(() => bestLineup(ranked), [ranked]);
  const total = lineup.reduce((n, l) => n + (l.player?.points ?? 0), 0);

  const table = (label: string, first: string, rows: { key: string; lead: string | number; player?: TopPlayer }[], showPos: boolean) => (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="compact-table top-players">
        <thead><tr><th scope="col">{first}</th><th scope="col">Player</th><th scope="col">Starts</th><th scope="col">Points</th></tr></thead>
        <tbody>
          {rows.map(({ key, lead, player }) => (
            <tr key={key}>
              <td>{lead}</td>
              <td>{player ? <><strong><PlayerLink id={player.id}>{player.name}</PlayerLink></strong><small>{showPos && player.pos ? `${player.pos} · ` : ""}{yearRanges(player.years)}</small></> : "—"}</td>
              <td>{player?.starts ?? "—"}</td>
              <td className="numeric"><strong>{formatScore(player?.points)}</strong></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <section className="panel">
      <div className="section-heading"><h2>Top players</h2>{data && <span>{ranked.length} players started</span>}</div>
      <p className="method-note">Points each player scored in this manager's starting lineup, all seasons combined, playoff and consolation weeks included. Bench points don't count.</p>
      {error ? <p role="alert">{error} <button className="action" onClick={retry}>Try again</button></p>
        : !data ? <p role="status">Loading players…</p>
        : (
          <div className="two-column">
            <div>
              <h3>All-time lineup <small className="lineup-total">{formatScore(total)} points</small></h3>
              {table("All-time lineup", "Slot", lineup.map((l, i) => ({ key: `${l.slot}-${i}`, lead: l.slot, player: l.player })), false)}
            </div>
            <div>
              <h3>Top {Math.min(LIST_SIZE, ranked.length)} scorers</h3>
              {table("Top scorers", "#", ranked.slice(0, LIST_SIZE).map((p, i) => ({ key: p.id, lead: i + 1, player: p })), true)}
            </div>
          </div>
        )}
    </section>
  );
}
