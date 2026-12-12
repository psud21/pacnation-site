import { useMemo } from "react";
import { Link, ManagerLink, useArchive } from "../archive";
import Badge from "../Badge";
import ShareButton from "../ShareButton";
import { useJson } from "../data";
import { formatScore } from "../format";
import { isFinal, matchupRoute, meetingsFor, type Meeting } from "../history";
import type { ArchiveGame } from "../types";

const kindLabel = (game: ArchiveGame) => (game.kind === "playoff" ? game.label ?? "Playoffs" : game.kind === "consolation" ? "Consolation" : "Regular season");

/** Every game between two managers, from manager ``a``'s side. */
export default function RivalryPage({ a, b, onChange }: { a: string; b: string; onChange: (a: string, b: string) => void }) {
  const { managers } = useArchive();
  const games = useJson<{ games: ArchiveGame[] }>("games.json");
  const meetings = useMemo(() => meetingsFor(games.data?.games ?? [], a, b), [games.data, a, b]);

  const options = [...managers.values()].sort((x, y) => x.label.localeCompare(y.label));
  const left = managers.get(a);
  const right = managers.get(b);
  const regular = meetings.filter((m) => m.game.kind === "regular");
  const postseason = meetings.filter((m) => m.game.kind !== "regular");
  const tally = (list: Meeting[]) => list.reduce((t, m) => {
    if (m.a.score > m.b.score) t.a += 1; else if (m.a.score < m.b.score) t.b += 1; else t.ties += 1;
    t.aPoints += m.a.score; t.bPoints += m.b.score;
    return t;
  }, { a: 0, b: 0, ties: 0, aPoints: 0, bPoints: 0 });
  const reg = tally(regular);
  const bracket = meetings.filter(m => m.game.kind === "playoff");
  const playoffs = tally(bracket);
  const closest = [...meetings].sort((x, y) => Math.abs(x.margin) - Math.abs(y.margin))[0];
  const title = bracket.filter(m => isFinal(m.game)).at(-1);
  const featured = title ?? bracket.at(-1);
  const highlights = [
    { label: closest && isFinal(closest.game) ? "Closest finish · Title game" : "Closest finish", meeting: closest },
    { label: title ? "Last title meeting" : "Last playoff meeting", meeting: featured === closest ? undefined : featured },
  ];
  const biggest = (side: "a" | "b") => [...meetings].filter((m) => (side === "a" ? m.a.score > m.b.score : m.b.score > m.a.score))
    .sort((x, y) => Math.abs(y.a.score - y.b.score) - Math.abs(x.a.score - x.b.score))[0];

  const row = (m: Meeting) => (
    <tr key={`${m.game.year}-${m.game.week}`}>
      <td><Link to={matchupRoute(m.game, managers)}>{m.game.year} W{m.game.week}</Link>{m.game.kind !== "regular" && <small>{kindLabel(m.game)}</small>}</td>
      <td className={m.a.score > m.b.score ? "winner-cell" : ""}><strong>{formatScore(m.a.score)}</strong><small>{m.a.team}</small></td>
      <td className={m.b.score > m.a.score ? "winner-cell" : ""}><strong>{formatScore(m.b.score)}</strong><small>{m.b.team}</small></td>
      <td className="numeric">{formatScore(Math.abs(m.a.score - m.b.score))}</td>
    </tr>
  );
  const table = (list: Meeting[], label: string) => (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="compact-table rivalry-table">
        <thead><tr><th scope="col">Week</th><th scope="col">{left?.name ?? "Manager"}</th><th scope="col">{right?.name ?? "Opponent"}</th><th scope="col">Margin</th></tr></thead>
        <tbody>{[...list].reverse().map(row)}</tbody>
      </table>
    </div>
  );

  return (
    <div className="content-stack profile">
      <header className="profile-heading">
        <div className="heading-row">
          <Link to={{ view: "rivalries" }}>← All rivalries</Link>
          {a !== b && left && right && <ShareButton path={`rivalry/${[a, b].sort().join("--")}`} title={`${left.label} vs ${right.label}`} />}
        </div>
        <div className="duel">
          <p className="eyebrow">Regular season · {regular.length} games{reg.ties > 0 && " · " + reg.ties + " tied"}</p>
          <h1>
            <span>{left && <Badge id={left.id} name={left.name} size="lg" />}{left?.label ?? "?"}</span>
            <b>{reg.a} <em>vs</em> {reg.b}</b>
            <span>{right && <Badge id={right.id} name={right.name} size="lg" />}{right?.label ?? "?"}</span>
          </h1>
          {regular.length > 0 && <div className="duel-bar" aria-hidden="true"><i style={{ flex: reg.a }} /><i style={{ flex: reg.ties }} /><i style={{ flex: reg.b }} /></div>}
        </div>
        <div className="rivalry-pickers">
          <label>Manager<select value={a} onChange={(e) => onChange(e.target.value, b)}>{options.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
          <button className="action" onClick={() => onChange(b, a)} aria-label="Swap sides">⇄</button>
          <label>Opponent<select value={b} onChange={(e) => onChange(a, e.target.value)}>{options.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        </div>
      </header>

      {games.error ? <section className="panel" role="alert"><p>{games.error}</p><button className="action" onClick={games.retry}>Try again</button></section>
        : !games.data ? <section className="panel" role="status"><p>Loading games…</p></section>
        : a === b ? <section className="panel"><p>Choose two different managers.</p></section>
        : !meetings.length ? <section className="panel"><p>{left?.name} and {right?.name} never played each other. <Link to={{ view: "manager", id: a }}>See {left?.name}'s rivals</Link>.</p></section>
        : <>
          <section className="panel">
            <div className="section-heading"><h2>Every meeting</h2><span>Oldest to newest</span></div>
            <div className="duel-results">
              {meetings.map(({ game, a: ta, b: tb, margin }) => {
                const label = game.year + " W" + game.week + " · " + kindLabel(game) + " · " + ta.team + " " + formatScore(ta.score) + " – " + formatScore(tb.score) + " " + tb.team;
                return <span key={game.year + "-" + game.week} title={label}>
                  <Link className={margin > 0 ? "left-win" : margin < 0 ? "right-win" : "draw"} to={matchupRoute(game, managers)} label={label}>
                    {margin === 0 ? "=" : margin > 0 ? "W" : "L"}
                  </Link>
                </span>;
              })}
            </div>
            <p className="method-note">W and L are from {left?.label}’s side, including playoffs and consolation. Select a result to open its box score.</p>
            <div className="duel-highlights">
              {highlights.map(({ label, meeting: m }) => m && <Link key={label} to={matchupRoute(m.game, managers)} className="duel-feature">
                <span className="eyebrow">{label} · {m.game.year} W{m.game.week}</span>
                <strong>{formatScore(m.a.score)} – {formatScore(m.b.score)} →</strong>
                <small>{m.margin ? (m.margin > 0 ? left?.label : right?.label) + " won by " + formatScore(Math.abs(m.margin)) : "Tie"}</small>
              </Link>)}
            </div>
          </section>
          <section className="stat-tiles" aria-label="Rivalry summary">
            <div><span>Playoffs</span><strong>{bracket.length ? `${playoffs.a}–${playoffs.b}${playoffs.ties ? `–${playoffs.ties}` : ""}` : "—"}</strong><small>{bracket.length ? "bracket meetings" : "never met in the bracket"}</small></div>
            <div><span>Average score</span><strong>{formatScore(regular.length ? reg.aPoints / regular.length : null)}</strong><small>vs {formatScore(regular.length ? reg.bPoints / regular.length : null)}, regular season</small></div>
            {(["a", "b"] as const).map((side) => {
              const game = biggest(side);
              const who = side === "a" ? left : right;
              return <div key={side}><span>{who?.name}'s biggest win</span><strong>{game ? `+${formatScore(Math.abs(game.a.score - game.b.score))}` : "—"}</strong><small>{game ? `${game.game.year}, week ${game.game.week}` : "no wins yet"}</small></div>;
            })}
          </section>
          {postseason.length > 0 && <section className="panel"><div className="section-heading"><h2>Playoff and consolation meetings</h2><span>{postseason.length}</span></div>{table(postseason, "Playoff meetings")}</section>}
          <section className="panel">
            <div className="section-heading"><h2>Regular season</h2><span>{regular.length} games</span></div>
            {table(regular, "Regular-season games")}
          </section>
          <p className="method-note">Profiles: <ManagerLink id={a} /> · <ManagerLink id={b} /></p>
        </>}
    </div>
  );
}
