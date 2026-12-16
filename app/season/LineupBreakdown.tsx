import { useEffect, useRef } from "react";
import { Link } from "../archive";
import { formatScore } from "../format";
import type { LineupStats } from "../maxScore";
import type { PlayerLine, TeamResult } from "../types";

function Players({ label, players }: { label: string; players: PlayerLine[] }) {
  return (
    <div>
      <h4>{label}</h4>
      {players.map(p => <div className="lineup-change" key={p.playerId}>
        <span>{p.player} <small>{p.playerInfo?.split(" ")[0]}</small></span>
        <strong>{formatScore(p.points)}</strong>
      </div>)}
    </div>
  );
}

export default function LineupBreakdown({ team, year, stats, onClose }: {
  team: TeamResult; year: number; stats: LineupStats; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="lineup-breakdown" aria-labelledby="breakdown-title" onClose={onClose}
      onClick={e => { if (e.target === dialog.current) dialog.current.close(); }}>
      <div>
        <div className="breakdown-heading">
          <header>
            <div>
              <p className="eyebrow">{year} · Regular season</p>
              <h2 id="breakdown-title">{team.team}</h2>
            </div>
            <button aria-label="Close lineup breakdown" onClick={() => dialog.current?.close()}>×</button>
          </header>
          <div className="week-heading week-grid"><span>Week</span><span>Actual</span><span>Max Score</span><span>Missed</span></div>
        </div>
        <div className="week-grid week-total">
          <strong>Season</strong><span>{formatScore(team.pointsFor)}</span><strong>{formatScore(stats.max)}</strong><span>{formatScore(stats.missed)}</span>
        </div>
        {stats.weeks.map(w => (
          <details key={w.week} onToggle={e => {
            if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: "nearest" });
          }}>
            <summary className="week-grid">
              <span>Week {w.week}</span><span>{formatScore(w.actual)}</span><strong>{formatScore(w.max)}</strong><span>{formatScore(w.missed)}</span>
            </summary>
            <div className="week-detail">
              {w.missed > 0 ? (
                <div className="lineup-changes">
                  <Players label="Start instead" players={w.start} />
                  <Players label="Move to bench" players={w.sit} />
                  {w.start.length > w.sit.length && <p>Includes filling an empty starter slot.</p>}
                </div>
              ) : <p>The starting lineup already earned the maximum.</p>}
              <Link to={{ view: "season", year, section: "Matchups", week: w.week, game: w.game }}>Week {w.week} box score →</Link>
            </div>
          </details>
        ))}
      </div>
    </dialog>
  );
}
