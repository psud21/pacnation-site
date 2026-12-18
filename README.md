# PacNation League Archive — website

Sixteen seasons of PacNation fantasy football history (2010–2025), preserved
from NFL Fantasy. Live at **https://psud21.github.io/pacnation-site/**.

The site is a static React app with no server and no database: it reads the JSON
files in `public/data/`. Those files are **generated** by the private archive
repository ([psud21/pacnation-archive](https://github.com/psud21/pacnation-archive)),
which holds the raw NFL pages and the pipeline. Don't edit them by hand.

## Run locally

Requires Node.js 22.13+ (the deploy uses Node 24).

```powershell
npm ci
npm run dev       # http://localhost:5173
npm run build     # type-check, build to dist/, then generate dist/share/ pages
npm run preview   # serve dist/
node --experimental-strip-types --test tests/*.test.mjs
```

## Max Score

Standings and Yearbook calculate regular-season Max Score from each week's
starting players, bench and season-specific slot settings. Reserve players
are excluded. Filled slots must stay filled, even for negative scores. A
vacant slot may stay empty. Each player can start once, including at flex.

Missed points are the difference between optimal and actual player totals.
Adding that difference to official PF preserves scoring adjustments. Efficiency
is PF divided by Max Score. Missing weeks suppress a team's season metrics.
The archive test independently checks every week against the slots from a
full starting lineup using a separate assignment algorithm.

Managers → Lineup efficiency ranks careers by total regular-season PF divided
by total Max Score, using unrounded totals across every season played. The
minimum-seasons filter changes who qualifies without dropping any of their
seasons. A missing season total excludes that career from the ranking.
Vite computes team Max Scores when starting the dev server or building the
site so the Managers page doesn't download every season's lineups. Restart
the dev server after refreshing the archive.

## Weekly prizes

Record book → Weekly prizes covers Weeks 1–15 starting in 2021. Vite builds
`data/prizes.json` using the rotations and league sheet in `app/weeklyPrizes.ts`.
The NFL seasons use archived starters, official team totals and starting defense
as the tiebreaker. A week with missing results stays reported or pending.
Manager totals include verified and reported wins, excluding disputes and ties.
NFL player totals count verified individual prizes, including FLEX, across all
managers. Team weeks are excluded. ESPN names link to archived player profiles
only when the full name matches exactly one player.

The 2026 summary in `data/espn-prizes-2026.json` comes from the November 25
ESPN snapshot through Week 11. To refresh from a newer complete export, keep
the original weeks and mapping outside this repository and run
`node --experimental-strip-types scripts/espn-prizes.mjs <weeks-directory> <espn-mapping.json>`.
The importer checks each team's total and stops at the first undecided week.
It writes only the winning performances and public manager keys. Update the
sheet entries when a new winner is reported and check any discrepancies with
`node --experimental-strip-types --test tests/*.test.mjs` before building.

## Trade history

Record book → Trades shows a single row for each timestamp and team pair.
Vite builds `data/trades.json` from the weekly rosters and schedule. Only
starts for the receiving team in scheduled games count, beginning in the
trade week and ending at the first roster exit or the season's end. The
regular-season filter excludes playoffs and consolation games.

Trade Balance is `100 × (1 − |A − B| / (|A| + |B|))` for the two point
totals. A scoreless trade is unrated. The accompanying point gap gives the
size of the advantage in the league's scoring system that year.

The 2010 JSON transaction export begins in Week 6. The nine earlier trades
in `app/trades.ts` come from the original NFL transaction pages. Their week
fields were blank, so they use the first affected roster week, including
Week 1 for preseason trades. Both transaction views use the same supplement.
The tests check each team's count against the NFL owners page and check
all credited starts against the schedule, box scores, drops and later trades.

## Deploy

Every push to `main` runs `.github/workflows/pages.yml`, which builds the site
and publishes it to GitHub Pages; nothing else is needed. Pages is configured
under **Settings → Pages → Source: GitHub Actions**. The workflow sets
`VITE_SITE_URL` so the social preview image (`og.jpg`) uses an absolute URL.

## Share pages

The app routes with query strings, and chat apps fetch the same `index.html`
for every such URL, so a link preview can't differ per page. After the Vite
build, `scripts/share.mjs` writes one small HTML page per season, manager and
rivalry (221 in all) under `dist/share/`, such as `share/manager/manager-04/`.
Each carries its own title and description for link previews and forwards
visitors into the app. The **Share** buttons copy these links. Previews
currently all use `og.jpg`; per-page images would need an image renderer
added to the build.

## Update the data

In the archive repository:

```powershell
python -m src.rebuild --compare ..\pacnation-site\public\data
```

That rebuilds everything from the raw archive into `build/site-data/` and lists
what would change. To publish, copy that folder's contents over `public/data/`
here, commit and push. `.gitattributes` keeps the data files byte-for-byte so
the archive repository's CI can confirm the published site matches the archive.

## Code layout

| File | What it does |
|---|---|
| `index.html` | Page shell, meta tags and fonts |
| `app/main.tsx` | Mounts the app |
| `app/App.tsx` | Layout, rail and routing; loads `index.json`, `managers.json` and season files |
| `app/Home.tsx` | Home page with the championship replay, archive totals and classic games |
| `app/Championship.tsx`, `app/history.ts` | Champion’s weekly results, title streaks and shared box score links |
| `app/Timeline.tsx` | Season highlights, manager changes and editorial milestones from the archived settings |
| `app/Search.tsx` | ⌘K / Ctrl+K (or `/`) search across managers, team names, seasons and players |
| `app/Badge.tsx`, `app/motion.tsx` | Manager initials badges; count-up numbers, page fade and the sliding tab underline |
| `app/ShareButton.tsx`, `scripts/share.mjs` | Share links and the static share pages behind them |
| `app/season/Yearbook.tsx` | A printable one-page season yearbook (print or save as PDF) |
| `app/archive.tsx` | Shared context and the links between pages (manager, rivalry, player, season) |
| `app/data.ts` | Loads each JSON file once per visit |
| `app/managers/*.tsx` | Managers index, profiles and trophy cases, rivalry heatmap and pair comparisons |
| `app/players/Players.tsx` | Player search and player pages |
| `app/charts/*.tsx` | The finish-history strip and the standings-race chart (plain SVG/HTML, no chart library) |
| `app/useArchiveQuery.ts` | Keeps page state in the URL so links, reloads and Back/Forward work |
| `app/RecordBook.tsx` | All-time view: champions, careers, head-to-head, highs and activity |
| `app/season/*.tsx` | One component per season tab (Overview, Standings, Draft, Matchups, Transactions, Settings) |
| `app/types.ts` | Types for the JSON files in `public/data/` (definitions: `docs/DATA.md` in the archive repository) |
| `app/format.ts` | Number formatting and small shared helpers |
| `app/globals.css` | Shared styles and tokens. Feature styles for the championship, timeline and rivalries live in `app/history.css` |

### Styling

`app/globals.css` starts with the design tokens: every colour, text size,
radius and shadow, defined once in `:root`. Use a token (`var(--line-soft)`,
`var(--text-sm)`) rather than a literal value. Only the semantic palettes
(`.pos-*` draft positions, `.bin-*` finish classes, `.type-*` transaction
types) keep literal colours, in their own classes.

- **Text floor:** nothing renders below `--text-xs` (12px); unsized `<small>`
  elements are clamped to it.
- **Dark mode:** the dark values of the tokens live in one block near the end
  of `globals.css` (`:root[data-theme="dark"]`, screen only, so printing stays
  light). A script in `index.html` sets the theme before first paint from the
  saved choice (`localStorage` key `pn-theme`), else the device setting;
  `ThemeToggle` switches it. Add a dark value for any new token.
- **Links between pages** use `.archive-link` (via the `Link`, `ManagerLink`,
  `PlayerLink` and `RivalryLink` components). Their underline is blended from
  the text colour, so it shows on cream and navy alike.

### URL parameters

| Parameter | Values | Meaning |
|---|---|---|
| `view` | `home` (default), `timeline`, `rivalries`, `all-time`, `season`, `yearbook`, `managers`, `manager`, `rivalry`, `players`, `player` | Which page |
| `replay` | `1` | On a season's Standings tab, start the week-by-week replay |
| `id` | manager key (`manager-07`) or NFL player ID | The manager or player shown |
| `a`, `b` | manager keys | The two sides of a rivalry |
| `year` | `2010`–`2025` | Season, timeline or yearbook (defaults to the latest) |
| `section` on `view=all-time` | `Trades`, `Prizes`, or omitted for records | Record book tab. Prizes accepts `year` from 2021 to 2026. |
| `by`, `scope` on Weekly prizes | `managers` or `players`, `season` or `all` | Leaderboard grouping and season range |
| `section` | `Overview`, `Standings`, `Draft`, `Matchups`, `Transactions`, `Settings` | Season tab |
| `week`, `game` | week number, matchup ID | Selected matchup on the Matchups tab |
| `round` | `0` (all) or a round number | Draft board filter |

Search boxes and the transaction type filter are not in the URL; they reset when
you change tab or season.
