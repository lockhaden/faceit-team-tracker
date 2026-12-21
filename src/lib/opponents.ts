import type { StatLine } from "./stats";

/** One team's combined numbers on a map, summed over its players. */
export interface TeamMapLine {
  key: string;
  label: string;
  /** Player-games on this map (5 players × 10 games = 50). */
  matches: number;
  /** How many players have played it at all. */
  players: number;
  winRate: number | null;
  kd: number | null;
  adr: number | null;
}

export interface MapComparison {
  key: string;
  label: string;
  us: TeamMapLine | null;
  them: TeamMapLine | null;
  /** Positive = we look stronger. Roughly "win-rate points". */
  edge: number;
  /** 0..1: how much data backs the edge. */
  confidence: number;
  suggestion: "pick" | "ban" | null;
}

/** Matches-weighted average of a stat over players who have a value. */
function weighted(lines: StatLine[], pick: (l: StatLine) => number | null): number | null {
  let sum = 0;
  let weight = 0;
  for (const l of lines) {
    const v = pick(l);
    if (v === null || l.matches === 0) continue;
    sum += v * l.matches;
    weight += l.matches;
  }
  return weight ? Math.round((sum / weight) * 100) / 100 : null;
}

/** Combine each player's per-map stat lines into team lines. */
export function teamMapLines(playersMaps: StatLine[][]): Map<string, TeamMapLine> {
  const byKey = new Map<string, StatLine[]>();
  for (const maps of playersMaps)
    for (const l of maps) if (l.matches > 0) byKey.set(l.key, [...(byKey.get(l.key) ?? []), l]);
  const out = new Map<string, TeamMapLine>();
  for (const [key, lines] of byKey) {
    out.set(key, {
      key,
      label: lines[0].label,
      matches: lines.reduce((a, l) => a + l.matches, 0),
      players: lines.length,
      winRate: weighted(lines, (l) => l.winRate),
      kd: weighted(lines, (l) => l.kd),
      adr: weighted(lines, (l) => l.adr),
    });
  }
  return out;
}

/** Player-games per side before we fully trust a map's numbers. */
const FULL_CONFIDENCE = 25;

export function compareMaps(ours: Map<string, TeamMapLine>, theirs: Map<string, TeamMapLine>, picks = 2, bans = 2): MapComparison[] {
  const keys = new Set([...ours.keys(), ...theirs.keys()]);
  const rows: MapComparison[] = [...keys].map((key) => {
    const us = ours.get(key) ?? null;
    const them = theirs.get(key) ?? null;
    let edge: number;
    if (!us) edge = -15; // we never play it: risky for us
    else if (!them) edge = 5; // they never play it: small edge, little data
    else
      edge =
        ((us.winRate ?? 50) - (them.winRate ?? 50)) +
        25 * ((us.kd ?? 1) - (them.kd ?? 1)) +
        0.1 * ((us.adr ?? 75) - (them.adr ?? 75));
    const confidence = Math.min(1, Math.min(us?.matches ?? 0, them?.matches ?? FULL_CONFIDENCE) / FULL_CONFIDENCE);
    return {
      key,
      label: (us ?? them)!.label,
      us,
      them,
      edge: Math.round(edge * (0.5 + 0.5 * confidence) * 10) / 10,
      confidence: Math.round(confidence * 100) / 100,
      suggestion: null,
    };
  });
  rows.sort((a, b) => b.edge - a.edge);

  // Picks: best edges where we actually have games on the map.
  rows.filter((r) => r.edge > 0 && (r.us?.matches ?? 0) >= 3).slice(0, picks).forEach((r) => (r.suggestion = "pick"));
  // Bans: worst edges that aren't already picks.
  [...rows].reverse().filter((r) => r.suggestion === null && r.edge < 0).slice(0, bans).forEach((r) => (r.suggestion = "ban"));
  return rows;
}
