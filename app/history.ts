import type { ArchiveGame, ManagerProfile } from "./types";

export function isFinal(game: ArchiveGame) {
  return game.kind === "playoff" && (game.label === "Championship" || game.label === "Fantasy Super Bowl");
}

/** The season files use week and lexicographically sorted team IDs. Never use career IDs here. */
export function matchupRoute(game: ArchiveGame, managers: Map<string, ManagerProfile>) {
  const ids = game.teams.map(t => managers.get(t.managerId)?.seasons.find(s => s.year === game.year)?.teamId);
  const week = { view: "season", year: game.year, section: "Matchups", week: game.week };
  return ids.every(Boolean) ? { ...week, game: [game.week, ...ids.sort()].join("-") } : week;
}

export function titleRun(manager: ManagerProfile, year: number) {
  const titles = manager.seasons.filter(s => s.year <= year && s.final === 1);
  let streak = 0;
  while (titles.some(s => s.year === year - streak)) streak++;
  return { count: titles.length, streak };
}

/** Scores from one manager's perspective. Keep the actual archive game for deep links. */
export function meetingsFor(games: ArchiveGame[], id: string, opponent?: string) {
  return games.flatMap(game => {
    const a = game.teams.find(t => t.managerId === id);
    const b = game.teams.find(t => t.managerId !== id);
    if (!a || !b || (opponent && b.managerId !== opponent)) return [];
    return [{ game, a, b, margin: Math.round((a.score - b.score) * 100) / 100 }];
  }).sort((x, y) => x.game.year - y.game.year || x.game.week - y.game.week);
}

export type Meeting = ReturnType<typeof meetingsFor>[number];

export function championGames(games: ArchiveGame[], manager: ManagerProfile, year: number) {
  if (!manager.seasons.some(s => s.year === year && s.final === 1)) return [];
  return meetingsFor(games.filter(g => g.year === year && g.kind !== "consolation"), manager.id);
}
