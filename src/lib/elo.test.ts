import { describe, expect, it } from "vitest";
import { addSnapshot, eloGain, perMatchElo } from "./elo";
import { parseEloHistory } from "../api/faceit";
import type { PlayerMatch } from "../api/types";

const m = (i: number, eloAfter?: number): PlayerMatch => ({
  matchId: `m${i}`, playedAt: 1000 - i, map: "de_mirage", won: true, kills: 20, deaths: 15, assists: 3,
  adr: 80, hsPercent: 50, kr: 0.8, rounds: 24, score: "13 / 11", eloAfter,
});

// newest first: m0 = 2050 ... m4 = 1950
const matches = [m(0, 2050), m(1, 2025), m(2, 2000), m(3, 1975), m(4, 1950)];

describe("eloGain", () => {
  it("uses the ELO after the match just before the range", () => {
    expect(eloGain(matches, 2050, 3)).toMatchObject({ gain: 75, from: 1975, to: 2050, matches: 3, source: "matches" });
  });

  it("can be negative", () => {
    const losing = [m(0, 1900), m(1, 1925), m(2, 1950)];
    expect(eloGain(losing, 1900, 2)?.gain).toBe(-50);
  });

  it("falls back to the oldest known match when the range covers everything", () => {
    expect(eloGain(matches, 2050, "all")).toMatchObject({ gain: 100, matches: 4 });
  });

  it("uses saved snapshots when there is no per-match ELO", () => {
    const noElo = [m(0), m(1), m(2)];
    expect(eloGain(noElo, 1600, 2, [{ t: 990, elo: 1650 }, { t: 900, elo: 1500 }])).toMatchObject({ gain: -50, from: 1650, source: "snapshots" });
    expect(eloGain(noElo, 1600, 2)).toBeNull();
  });
});

describe("perMatchElo", () => {
  it("computes each match's change", () => {
    expect(perMatchElo(matches).get("m0")).toBe(25);
    expect(perMatchElo(matches).has("m4")).toBe(false);
  });
});

describe("addSnapshot", () => {
  it("keeps one reading per 6 hours", () => {
    let s = addSnapshot([], 1500, 0);
    s = addSnapshot(s, 1510, 3600_000);
    expect(s).toEqual([{ t: 3600_000, elo: 1510 }]);
    s = addSnapshot(s, 1520, 3600_000 * 8);
    expect(s).toHaveLength(2);
  });
});

describe("parseEloHistory", () => {
  it("reads match ids and string ELO values", () => {
    const map = parseEloHistory([{ matchId: "1-a", elo: "2154" }, { matchId: "1-b" }, { _id: { matchId: "1-c" }, elo: 2100 }]);
    expect([...map]).toEqual([["1-a", 2154], ["1-c", 2100]]);
  });
});
