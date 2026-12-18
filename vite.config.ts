import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { lineupStats } from "./app/maxScore";
import { tradeReports, type TradeReport } from "./app/trades";
import { schedules, weeklyPrizes } from "./app/weeklyPrizes";
import type { LeagueIndex, SeasonData } from "./app/types";

// Only ship team totals to the Managers page, not every archived player and week.
const archive = (file: string) => JSON.parse(readFileSync(new URL(`./public/data/${file}.json`, import.meta.url), "utf8"));
const league: LeagueIndex = archive("index");
const { players } = archive("players");
const trades: TradeReport[] = [];
const prizeSeasons = new Map<number, SeasonData>();
const maxScores = Object.fromEntries(league.seasons.map(({ year }) => {
  const season: SeasonData = archive(`seasons/${year}`);
  if (schedules[year]) prizeSeasons.set(year, season);
  trades.push(...tradeReports(season, players));
  const totals = [...lineupStats(season)].map(([teamId, stats]) => [teamId, stats.max]);
  return [year, Object.fromEntries(totals)];
}));
const espn = JSON.parse(readFileSync(new URL("./data/espn-prizes-2026.json", import.meta.url), "utf8"));
const reports = {
  trades: JSON.stringify(trades),
  prizes: JSON.stringify(weeklyPrizes(prizeSeasons, archive("managers").managers, players, espn)),
};

export default defineConfig({
  base: "./",
  define: {
    __SEASON_MAX_SCORES__: JSON.stringify(maxScores),
    "import.meta.env.VITE_SITE_URL": JSON.stringify(process.env.VITE_SITE_URL?.replace(/\/$/, "") || "."),
  },
  plugins: [react(), {
    name: "record-book-reports",
    configureServer(server) {
      for (const [name, source] of Object.entries(reports)) {
        server.middlewares.use(`/data/${name}.json`, (_req, res) => {
          res.setHeader("Content-Type", "application/json");
          res.end(source);
        });
      }
    },
    generateBundle() {
      for (const [name, source] of Object.entries(reports)) {
        this.emitFile({ type: "asset", fileName: `data/${name}.json`, source });
      }
    },
  }],
});
