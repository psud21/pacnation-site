import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { archivedResult, bestStarter, playerPrizeTotals, weeklyPrizes } from "../app/weeklyPrizes.ts";
import { espnWeek } from "../scripts/espn-prizes.mjs";

const read = file => JSON.parse(readFileSync(new URL("../" + file + ".json", import.meta.url), "utf8"));

test("six rotations reconcile 75 NFL and 11 completed ESPN weeks", () => {
  const seasons = new Map([2021, 2022, 2023, 2024, 2025].map(y => [y, read("public/data/seasons/" + y)]));
  const managers = read("public/data/managers").managers;
  const players = read("public/data/players").players;
  const espn = read("data/espn-prizes-2026");
  const rows = weeklyPrizes(seasons, managers, players, espn);
  assert.equal(rows.length, 90);
  for (const row of rows.slice(0, 86)) {
    assert.equal(row.status, "Verified", row.year + " week " + row.week);
    assert.equal(row.winner.id, row.reported);
    assert.ok(managers.some(m => m.id === row.reported));
    if (row.year < 2026) {
      assert.ok(seasons.get(row.year).matchups.some(g => g.id === row.winner.game && g.week === row.week));
    }
  }
  assert.equal(rows[0].winner.points, 163.1);
  assert.equal(rows[0].rule, "TEAM");
  assert.equal(rows[59].rule, "TE");
  assert.equal(rows[76].rule, "TE");
  assert.equal(rows[85].winner.name, "Dak Prescott");
  for (const row of rows.slice(86)) {
    if (espn[row.week]) assert.equal(row.status, "Verified");
  }
  const throughWeek11 = Object.fromEntries(Object.entries(espn).filter(([week]) => Number(week) <= 11));
  const partial = weeklyPrizes(seasons, managers, players, throughWeek11);
  const totals = playerPrizeTotals(partial);
  assert.equal(totals.length, 54);
  assert.equal(totals.reduce((sum, p) => sum + p.wins, 0), 77);
  assert.deepEqual(totals.slice(0, 2).map(p => [p.name, p.wins]), [["Josh Allen", 4], ["Patrick Mahomes", 4]]);
  assert.equal(playerPrizeTotals(partial.filter(p => p.year === 2021)).reduce((sum, p) => sum + p.wins, 0), 12);
  assert.equal(totals.find(p => p.name === "Jahmyr Gibbs").wins, 3);
  assert.equal(partial[79].winner.playerId, "2569747");
  assert.equal(totals.find(p => p.name === "Emmett Johnson").wins, 1);
  assert.deepEqual(partial.slice(86).map(r => [r.rule, r.reported, r.status, r.winner]), [
    ["TE", "manager-24", "Reported", undefined], ["WR", "manager-02", "Reported", undefined],
    ["RB", "manager-24", "Reported", undefined], ["FLEX", undefined, "Pending", undefined],
  ]);
  espn[1].result.id = "manager-02";
  assert.equal(weeklyPrizes(seasons, managers, players, espn)[75].status, "Disputed");
});

test("NFL players keep FLEX wins across managers and exclude team and unverified prizes", () => {
  const winner = { name: "Same Name", id: "one", playerId: "a" };
  const row = { rule: "RB", status: "Verified", winner };
  const totals = playerPrizeTotals([
    row, { ...row, rule: "FLEX", winner: { ...winner, id: "two" } },
    { ...row, winner: { ...winner, playerId: "b" } },
    { ...row, rule: "TEAM" }, { ...row, status: "Disputed" },
    { status: "Reported", reported: "one" }, { status: "Pending" }, { status: "Tied" },
  ]);
  assert.deepEqual(totals.map(p => [p.playerId, p.wins]), [["a", 2], ["b", 1]]);
});

test("a shared ESPN name cannot pick a profile arbitrarily", () => {
  const players = ["a", "b"].map(id => ({ id, name: "Same Name" }));
  const espn = { 1: { rule: "QB", result: { id: "manager-04", name: "Same Name" } } };
  const rows = weeklyPrizes(new Map(), [], players, espn);
  assert.deepEqual(playerPrizeTotals(rows), [{ name: "Same Name", playerId: undefined, wins: 1 }]);
});

test("positional awards include FLEX, FLEX excludes ordinary starters, TEAM uses official totals", () => {
  const starter = (slot, playerInfo, points) => ({ slot, playerInfo, starter: true, points });
  const season = {
    managers: [{}, {}],
    matchups: [{ week: 1, id: "game", teams: [{ teamId: "a", score: 101 }, { teamId: "b", score: 90 }] }],
    lineups: [
      { teamId: "a", requestedTeamId: "b", week: 1, players: [
        starter("R/W/ T", "RB - PHI", 30), starter("WR", "WR - DEN", 40),
        { ...starter("BN", "RB - SEA", 80), starter: false },
      ] },
      { teamId: "b", week: 1, players: [starter("RB", "RB - NYG", 18), starter("R/W/ T", "TE - KC", 32)] },
    ],
  };
  const result = rule => archivedResult(season, 1, rule, new Map([["a", "one"], ["b", "two"]]), new Map());
  assert.equal(result("RB").points, 30);
  assert.equal(result("FLEX").points, 32);
  assert.equal(result("TE").id, "two");
  assert.equal(result("TEAM").points, 101);
  season.lineups.pop();
  assert.equal(result("RB"), undefined);
});

test("only tied managers need starting defense and unresolved ties stay open", () => {
  const a = { id: "a", points: 25, defense: -2 };
  const b = { id: "b", points: 25, defense: 0 };
  assert.deepEqual(bestStarter([a, b, { id: "c", points: 24, defense: 20 }]), { ...b, tiebreak: true });
  assert.equal(bestStarter([a, { ...b, defense: -2 }]), "tie");
  assert.equal(bestStarter([a, { ...b, defense: null }]), "tie");
  assert.equal(bestStarter([a, a]).id, "a");
});

test("ESPN snapshot skips unfinished games, checks totals and excludes bench and IR", () => {
  const entry = (lineupSlotId, appliedStatTotal) => ({
    lineupSlotId, playerPoolEntry: { appliedStatTotal, player: { defaultPositionId: 2, fullName: "RB" } },
  });
  const team = (teamId, points) => ({
    teamId, totalPoints: points, rosterForCurrentScoringPeriod: {
      entries: [entry(23, points), entry(20, 99), entry(21, 75)],
    },
  });
  const game = { matchupPeriodId: 4, winner: "UNDECIDED", home: team(1, 17.3), away: team(2, 16) };
  const mapping = [1, 2].map(n => ({ espn_team_id: n, manager_key: "owner" + n }));
  const check = () => espnWeek({ schedule: [game] }, mapping, 4, "RB");
  assert.equal(check(), undefined);
  game.winner = "HOME";
  assert.equal(check().result.points, 17.3);
  game.home.totalPoints = 33;
  assert.throws(check, /total mismatch/);
});
