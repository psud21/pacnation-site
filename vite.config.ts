import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { lineupStats } from "./app/maxScore";
import { tradeReports, type TradeReport } from "./app/trades";
import type { LeagueIndex, SeasonData } from "./app/types";

// Only ship team totals to the Managers page, not every archived player and week.
const archive = (file: string) => JSON.parse(readFileSync(new URL(`./public/data/${file}.json`, import.meta.url), "utf8"));
const league: LeagueIndex = archive("index");
const { players } = archive("players");
const trades: TradeReport[] = [];
const maxScores = Object.fromEntries(league.seasons.map(({ year }) => {
  const season: SeasonData = archive(`seasons/${year}`);
  trades.push(...tradeReports(season, players));
  const totals = [...lineupStats(season)].map(([teamId, stats]) => [teamId, stats.max]);
  return [year, Object.fromEntries(totals)];
}));
const tradeData = JSON.stringify(trades);

export default defineConfig({
  base: "./",
  define: {
    __SEASON_MAX_SCORES__: JSON.stringify(maxScores),
    "import.meta.env.VITE_SITE_URL": JSON.stringify(process.env.VITE_SITE_URL?.replace(/\/$/, "") || "."),
  },
  plugins: [react(), {
    name: "trade-report",
    configureServer(server) {
      server.middlewares.use("/data/trades.json", (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.end(tradeData);
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "data/trades.json", source: tradeData });
    },
  }],
});
