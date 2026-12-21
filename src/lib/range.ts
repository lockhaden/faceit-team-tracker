import type { LifetimeStats } from "../api/faceit";
import type { PlayerMatch } from "../api/types";
import type { GameRange } from "../state/settings";
import { mapLines, summarize, type StatLine } from "./stats";

export const rangeLabel = (r: GameRange) => (r === "all" ? "All games" : `Last ${r} games`);

/** Newest-first matches cut to the selected range. "all" keeps everything loaded (up to 100). */
export function sliceMatches(matches: PlayerMatch[], range: GameRange): PlayerMatch[] {
  const sorted = [...matches].sort((a, b) => b.playedAt - a.playedAt);
  return range === "all" ? sorted : sorted.slice(0, range);
}

export function sliceByPlayer(byPlayer: Record<string, PlayerMatch[]>, range: GameRange) {
  return Object.fromEntries(Object.entries(byPlayer).map(([id, ms]) => [id, sliceMatches(ms, range)]));
}

export interface PlayerRangeStats {
  overall: StatLine;
  maps: StatLine[];
  /** Matches behind the chart and match list (lifetime mode still uses recent matches here). */
  matches: PlayerMatch[];
  source: "recent" | "lifetime";
}

/**
 * Stats for one player over the selected range. "All games" comes from FACEIT's
 * lifetime stats; if those are missing we fall back to every loaded match.
 */
export function playerRangeStats(
  matches: PlayerMatch[],
  lifetime: LifetimeStats | undefined,
  range: GameRange,
): PlayerRangeStats {
  const recent = sliceMatches(matches, range);
  if (range === "all" && lifetime && lifetime.overall.matches > 0) {
    return { overall: lifetime.overall, maps: lifetime.maps, matches: recent, source: "lifetime" };
  }
  return { overall: summarize(recent), maps: mapLines(recent), matches: recent, source: "recent" };
}
