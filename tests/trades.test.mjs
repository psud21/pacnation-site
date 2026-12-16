import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupTrades, scoreTrade, tradeBalance, tradeReports } from "../app/trades.ts";

const archive = name => JSON.parse(readFileSync(new URL("../public/data/" + name + ".json", import.meta.url), "utf8"));
const { players } = archive("players");
const reports = year => tradeReports(archive("seasons/" + year), players);

test("balance is symmetric, proportional and leaves scoreless deals unrated", () => {
  assert.equal(tradeBalance(0, 0), null);
  assert.equal(tradeBalance(10, 10), 100);
  assert.equal(tradeBalance(60, 40), 80);
  assert.equal(tradeBalance(4, 6), 80);
  assert.equal(tradeBalance(0, 50), 0);
  assert.equal(tradeBalance(-2, 4), 0);
});

test("two same-minute trades, multi-player packages and different names for the same ID", () => {
  const trades = reports(2023);
  assert.equal(trades.length, 6);
  assert.equal(new Set(trades.map(t => t.date)).size, 4);
  const participants = trades.flatMap(t => t.sides.flatMap(s => s.players));
  assert.equal(participants.find(p => p.name === "Gabe Davis").id, "2563602");
  assert.equal(participants.find(p => p.name === "Keenan Allen").id, "2540154");
  assert.equal(participants.find(p => p.name === "Tee Higgins").id, "2563731");
});

test("the 2010 supplement restores nine deals and is safe if the data export catches up", () => {
  const season = archive("seasons/2010");
  assert.equal(tradeReports(season, players).length, 10);
  const trade = groupTrades(season).find(t => t.kind === "trade" && t.date.startsWith("Aug 31"));
  assert.equal(trade.week, 1);
  for (const [i, side] of trade.sides.entries()) {
    season.transactions.push({ type: "Trade", date: trade.date, week: 1, from: trade.sides[1-i].team,
      to: side.team, players: side.players[0].text, by: "" });
  }
  assert.equal(tradeReports(season, players).length, 10);
});

test("trade-week starts count, bench, byes and later pickups do not, postseason is optional", () => {
  const deal = reports(2025).find(t => t.date.startsWith("Sep 27"));
  const all = scoreTrade(deal, false);
  assert.deepEqual(all.sides.map(s => s.points), [3, 270.7]);
  assert.equal(all.gap, 267.7);
  assert.equal(all.balance.toFixed(1), "2.2");
  assert.deepEqual(scoreTrade(deal, true).sides.map(s => s.points), [3, 241.8]);
  const players = reports(2020).flatMap(t => t.sides.flatMap(s => s.players));
  assert.deepEqual(players.find(p => p.name === "Devin Singletary").starts.map(s => s.week), [9, 10]);
  const flipped = reports(2013).filter(t => t.week === 9).flatMap(t => t.sides.flatMap(s => s.players))
    .filter(p => p.name === "Jordy Nelson");
  assert.deepEqual(flipped.map(p => p.starts.length), [6, 0]);
});

test("each team's count matches the NFL counters and each return matches starts before the next transaction", () => {
  let deals = 0, transfers = 0;
  for (const { year } of archive("index").seasons) {
    const season = archive("seasons/" + year);
    const trades = tradeReports(season, players);
    const credited = new Set();
    const owners = trades.flatMap(t => t.sides.map(s => s.teamId));
    for (const m of season.managers) {
      assert.equal(owners.filter(id => id === m.teamId).length, m.trades, year + " " + m.team);
    }
    deals += trades.length;
    for (const [index, trade] of trades.entries()) {
      for (const side of trade.sides) {
        for (const player of side.players) {
          transfers++;
          const id = player.id;
          const drops = season.transactions.filter(t => t.type === "Drop" && t.playerId === id && t.from === side.team && t.week >= trade.week);
          // Trades appear newest first. A player can move twice before Sunday's games.
          const onward = trades.slice(0, index).filter(t => t.sides.some(s => s.teamId !== side.teamId && s.players.some(p => p.id === id)));
          const exit = Math.min(...[...drops, ...onward].map(t => t.week));
          const starts = [];
          for (const game of season.matchups) {
            if (game.week < trade.week || game.week >= exit || !game.teams.some(t => t.teamId === side.teamId)) continue;
            const lineup = season.lineups.find(l => l.week === game.week && l.teamId === side.teamId);
            const starter = lineup.players.find(p => p.playerId === id && p.starter);
            if (!starter) continue;
            const key = game.week + "/" + id;
            assert.ok(!credited.has(key), "double credit " + year + "/" + key);
            credited.add(key);
            starts.push({ week: game.week, points: starter.points });
          }
          assert.deepEqual(player.starts, starts, year + " " + player.name);
        }
      }
    }
  }
  assert.equal(deals, 75);
  assert.equal(transfers, 198);
});
