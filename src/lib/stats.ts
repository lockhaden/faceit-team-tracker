import type { PlayerMatch } from "../api/types";

export interface Summary {
  matches: number;
  wins: number;
  winRate: number; // 0..100
  kd: number;
  adr: number;
  hsPercent: number;
  kr: number;
  avgKills: number;
}

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function summarize(matches: PlayerMatch[]): Summary {
  const n = matches.length;
  const wins = matches.filter((m) => m.won).length;
  const kills = matches.reduce((a, m) => a + m.kills, 0);
  const deaths = matches.reduce((a, m) => a + m.deaths, 0);
  return {
    matches: n,
    wins,
    winRate: n ? round((wins / n) * 100, 1) : 0,
    kd: round(deaths ? kills / deaths : kills),
    adr: round(avg(matches.map((m) => m.adr)), 1),
    hsPercent: round(avg(matches.map((m) => m.hsPercent)), 1),
    kr: round(avg(matches.map((m) => m.kr))),
    avgKills: round(avg(matches.map((m) => m.kills)), 1),
  };
}

/** Last `n` results, newest first, as "W"/"L". */
export function form(matches: PlayerMatch[], n = 5): ("W" | "L")[] {
  return [...matches]
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, n)
    .map((m) => (m.won ? "W" : "L"));
}

/** Rolling average of a stat in chronological order, for trend charts. */
export function rolling(
  matches: PlayerMatch[],
  pick: (m: PlayerMatch) => number,
  window = 5,
): { index: number; playedAt: number; value: number; raw: number }[] {
  const chrono = [...matches].sort((a, b) => a.playedAt - b.playedAt);
  return chrono.map((m, i) => {
    const slice = chrono.slice(Math.max(0, i - window + 1), i + 1);
    return { index: i + 1, playedAt: m.playedAt, raw: pick(m), value: round(avg(slice.map(pick))) };
  });
}

export interface TeamMatch {
  matchId: string;
  playedAt: number;
  map: string;
  won: boolean;
  score: string;
  lineup: { playerId: string; match: PlayerMatch }[];
}

/**
 * Matches where at least `minTogether` roster players were in the same game.
 * Only counts players on the same side (same result), so two teammates who met
 * as opponents are not treated as a team match.
 */
export function teamMatches(
  byPlayer: Record<string, PlayerMatch[]>,
  minTogether = 2,
): TeamMatch[] {
  const groups = new Map<string, { playerId: string; match: PlayerMatch }[]>();
  for (const [playerId, matches] of Object.entries(byPlayer)) {
    for (const match of matches) {
      const key = `${match.matchId}:${match.won ? "w" : "l"}`;
      const list = groups.get(key) ?? [];
      list.push({ playerId, match });
      groups.set(key, list);
    }
  }
  const result: TeamMatch[] = [];
  for (const lineup of groups.values()) {
    if (lineup.length < minTogether) continue;
    const first = lineup[0].match;
    lineup.sort((a, b) => b.match.kills - a.match.kills);
    result.push({
      matchId: first.matchId,
      playedAt: first.playedAt,
      map: first.map,
      won: first.won,
      score: first.score,
      lineup,
    });
  }
  return result.sort((a, b) => b.playedAt - a.playedAt);
}

export interface MapRecord {
  map: string;
  played: number;
  wins: number;
  winRate: number;
}

export function mapRecords(matches: { map: string; won: boolean }[]): MapRecord[] {
  const byMap = new Map<string, MapRecord>();
  for (const m of matches) {
    const r = byMap.get(m.map) ?? { map: m.map, played: 0, wins: 0, winRate: 0 };
    r.played++;
    if (m.won) r.wins++;
    byMap.set(m.map, r);
  }
  return [...byMap.values()]
    .map((r) => ({ ...r, winRate: round((r.wins / r.played) * 100, 1) }))
    .sort((a, b) => b.played - a.played);
}

/** Pretty map name: "de_mirage" -> "Mirage". */
export function mapLabel(map: string): string {
  const base = map.replace(/^(de|cs)_/, "");
  return base.charAt(0).toUpperCase() + base.slice(1);
}
