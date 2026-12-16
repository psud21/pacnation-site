import type { ManagerSeason } from "../types";

type MaxScores = Record<number, Record<string, number>>;
declare const __SEASON_MAX_SCORES__: MaxScores;

/** Combine points before dividing. A missing season would distort the comparison. */
export function careerLineup(seasons: ManagerSeason[], maxScores = __SEASON_MAX_SCORES__) {
  let actual = 0;
  let maximum = 0;
  let weeks = 0;
  for (const season of seasons) {
    const max = maxScores[season.year]?.[season.teamId];
    if (max == null) return null;
    actual += Math.round(season.pointsFor * 100);
    maximum += Math.round(max * 100);
    weeks += season.wins + season.losses + season.ties;
  }
  if (!weeks || maximum <= 0) return null;
  return {
    points: actual / 100,
    max: maximum / 100,
    weeks,
    missedPerWeek: (maximum - actual) / 100 / weeks,
    efficiency: actual / maximum,
  };
}

export function efficiencyLabel(stats: ReturnType<typeof careerLineup>, digits = 2) {
  return stats ? `${(stats.efficiency * 100).toFixed(digits)}%` : "—";
}
