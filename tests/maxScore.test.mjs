import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bestLineup, lineupStats, startingSlots } from "../app/maxScore.ts";

const archive = name => JSON.parse(readFileSync(new URL("../public/data/" + name + ".json", import.meta.url), "utf8"));
const line = (slot, pos, points, playerId) => ({
  slot, playerInfo: pos + " - PHI", points, playerId, starter: !["BN", "RES"].includes(slot),
});
const slots = (...labels) => startingSlots(labels.map(label => ({ label, value: "1" })));

test("one quarterback gains 12, never stacks two backups or counts reserve", () => {
  const players = [line("QB", "QB", 14, "a"), line("BN", "QB", 26, "b"), line("BN", "QB", 24, "c"), line("RES", "QB", 40, "d")];
  const result = bestLineup({ players }, slots("Quarterback"));
  assert.deepEqual(result, { missed: 12, start: [players[1]], sit: [players[0]] });
});

test("flex eligibility changes with the league rules and allows moving a starter between slots", () => {
  const players = [line("RB", "RB", 2, "a"), line("W/R", "RB", 8, "b"), line("BN", "WR", 15, "c"), line("BN", "TE", 20, "d")];
  const old = bestLineup({ players }, slots("Running Back", "Wide Receiver / Running Back"));
  assert.deepEqual(old, { missed: 13, start: [players[2]], sit: [players[0]] });
  players[1].slot = "R/W/ T";
  const modern = bestLineup({ players }, slots("Running Back", "Running Back / Wide Receiver / Tight End"));
  assert.deepEqual(modern, { missed: 18, start: [players[3]], sit: [players[0]] });
});

test("negative scores must be replaced, vacancies can be filled, and ties preserve the starters", () => {
  const players = [line("DEF", "DEF", -4, "a"), line("BN", "K", 7, "b"), line("BN", "DEF", -4, "c")];
  const rules = slots("Defensive Team", "Kicker");
  assert.deepEqual(bestLineup({ players }, rules), { missed: 7, start: [players[1]], sit: [] });
  players[2].points = -1;
  assert.equal(bestLineup({ players }, rules).missed, 10);
});

test("weekly scores use official points, exclude playoffs and suppress incomplete season totals", () => {
  const season = {
    settings: [{ label: "Quarterback", value: "1" }],
    playoffs: [{ week: 2 }],
    standings: [{ teamId: "1", pointsFor: 16, wins: 1, ties: 0, losses: 0 }],
    matchups: [1, 2].map(week => ({ week, id: String(week), teams: [{ teamId: "1", score: 16 }] })),
    lineups: [1, 2].map(week => ({ week, teamId: "1", players: [line("QB", "QB", 14, "a"), line("BN", "QB", 26, "b")] })),
  };
  const { weeks, max, missed, efficiency } = lineupStats(season).get("1");
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].max, 28);
  assert.equal(max, 28);
  assert.equal(missed, 12);
  assert.equal(efficiency, 16 / 28);
  season.lineups[0].players[1].points = null;
  assert.equal(lineupStats(season).size, 0);
  season.lineups.shift();
  assert.equal(lineupStats(season).size, 0);
});

// Independent check using player-by-player assignment to all possible slot masks.
// Read the actual slot names from a full box score instead of the settings parser.
function referenceMissed(players, template) {
  const filled = players.filter(p => p.starter).map(p => p.slot);
  const eligible = template.map(slot => {
    if (slot === "W/R") return ["WR", "RB"];
    if (slot === "R/W/ T") return ["RB", "WR", "TE"];
    return [slot];
  });
  const dp = new Float64Array(1 << template.length).fill(-Infinity);
  dp[0] = 0;
  let required = 0;
  template.forEach((slot, index) => {
    const match = filled.indexOf(slot);
    if (match < 0) return;
    filled.splice(match, 1);
    required |= 1 << index;
  });
  assert.equal(filled.length, 0);
  let actual = 0;
  for (const player of players) {
    if (player.slot === "RES") continue;
    const points = Math.round(player.points * 100);
    if (player.starter) actual += points;
    const pos = player.playerInfo.split(" ")[0];
    const choices = eligible.flatMap((options, i) => options.includes(pos) ? [1 << i] : []);
    for (let mask = dp.length - 1; mask >= 0; mask--) {
      if (!Number.isFinite(dp[mask])) continue;
      for (const bit of choices) {
        if (!(mask & bit)) dp[mask | bit] = Math.max(dp[mask | bit], dp[mask] + points);
      }
    }
  }
  const best = dp.reduce((n, points, mask) => (mask & required) === required ? Math.max(n, points) : n, -Infinity);
  return (best - actual) / 100;
}

test("every regular-season lineup matches an independent optimizer, and weekly scores reconcile to PF", () => {
  for (const { year } of archive("index").seasons) {
    const season = archive("seasons/" + year);
    const stats = lineupStats(season);
    const template = season.lineups.map(l => l.players.filter(p => p.starter).map(p => p.slot))
      .sort((a, b) => b.length - a.length)[0];
    assert.equal(stats.size, season.standings.length, String(year));
    for (const team of season.standings) {
      const result = stats.get(team.teamId);
      assert.equal(result.weeks.length, team.wins + team.losses + team.ties);
      let sum = 0;
      for (const week of result.weeks) {
        const { players } = season.lineups.find(l => l.week === week.week && l.teamId === team.teamId);
        const expected = referenceMissed(players, template);
        assert.equal(week.missed, expected, [year, team.team, week.week].join(" / "));
        assert.equal(Math.round(100 * week.max), Math.round(100 * (week.actual + expected)));
        sum += week.max;
      }
      assert.equal(result.max, Math.round(sum * 100) / 100);
      assert.equal(result.missed, Math.round((result.max - team.pointsFor) * 100) / 100);
      assert.equal(result.efficiency, team.pointsFor / result.max);
    }
  }
});
