import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { lineupStats } from "./app/maxScore";
import type { LeagueIndex, SeasonData } from "./app/types";

// Only ship team totals to the Managers page, not every archived player and week.
const archive = (file: string) => JSON.parse(readFileSync(new URL(`./public/data/${file}.json`, import.meta.url), "utf8"));
const league: LeagueIndex = archive("index");
const maxScores = Object.fromEntries(league.seasons.map(({ year }) => {
  const season: SeasonData = archive(`seasons/${year}`);
  const totals = [...lineupStats(season)].map(([teamId, stats]) => [teamId, stats.max]);
  return [year, Object.fromEntries(totals)];
}));

export default defineConfig({
  base: "./",
  define: {
    __SEASON_MAX_SCORES__: JSON.stringify(maxScores),
    "import.meta.env.VITE_SITE_URL": JSON.stringify(process.env.VITE_SITE_URL?.replace(/\/$/, "") || "."),
  },
  plugins: [react()],
});
