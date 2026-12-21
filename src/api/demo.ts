import type { LifetimeStats } from "./faceit";
import { mapLines, summarize, type StatLine } from "../lib/stats";
import type { PlayerMatch, RosterPlayer } from "./types";

/**
 * Deterministic fake data so the app is usable without a FACEIT API key.
 * Players share most of their matches, like a real five-stack would.
 */

const MAPS = ["de_mirage", "de_inferno", "de_nuke", "de_ancient", "de_anubis", "de_dust2", "de_train"];

export const DEMO_ROSTER: RosterPlayer[] = [
  { playerId: "demo-1", nickname: "s1lentAim", country: "de", elo: 2310, skillLevel: 10 },
  { playerId: "demo-2", nickname: "frag_mama", country: "pl", elo: 1985, skillLevel: 9 },
  { playerId: "demo-3", nickname: "Klutch", country: "se", elo: 1760, skillLevel: 8 },
  { playerId: "demo-4", nickname: "nadeKing", country: "bg", elo: 1540, skillLevel: 7 },
  { playerId: "demo-5", nickname: "ecoWarrior", country: "fr", elo: 1395, skillLevel: 6 },
];

/** mulberry32: small seeded PRNG with well-mixed output even for nearby seeds. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function demoMatches(playerId: string, limit = 30, seed = 0): PlayerMatch[] {
  const opp = DEMO_OPPONENT_ROSTER.findIndex((p) => p.playerId === playerId);
  const idx = opp >= 0 ? opp : DEMO_ROSTER.findIndex((p) => p.playerId === playerId);
  if (opp >= 0) seed = seed || 5000;
  const skill = 1.25 - Math.max(idx, 0) * 0.1 - (opp >= 0 ? 0.05 : 0);
  const now = Date.UTC(2026, 11, 20, 20, 0, 0);
  const out: PlayerMatch[] = [];
  for (let i = 0; i < limit; i++) {
    const shared = rng(1000 + seed + i);
    const personal = rng((idx + 1) * 7919 + seed + i * 31);
    // Every 4th match this player solo-queued instead of playing with the team.
    const solo = (i + idx) % 4 === 3;
    const matchId = solo ? `demo-solo-${playerId}-${i}` : `demo-team-${seed}-${i}`;
    const won = (solo ? personal() : shared()) < 0.56;
    const rounds = 18 + Math.floor((solo ? personal() : shared()) * 8);
    const kills = Math.max(3, Math.round(rounds * (0.55 + personal() * 0.45) * skill * (won ? 1.1 : 0.9)));
    const deaths = Math.max(4, Math.round(rounds * (0.5 + personal() * 0.4) * (won ? 0.85 : 1.1)));
    const mapPick = solo ? personal() : rng(2000 + seed + i)();
    const winRounds = 13;
    const loseRounds = rounds - 13;
    out.push({
      matchId,
      playedAt: now - i * 1000 * 60 * 60 * 9,
      map: MAPS[Math.floor(mapPick * MAPS.length)],
      won,
      kills,
      deaths,
      assists: Math.round(personal() * 8),
      adr: Math.round((kills / rounds) * 120 + personal() * 20),
      hsPercent: Math.round(35 + personal() * 30),
      kr: Math.round((kills / rounds) * 100) / 100,
      rounds,
      score: won ? `${winRounds} / ${loseRounds}` : `${loseRounds} / ${winRounds}`,
    });
  }
  // Walk back from the current ELO so per-match ELO lines up with wins and losses.
  const roster = [...DEMO_ROSTER, ...DEMO_OPPONENT_ROSTER];
  let elo = roster.find((p) => p.playerId === playerId)?.elo ?? 1500;
  for (const m of out) {
    m.eloAfter = elo;
    elo -= m.won ? 25 : -25;
  }
  return out;
}

/** Fake lifetime stats: the recent form, scaled up to a few hundred games. */
export function demoLifetime(playerId: string): LifetimeStats {
  const recent = demoMatches(playerId, 100);
  const scale = 7 + Math.max(0, [...DEMO_ROSTER, ...DEMO_OPPONENT_ROSTER].findIndex((p) => p.playerId === playerId) % 5);
  const scaleLine = (l: StatLine): StatLine => ({
    ...l,
    matches: l.matches * scale,
    wins: l.wins * scale,
    winRate: Math.max(35, Math.min(70, l.winRate - 4)),
    kd: l.kd === null ? null : Math.round((l.kd - 0.06) * 100) / 100,
  });
  return { overall: scaleLine(summarize(recent)), maps: mapLines(recent).map(scaleLine) };
}

export const DEMO_OPPONENT_ROSTER: RosterPlayer[] = [
  { playerId: "opp-1", nickname: "Rival_AWP", country: "dk", elo: 2140, skillLevel: 10 },
  { playerId: "opp-2", nickname: "entryFragger", country: "ro", elo: 1890, skillLevel: 9 },
  { playerId: "opp-3", nickname: "smokeCriminal", country: "cz", elo: 1720, skillLevel: 8 },
  { playerId: "opp-4", nickname: "lurkLord", country: "ua", elo: 1650, skillLevel: 8 },
  { playerId: "opp-5", nickname: "igl_bob", country: "gb", elo: 1480, skillLevel: 7 },
];

/** A fake opponent team for demo mode. */
export function demoOpponent() {
  const matchesByPlayer: Record<string, PlayerMatch[]> = {};
  const lifetimeByPlayer: Record<string, LifetimeStats> = {};
  for (const p of DEMO_OPPONENT_ROSTER) {
    matchesByPlayer[p.playerId] = demoMatches(p.playerId, 100);
    lifetimeByPlayer[p.playerId] = demoLifetime(p.playerId);
  }
  return {
    team: { teamId: "demo-opponent", name: "Demo Rivals" },
    roster: DEMO_OPPONENT_ROSTER,
    matchesByPlayer,
    lifetimeByPlayer,
    errors: {} as Record<string, string>,
  };
}
