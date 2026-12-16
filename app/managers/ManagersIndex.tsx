import { Link, useArchive } from "../archive";
import Badge from "../Badge";
import FinishStrip, { FinishLegend } from "../charts/FinishStrip";
import { careerLineup, efficiencyLabel } from "./efficiency";
import EfficiencyTable from "./EfficiencyTable";
import type { ManagerProfile } from "../types";

type Props = {
  years: number[];
  ranked: boolean;
  minimum: number;
  navigate: (patch: Record<string, string | number | null>) => void;
};

export default function ManagersIndex({ years, ranked, minimum, navigate }: Props) {
  const { managers } = useArchive();
  const cards = [...managers.values()].sort((a, b) => b.seasons.length - a.seasons.length || a.label.localeCompare(b.label));
  return (
    <div className="content-stack">
      <header className="book-heading managers-heading">
        <h1>Managers</h1>
        <div className="tabbed-list" role="group" aria-label="Manager view">
          <button aria-pressed={!ranked} className={!ranked ? "active" : ""} onClick={() => navigate({ sort: null, min: null })}>Overview</button>
          <button aria-pressed={ranked} className={ranked ? "active" : ""} onClick={() => navigate({ sort: "efficiency" })}>Lineup efficiency</button>
        </div>
      </header>
      {ranked ? (
        <EfficiencyTable managers={cards} minimum={minimum} onMinimum={min => navigate({ min: min === 1 ? null : min })} />
      ) : <ManagerCards cards={cards} years={years} />}
    </div>
  );
}

function ManagerCards({ cards, years }: { cards: ManagerProfile[]; years: number[] }) {
  return (
    <>
      <p className="method-note">{cards.length} managers across {years.length} seasons. Each cell represents one season. Gaps mark seasons away.</p>
      <FinishLegend />
      <div className="manager-cards">
        {cards.map((manager) => {
          const titles = manager.seasons.filter((s) => s.final === 1).length;
          const wins = manager.seasons.reduce((n, s) => n + s.wins, 0);
          const losses = manager.seasons.reduce((n, s) => n + s.losses, 0);
          const first = manager.seasons[0]?.year;
          const last = manager.seasons[manager.seasons.length - 1]?.year;
          return (
            <Link key={manager.id} to={{ view: "manager", id: manager.id }} className="manager-card">
              <span className="manager-card-head">
                <strong className="with-badge"><Badge id={manager.id} name={manager.name} size="md" />{manager.label}</strong>
                {titles > 0 && <span className="title-count">{titles} {titles === 1 ? "title" : "titles"}</span>}
              </span>
              <small>{manager.team}</small>
              <small>{first === last ? first : `${first}–${last}`} · {manager.seasons.length} {manager.seasons.length === 1 ? "season" : "seasons"} · {wins}–{losses} reg.</small>
              <span className="card-efficiency">Lineup efficiency <strong>{efficiencyLabel(careerLineup(manager.seasons))}</strong></span>
              <FinishStrip seasons={manager.seasons} years={years} compact />
            </Link>
          );
        })}
      </div>
    </>
  );
}
