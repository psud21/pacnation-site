import type { Lineup, PlayerLine, SeasonData, Setting } from "./types";

// The settings include empty starting spots that are absent from the player rows.
const positions = new Map([
  ["Quarterback", "QB"], ["Running Back", "RB"], ["Wide Receiver", "WR"],
  ["Tight End", "TE"], ["Kicker", "K"], ["Defensive Team", "DEF"],
]);

type Slot = { name: string; eligible: string[] };
const cents = (points: number) => Math.round(points * 100);

export function startingSlots(settings: Setting[]): Slot[] {
  const slots: Slot[] = [];
  for (const { label, value } of settings) {
    const eligible = label.split(/\s*\/\s*/).map(part => positions.get(part));
    if (!eligible.every((p): p is string => !!p)) continue;
    // NFL abbreviates the flex slots as W/R and R/W/ T in the box scores.
    const name = eligible.length === 1 ? eligible[0] : eligible.map(p => p[0]).join("/");
    for (let i = 0; i < Number(value); i++) slots.push({ name, eligible });
  }
  return slots;
}

/** Best eligible starters from this week's active roster, with ties favoring actual starters. */
export function bestLineup(lineup: Lineup, slots: Slot[]) {
  if (!slots.length) return null;
  const active = lineup.players.filter(p => p.starter || p.slot === "BN");
  const starters = active.filter(p => p.starter);
  const byPosition = new Map<string, PlayerLine[]>();
  const occupied = new Map<string, number>();
  const ids = new Set<string>();
  for (const player of active) {
    const position = player.playerInfo?.split(" ")[0];
    if (!position || player.points == null || ids.has(player.playerId)) return null;
    ids.add(player.playerId);
    const pool = byPosition.get(position) ?? [];
    pool.push(player);
    byPosition.set(position, pool);
    if (player.starter) {
      const slot = player.slot.replace(/\s/g, "");
      occupied.set(slot, (occupied.get(slot) ?? 0) + 1);
    }
  }
  for (const pool of byPosition.values()) {
    pool.sort((a, b) => b.points! - a.points! || Number(b.starter) - Number(a.starter));
  }

  // Keep filled slots mandatory, including when a defense scored negative points.
  // Only an already empty slot can stay empty or be filled from the bench.
  const required = slots.map(({ name }) => {
    const count = occupied.get(name) ?? 0;
    if (count) occupied.set(name, count - 1);
    return count > 0;
  });
  if (required.filter(Boolean).length !== starters.length) return null;

  // Players at a position have identical eligibility. Try its highest remaining
  // scorer, branching only for flex choices and vacancies. No player is used twice.
  const used = new Map<string, number>();
  const chosen: PlayerLine[] = [];
  const actual = starters.reduce((sum, p) => sum + cents(p.points!), 0);
  let best = starters;
  let maximum = actual;
  let changes = 0;
  function fill(index: number, points: number, substitutions: number) {
    if (index === slots.length) {
      if (points > maximum || (points === maximum && substitutions < changes)) {
        maximum = points;
        best = [...chosen];
        changes = substitutions;
      }
      return;
    }
    if (!required[index]) fill(index + 1, points, substitutions);
    for (const position of slots[index].eligible) {
      const n = used.get(position) ?? 0;
      const player = byPosition.get(position)?.[n];
      if (!player) continue;
      chosen.push(player);
      used.set(position, n + 1);
      fill(index + 1, points + cents(player.points!), substitutions + Number(!player.starter));
      used.set(position, n);
      chosen.pop();
    }
  }
  fill(0, 0, 0);
  return {
    missed: (maximum - actual) / 100,
    start: best.filter(p => !p.starter),
    sit: starters.filter(p => !best.includes(p)),
  };
}

export type WeeklyScore = NonNullable<ReturnType<typeof bestLineup>> & {
  week: number; game: string; actual: number; max: number;
};
export type LineupStats = { max: number; missed: number; efficiency: number | null; weeks: WeeklyScore[] };

/** Preserve official scoring adjustments by adding only the attainable improvement to PF. */
export function lineupStats(season: SeasonData): Map<string, LineupStats> {
  const slots = startingSlots(season.settings);
  const cutoff = Math.min(...season.playoffs.map(g => g.week));
  const lineups = new Map(season.lineups.map(l => [l.week + "/" + l.teamId, l]));
  const weekly = new Map<string, Map<number, WeeklyScore>>();
  for (const game of season.matchups) {
    if (game.week >= cutoff) continue;
    for (const team of game.teams) {
      const lineup = lineups.get(game.week + "/" + team.teamId);
      if (!lineup || team.score == null) continue;
      const best = bestLineup(lineup, slots);
      if (!best) continue;
      const weeks = weekly.get(team.teamId) ?? new Map<number, WeeklyScore>();
      weeks.set(game.week, {
        ...best, week: game.week, game: game.id, actual: team.score,
        max: (cents(team.score) + cents(best.missed)) / 100,
      });
      weekly.set(team.teamId, weeks);
    }
  }
  const stats = new Map<string, LineupStats>();
  for (const row of season.standings) {
    const scores = weekly.get(row.teamId);
    // A partial season would make a manager look artificially efficient.
    if (!scores || scores.size !== row.wins + row.losses + row.ties) continue;
    const weeks = [...scores.values()].sort((a, b) => a.week - b.week);
    const missed = weeks.reduce((sum, w) => sum + cents(w.missed), 0);
    const max = (cents(row.pointsFor) + missed) / 100;
    stats.set(row.teamId, { weeks, max, missed: missed / 100, efficiency: max > 0 ? row.pointsFor / max : null });
  }
  return stats;
}
