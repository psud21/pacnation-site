import type { Player, SeasonData, Transaction } from "./types";

// The published 2010 transaction log starts in week 6. Recovered from the NFL
// archive, deep/20260714T134254Z/2010/transactions_offset_{00641,00801,
// 00821,00841,00861,00921,00941}.html. Blank week fields were mapped to the
// first affected roster week (preseason = week 1). Team IDs are season-local.
const earlyTrades = [
  { date: "Oct 9, 12:34am", week: 5, a: "1", b: "7",
    toA: "Justin Forsett RB - SEA", toB: "New England Patriots DEF" },
  { date: "Sep 26, 12:33am", week: 3, a: "3", b: "9",
    toA: "Antonio Gates TE - LAC IR", toB: "Vernon Davis TE - SF Brandon Marshall WR - MIA" },
  { date: "Sep 24, 12:30am", week: 3, a: "1", b: "4",
    toA: "Michael Bush RB - LV", toB: "John Carlson TE - SEA" },
  { date: "Sep 23, 12:42am", week: 3, a: "1", b: "7",
    toA: "Thomas Jones RB - KC Brandon Lloyd WR - DEN", toB: "Felix Jones RB - DAL Jason Witten TE - DAL Lee Evans WR - BUF IR" },
  { date: "Sep 22, 12:31am", week: 3, a: "5", b: "10",
    toA: "Jacoby Jones WR - HOU", toB: "DeAngelo Williams RB - CAR IR" },
  { date: "Sep 18, 12:24am", week: 2, a: "1", b: "2",
    toA: "Ronnie Brown RB - MIA", toB: "Cedric Benson RB - CIN" },
  { date: "Sep 17, 12:25am", week: 2, a: "1", b: "4",
    toA: "John Carlson TE - SEA", toB: "Michael Bush RB - LV" },
  { date: "Aug 31, 1:01am", week: 1, a: "5", b: "9",
    toA: "Dez Bryant WR - DAL IR", toB: "Devery Henderson WR - NO" },
  { date: "Aug 17, 1:01am", week: 1, a: "3", b: "11",
    toA: "Ryan Mathews RB - LAC", toB: "Jonathan Stewart RB - CAR" },
];

function withEarlyTrades(season: SeasonData) {
  const team = (id: string) => season.standings.find(t => t.teamId === id)!.team;
  const rows = [...season.transactions];
  for (const { date, week, a, b, toA, toB } of earlyTrades) {
    const common = { date, week, type: "Trade", by: "" };
    for (const [from, to, players] of [[team(b), team(a), toA], [team(a), team(b), toB]]) {
      if (!rows.some(r => r.type === "Trade" && r.date === date && r.from === from && r.to === to)) {
        rows.push({ ...common, from, to, players });
      }
    }
  }
  return rows;
}

/** One trade between two teams; ``sides`` lists what each team received. */
export type Trade = { kind: "trade"; date: string; week: number; by: string; sides: { team: string; players: { text: string; id?: string | null }[] }[]; text: string };
type Row = { kind: "row"; tx: Transaction; text: string };
type Item = Trade | Row;

// "Name POS - TEAM [status]" or "Team Name DEF", repeated when NFL packs several
// players into one row. Status codes follow the player, e.g. IR or Q.
const PLAYER = / ?(.+?) (?:(?:QB|RB|WR|TE|K) - [A-Z]{2,3}|DEF)(?: (?:IR|Q|O|D|SUS|PUP|NA|IA|FP))?(?: View News)?(?= |$)/g;

/** Split a multi-player row; fall back to the original text if it doesn't split cleanly. */
function splitPlayers(text: string): string[] {
  const parts = [...text.matchAll(PLAYER)].map((match) => match[0].trim());
  return parts.length > 1 && parts.join(" ") === text ? parts : [text];
}

/**
 * NFL logs a trade as one row per direction, all with the same timestamp. Rows
 * with the same time and the same pair of teams are one trade. Two different
 * trades in the same minute stay separate because their team pairs differ.
 */
