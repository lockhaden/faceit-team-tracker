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

export function demoMatches(playerId: string, limit = 30): PlayerMatch[] {
  const idx = DEMO_ROSTER.findIndex((p) => p.playerId === playerId);
  const skill = 1.25 - Math.max(idx, 0) * 0.1;
  const now = Date.UTC(2026, 11, 20, 20, 0, 0);
  const out: PlayerMatch[] = [];
  for (let i = 0; i < limit; i++) {
    const shared = rng(1000 + i);
    const personal = rng((idx + 1) * 7919 + i * 31);
    // Every 4th match this player solo-queued instead of playing with the team.
    const solo = (i + idx) % 4 === 3;
    const matchId = solo ? `demo-solo-${playerId}-${i}` : `demo-team-${i}`;
    const won = (solo ? personal() : shared()) < 0.56;
    const rounds = 18 + Math.floor((solo ? personal() : shared()) * 8);
    const kills = Math.max(3, Math.round(rounds * (0.55 + personal() * 0.45) * skill * (won ? 1.1 : 0.9)));
    const deaths = Math.max(4, Math.round(rounds * (0.5 + personal() * 0.4) * (won ? 0.85 : 1.1)));
    const mapPick = solo ? personal() : rng(2000 + i)();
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
  return out;
}
