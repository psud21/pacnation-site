// Only publish winning performances. Keep the ESPN exports and identity mapping outside the site.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { bestStarter, schedules } from "../app/weeklyPrizes.ts";

export function espnWeek(box, mapping, week, rule) {
  const games = box.schedule.filter(g => g.matchupPeriodId === week);
  if (!games.length || games.some(g => !["HOME", "AWAY", "TIE"].includes(g.winner))) return;
  const positions = { 1: "QB", 2: "RB", 3: "WR", 4: "TE" };
  const seen = new Set();
  const candidates = [];
  const round = n => Math.round(n * 100) / 100;
  for (const team of games.flatMap(g => [g.home, g.away])) {
    const id = mapping.find(m => m.espn_team_id === team.teamId)?.manager_key;
    const entries = team.rosterForCurrentScoringPeriod?.entries;
    if (!id || seen.has(id) || !entries?.length) throw new Error("Incomplete ESPN week " + week);
    seen.add(id);
    const starters = entries.filter(e => [0, 2, 4, 6, 16, 23].includes(e.lineupSlotId));
    const total = starters.reduce((sum, e) => sum + e.playerPoolEntry.appliedStatTotal, 0);
    if (round(total) !== round(team.totalPoints)) throw new Error("Starter total mismatch in week " + week);
    const defense = starters.find(e => e.lineupSlotId === 16)?.playerPoolEntry.appliedStatTotal ?? null;
    for (const { lineupSlotId, playerPoolEntry: entry } of starters) {
      if (rule === "FLEX" ? lineupSlotId !== 23 : positions[entry.player.defaultPositionId] !== rule) continue;
      candidates.push({ id, defense, name: entry.player.fullName, points: round(entry.appliedStatTotal) });
    }
  }
  if (seen.size !== mapping.length || !candidates.length) throw new Error("Incomplete field in week " + week);
  return { rule, result: bestStarter(candidates) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , weeks, config] = process.argv;
  if (!weeks || !config) throw new Error("Provide the ESPN weeks directory and mapping file");
  const read = path => JSON.parse(readFileSync(path, "utf8"));
  const mapping = read(config).seasons["2026"];
  const { rotation, winners } = schedules[2026];
  const results = {};
  for (let week = 1; week <= winners.length; week++) {
    const path = join(weeks, "week_" + String(week).padStart(2, "0") + "_boxscores.json");
    if (!existsSync(path)) break;
    const row = espnWeek(read(path), mapping, week, rotation[(week - 1) % rotation.length]);
    if (!row) break;
    results[week] = row;
  }
  const target = new URL("../data/espn-prizes-2026.json", import.meta.url);
  if (Object.keys(results).length < Object.keys(read(target)).length) throw new Error("Snapshot has fewer completed weeks");
  writeFileSync(target, JSON.stringify(results, null, 2) + "\n");
}
