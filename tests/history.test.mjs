import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { championGames, isFinal, matchupRoute, meetingsFor, titleRun } from "../app/history.ts";

const read = file => JSON.parse(readFileSync(new URL("../public/data/" + file + ".json", import.meta.url), "utf8"));
const { seasons } = read("index");
const { games } = read("games");
const managers = new Map(read("managers").managers.map(m => [m.id, m]));

test("every box score link resolves to the right matchup in the season file", () => {
  for (const { year } of seasons) {
    const season = read("seasons/" + year);
    const matches = new Map(season.matchups.map(m => [m.id, m]));
    for (const game of games.filter(g => g.year === year)) {
      const route = matchupRoute(game, managers);
      const match = matches.get(route.game);
      assert.ok(match, JSON.stringify(route));
      assert.equal(match.week, route.week);
      for (const t of game.teams) {
        assert.ok(match.teams.some(side => side.team === t.team && side.score === t.score));
      }
    }
  }
});

test("each title has one trophy and the replay ends with the correct final", () => {
  for (const season of seasons) {
    const winners = [...managers.values()].filter(m => m.seasons.some(s => s.year === season.year && s.final === 1));
    assert.equal(winners.length, 1);
    const series = championGames(games, winners[0], season.year);
    assert.equal(series.filter(m => isFinal(m.game)).length, 1);
    assert.ok(isFinal(series.at(-1).game));
    assert.equal(series.at(-1).a.team, season.champion);
    assert.ok(series.at(-1).margin > 0);
    assert.ok(series.every((m, i) => m.game.kind !== "consolation" && (!i || m.game.week > series[i - 1].game.week)));
  }
});

test("title counts stop at the selected year and streaks reset", () => {
  const manager = managers.get("manager-04");
  assert.deepEqual(titleRun(manager, 2013), { count: 3, streak: 3 });
  assert.deepEqual(titleRun(manager, 2016), { count: 4, streak: 1 });
  assert.deepEqual(titleRun(manager, 2025), { count: 6, streak: 2 });
});

test("every heatmap record agrees with the rivalry from the row manager's perspective", () => {
  for (const p of read("all-time").eras.all.headToHead) {
    const gamesPlayed = meetingsFor(games, p.managerId, p.opponentId).filter(m => m.game.kind === "regular");
    assert.equal(gamesPlayed.filter(m => m.margin > 0).length, p.wins);
    assert.equal(gamesPlayed.filter(m => m.margin < 0).length, p.losses);
    assert.equal(gamesPlayed.filter(m => m.margin === 0).length, p.ties);
  }
});

test("same-manager pairs are empty, and playoff and consolation games remain distinct", () => {
  assert.deepEqual(meetingsFor(games, "manager-04", "manager-04"), []);
  const meetings = meetingsFor(games, "manager-04", "manager-21").filter(m => m.game.year <= 2025);
  assert.equal(meetings.filter(m => m.game.kind === "consolation").length, 1);
  assert.equal(meetings.filter(m => m.game.kind === "playoff").length, 1);
  assert.equal(meetings.at(-1).margin, 35.7);
});
