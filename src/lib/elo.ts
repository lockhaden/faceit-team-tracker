import type { PlayerMatch } from "../api/types";
import type { GameRange } from "../state/settings";

export interface EloSnapshot {
  t: number; // epoch ms
  elo: number;
}

export interface EloGain {
  gain: number;
  /** ELO at the start of the range. */
  from: number;
  /** Current ELO. */
  to: number;
  /** How many matches the number covers (may be fewer than the range asks for). */
  matches: number;
  source: "matches" | "snapshots";
}

/**
 * ELO won or lost over the selected range of matches.
 * Uses per-match ELO when we have it: the starting point is the ELO after the
 * match just before the range. Otherwise uses ELO snapshots the app saved on
 * earlier refreshes. Returns null when neither covers the range.
 */
export function eloGain(
  matches: PlayerMatch[],
  currentElo: number | undefined,
  range: GameRange | number,
  snapshots: EloSnapshot[] = [],
): EloGain | null {
  if (!currentElo) return null;
  const sorted = [...matches].sort((a, b) => b.playedAt - a.playedAt);
  const n = range === "all" ? sorted.length : Math.min(range, sorted.length);
  if (n === 0) return null;

  // Per-match ELO: baseline is the ELO after the match right before the range.
  const before = sorted[n];
  if (before?.eloAfter) {
    return { gain: currentElo - before.eloAfter, from: before.eloAfter, to: currentElo, matches: n, source: "matches" };
  }
  // No older match: use the oldest match in range that has ELO (its own change is then missed).
  const inRange = sorted.slice(0, n);
  const oldestWithElo = [...inRange].reverse().findIndex((m) => m.eloAfter);
  if (oldestWithElo >= 0) {
    const idx = inRange.length - 1 - oldestWithElo;
    const m = inRange[idx];
    if (idx > 0) {
      return { gain: currentElo - m.eloAfter!, from: m.eloAfter!, to: currentElo, matches: idx, source: "matches" };
    }
  }

  // Snapshots: latest snapshot taken before the oldest match in range.
  const start = sorted[n - 1].playedAt;
  const snap = [...snapshots].filter((s) => s.t <= start).sort((a, b) => b.t - a.t)[0];
  if (snap) return { gain: currentElo - snap.elo, from: snap.elo, to: currentElo, matches: n, source: "snapshots" };
  return null;
}

/** ELO change caused by each match, keyed by match id (needs ELO on the previous match too). */
export function perMatchElo(matches: PlayerMatch[]): Map<string, number> {
  const sorted = [...matches].sort((a, b) => b.playedAt - a.playedAt);
  const out = new Map<string, number>();
  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i].eloAfter;
    const prev = sorted[i + 1].eloAfter;
    if (cur && prev) out.set(sorted[i].matchId, cur - prev);
  }
  return out;
}

/** Add a snapshot, keeping at most one per 6 hours and the last 400. */
export function addSnapshot(list: EloSnapshot[], elo: number, t = Date.now()): EloSnapshot[] {
  const last = list[list.length - 1];
  if (last && t - last.t < 6 * 3600_000) {
    return last.elo === elo ? list : [...list.slice(0, -1), { t, elo }];
  }
  return [...list, { t, elo }].slice(-400);
}

export function formatGain(g: number): string {
  return g > 0 ? `+${g}` : String(g);
}
