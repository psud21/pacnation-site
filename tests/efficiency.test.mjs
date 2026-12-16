import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { careerLineup, efficiencyLabel } from "../app/managers/efficiency.ts";
import { lineupStats } from "../app/maxScore.ts";

const archive = name => JSON.parse(readFileSync(new URL("../public/data/" + name + ".json", import.meta.url), "utf8"));

test("career efficiency weights actual points by total maximum across seasons and team changes", () => {
  const seasons = [
    { year: 2011, teamId: "2", pointsFor: 80, wins: 1, losses: 0, ties: 0 },
    { year: 2015, teamId: "4", pointsFor: 270, wins: 1, losses: 1, ties: 1 },
  ];
  const scores = { 2011: { 2: 100, 4: 50 }, 2015: { 2: 200, 4: 300 } };
  const career = careerLineup(seasons, scores);
  assert.deepEqual(career, { points: 350, max: 400, weeks: 4, missedPerWeek: 12.5, efficiency: 0.875 });
  assert.equal(efficiencyLabel(career), "87.50%");
  assert.equal(careerLineup(seasons, { 2011: scores[2011] }), null);
  assert.equal(careerLineup(seasons, { ...scores, 2015: { 2: 200 } }), null);
  assert.equal(careerLineup([], scores), null);
  assert.equal(efficiencyLabel(null), "—");
});

test("all managers reconcile to the weekly box scores and season standings", () => {
  const scores = {};
  const weekly = new Map();
  for (const { year } of archive("index").seasons) {
    scores[year] = {};
    for (const [id, stats] of lineupStats(archive("seasons/" + year))) {
      scores[year][id] = stats.max;
      weekly.set(year + "/" + id, stats.weeks);
    }
  }
  for (const manager of archive("managers").managers) {
    const weeks = manager.seasons.flatMap(s => {
      const key = s.year + "/" + s.teamId;
      const entries = weekly.get(key);
      assert.ok(entries, key);
      weekly.delete(key);
      const single = careerLineup([s], scores);
      assert.equal(single.points, s.pointsFor);
      assert.equal(single.max, scores[s.year][s.teamId]);
      return entries;
    });
    const actual = weeks.reduce((n, w) => n + Math.round(100 * w.actual), 0);
    const optimal = weeks.reduce((n, w) => n + Math.round(100 * w.max), 0);
    const career = careerLineup(manager.seasons, scores);
    assert.equal(career.weeks, weeks.length, manager.label);
    assert.equal(career.efficiency, actual / optimal, manager.label);
    assert.equal(career.missedPerWeek, (optimal - actual) / 100 / weeks.length, manager.label);
  }
  assert.equal(weekly.size, 0, "each archived team-season belongs to one manager");
});