export function groupTrades(season: SeasonData): Item[] {
  const transactions = season.year === 2010 ? withEarlyTrades(season) : season.transactions;
  const items: Item[] = [];
  const trades = new Map<string, Trade>();
  for (const tx of transactions) {
    if (tx.type !== "Trade") {
      items.push({ kind: "row", tx, text: `${tx.players} ${tx.from} ${tx.to} ${tx.by}`.toLowerCase() });
      continue;
    }
    const key = `${tx.date}|${tx.week}|${[tx.from, tx.to].sort().join("|")}`;
    let trade = trades.get(key);
    if (!trade) {
      trade = { kind: "trade", date: tx.date, week: tx.week, by: tx.by, sides: [], text: "" };
      trades.set(key, trade);
      items.push(trade);
    }
    let side = trade.sides.find((s) => s.team === tx.to);
    if (!side) trade.sides.push((side = { team: tx.to, players: [] }));
    // In a package, the log's single playerId belongs to the last player only.
    const players = splitPlayers(tx.players);
    players.forEach((text, i) => side.players.push({ text, id: i === players.length - 1 ? tx.playerId : undefined }));
    trade.text += ` ${tx.players} ${tx.from} ${tx.to} ${tx.by}`.toLowerCase();
  }
  return items;
}

export type TradeReport = {
  year: number;
  week: number;
  date: string;
  sides: {
    team: string;
    teamId: string;
    players: { id: string; name: string; starts: { week: number; points: number }[] }[];
  }[];
  playoffWeek: number;
};

/** Build a small log of starts so a visit never has to download 16 seasons of rosters. */
export function tradeReports(season: SeasonData, players: Player[]): TradeReport[] {
  const { year } = season;
  const rosters = new Map(season.lineups.map(l => [l.week + "/" + l.teamId, l.players]));
  const games = new Set(season.matchups.flatMap(g => g.teams.map(t => g.week + "/" + t.teamId)));
  const lastWeek = Math.max(...season.matchups.map(g => g.week));
  const playoffWeek = Math.min(lastWeek + 1, ...season.playoffs.map(g => g.week));
  const trades = groupTrades(season).filter(item => item.kind === "trade");
  return trades.map(({ date, week, sides }) => {
    const context = `${year} ${date}`;
    if (sides.length !== 2) throw new Error(`Incomplete trade on ${context}`);
    const received = sides.map(({ team, players: packagePlayers }) => {
      const record = season.standings.find(t => t.team === team);
      if (!record) throw new Error(`Unknown team on ${context}: ${team}`);
      const { teamId } = record;
      const contributions = packagePlayers.map(({ text, id }) => {
        const parts = /^(.+?) (QB|RB|WR|TE|K|DEF)\b/.exec(text);
        if (!parts) throw new Error(`Unparsed player on ${context}: ${text}`);
        const [, name, pos] = parts;
        const matches = players.filter(p => id ? p.id === id : p.name === name && p.pos === pos);
        if (matches.length !== 1) throw new Error(`Unresolved player on ${context}: ${text}`);
        const playerId = matches[0].id;
        const starts = [];
        for (let w = week; w <= lastWeek; w++) {
          const key = w + "/" + teamId;
          const roster = rosters.get(key);
          if (!roster && games.has(key)) throw new Error(`Missing lineup for ${year} ${key}`);
          if (!roster) continue;
          const player = roster.find(p => p.playerId === playerId);
          // A drop or onward trade ends the original return, even if reacquired later.
          if (!player) break;
          if (!player.starter || !games.has(key)) continue;
          if (player.points == null) throw new Error(`Missing score for ${year} ${key} ${name}`);
          starts.push({ week: w, points: player.points });
        }
        return { id: playerId, name, starts };
      });
      return { team, teamId, players: contributions };
    });
    return { year, week, date, sides: received, playoffWeek };
  });
}

/** 100 for equal returns, 0 for a completely one-sided return. No signal at 0–0. */
export function tradeBalance(a: number, b: number) {
  const scale = Math.abs(a) + Math.abs(b);
  return scale ? 100 * (1 - Math.abs(a - b) / scale) : null;
}

export function scoreTrade(trade: TradeReport, regularOnly: boolean) {
  const sides = trade.sides.map(side => {
    let total = 0;
    const players = side.players.map(player => {
      const starts = player.starts.filter(s => !regularOnly || s.week < trade.playoffWeek);
      const cents = starts.reduce((sum, s) => sum + Math.round(s.points * 100), 0);
      total += cents;
      return { ...player, points: cents / 100, starts: starts.length };
    });
    return { ...side, players, points: total / 100 };
  });
  const [a, b] = sides.map(s => Math.round(s.points * 100));
  return { ...trade, sides, balance: tradeBalance(a, b), gap: Math.abs(a - b) / 100 };
}
