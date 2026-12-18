import type { ManagerProfile, Player, SeasonData } from "./types";

type Rule = "QB" | "RB" | "WR" | "TE" | "FLEX" | "TEAM";

// Each five-week rotation runs three times. Numbers are the site's manager ID suffixes.
export const schedules: Record<number, { rotation: Rule[]; winners: (number | null)[] }> = {
  2021: { rotation: ["TEAM", "WR", "RB", "QB", "FLEX"], winners: [7, 2, 2, 3, 7, 20, 2, 7, 14, 1, 4, 10, 14, 7, 21] },
  2022: { rotation: ["QB", "RB", "WR", "FLEX", "TEAM"], winners: [21, 6, 21, 14, 20, 14, 1, 14, 3, 21, 21, 1, 23, 21, 6] },
  2023: { rotation: ["QB", "RB", "WR", "FLEX", "TEAM"], winners: [3, 6, 14, 2, 1, 3, 21, 23, 6, 23, 1, 20, 1, 6, 21] },
  2024: { rotation: ["QB", "RB", "WR", "FLEX", "TE"], winners: [23, 10, 21, 20, 21, 3, 4, 1, 20, 1, 20, 6, 6, 3, 20] },
  2025: { rotation: ["QB", "RB", "WR", "FLEX", "TE"], winners: [3, 21, 14, 10, 24, 2, 24, 4, 24, 23, 3, 14, 3, 24, 23] },
  2026: { rotation: ["QB", "TE", "WR", "RB", "FLEX"], winners: [4, 23, 2, 14, 21, 21, 10, 10, 6, 21, 10, 24, 2, 24, null] },
};

type Candidate = {
  id: string;
  name: string;
  points: number;
  defense: number | null;
  game?: string;
  playerId?: string;
};
type Result = (Candidate & { tiebreak?: boolean }) | "tie" | undefined;

export type Prize = {
  year: number;
  week: number;
  rule: Rule;
  reported?: string;
  winner?: Candidate & { tiebreak?: boolean };
  status: "Verified" | "Reported" | "Pending" | "Disputed" | "Tied";
};

export function playerPrizeTotals(prizes: Prize[]) {
  const totals = new Map<string, { name: string; playerId?: string; wins: number }>();
  for (const { rule, winner, status } of prizes) {
    if (status !== "Verified" || rule === "TEAM" || !winner) continue;
    const { playerId, name } = winner;
    // New ESPN players can win before their first archived NFL season.
    const key = playerId ?? "name:" + name;
    const row = totals.get(key);
    if (row) row.wins++;
    else totals.set(key, { name, playerId, wins: 1 });
  }
  return [...totals.values()].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name));
}

export function bestStarter(candidates: Candidate[]): Result {
  if (!candidates.length) return;
  const high = Math.max(...candidates.map(c => c.points));
  const leaders = candidates.filter(c => c.points === high);
  // Two starters for one manager can share the high score.
  const owners = [...new Map(leaders.map(c => [c.id, c])).values()];
  if (owners.length === 1) return owners[0];
  if (owners.some(c => c.defense == null)) return "tie";
  const best = Math.max(...owners.map(c => c.defense!));
  const winners = owners.filter(c => c.defense === best);
  return winners.length === 1 ? { ...winners[0], tiebreak: true } : "tie";
}

export function archivedResult(season: SeasonData, week: number, rule: Rule,
  owners: Map<string, string>, names: Map<string, string>): Result {
  const games = season.matchups.filter(g => g.week === week);
  const lineups = new Map(season.lineups.filter(l => l.week === week).map(l => [l.teamId, l.players]));
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const game of games) {
    for (const team of game.teams) {
      const id = owners.get(team.teamId);
      const starters = lineups.get(team.teamId)?.filter(p => p.starter);
      if (!id || team.score == null || !starters?.length || seen.has(id)) return;
      seen.add(id);
      const defense = starters.find(p => p.slot === "DEF")?.points ?? null;
      const entry = { id, defense, game: game.id };
      if (rule === "TEAM") {
        candidates.push({ ...entry, name: team.team, points: team.score });
        continue;
      }
      for (const player of starters) {
        const flex = ["R/W/T", "W/R", "FLEX"].includes(player.slot.replace(/\s/g, ""));
        const position = player.playerInfo?.split(" ")[0] || (flex ? undefined : player.slot);
        if (!position && rule !== "FLEX") return;
        if (rule === "FLEX" ? !flex : position !== rule) continue;
        if (player.points == null) return;
        const playerId = names.has(player.playerId) ? player.playerId : undefined;
        candidates.push({ ...entry, playerId, name: names.get(player.playerId) ?? player.player, points: player.points });
      }
    }
  }
  // Never certify a partial week.
  if (seen.size === season.managers.length) return bestStarter(candidates);
}

export function weeklyPrizes(seasons: Map<number, SeasonData>, managers: ManagerProfile[], players: Player[],
  espn: Record<number, { rule: Rule; result: Result }>): Prize[] {
  const names = new Map(players.map(p => [p.id, p.name]));
  // ESPN results have names only. Never link a shared name to an arbitrary profile.
  const uniqueIds = new Map<string, string | undefined>();
  for (const p of players) uniqueIds.set(p.name, uniqueIds.has(p.name) ? undefined : p.id);
  const prizes: Prize[] = [];
  for (const [key, { rotation, winners }] of Object.entries(schedules)) {
    const year = Number(key);
    const season = seasons.get(year);
    const owners = new Map<string, string>();
    for (const m of managers) for (const s of m.seasons) if (s.year === year) owners.set(s.teamId, m.id);
    winners.forEach((number, i) => {
      const week = i + 1;
      const rule = rotation[i % rotation.length];
      const reported = number == null ? undefined : "manager-" + String(number).padStart(2, "0");
      const snapshot = year === 2026 ? espn[week] : undefined;
      const result = season ? archivedResult(season, week, rule, owners, names)
        : snapshot?.rule === rule ? snapshot.result : undefined;
      let winner = result === "tie" ? undefined : result;
      if (!season && winner && rule !== "TEAM") {
        winner = { ...winner, playerId: uniqueIds.get(winner.name) };
      }
      const status = result === "tie" ? "Tied"
        : winner ? reported && reported !== winner.id ? "Disputed" : "Verified"
        : reported ? "Reported" : "Pending";
      prizes.push({ year, week, rule, reported, winner, status });
    });
  }
  return prizes;
}
