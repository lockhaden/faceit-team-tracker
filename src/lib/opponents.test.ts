import { describe, expect, it } from "vitest";
import { compareMaps, teamMapLines } from "./opponents";
import type { StatLine } from "./stats";

const line = (key: string, matches: number, winRate: number, kd: number): StatLine => ({
  key, label: key, matches, wins: Math.round((matches * winRate) / 100), winRate, kd, adr: 80, hsPercent: 50, kr: 0.8, avgKills: 18,
});

describe("teamMapLines", () => {
  it("weights player stats by games played", () => {
    const t = teamMapLines([[line("mirage", 30, 60, 1.2)], [line("mirage", 10, 40, 0.8)]]);
    const m = t.get("mirage")!;
    expect(m.matches).toBe(40);
    expect(m.players).toBe(2);
    expect(m.winRate).toBe(55);
    expect(m.kd).toBe(1.1);
  });
});

describe("compareMaps", () => {
  const us = teamMapLines([[line("mirage", 40, 65, 1.3), line("nuke", 40, 40, 0.9), line("inferno", 40, 52, 1.0)]]);
  const them = teamMapLines([[line("mirage", 40, 45, 0.95), line("nuke", 40, 62, 1.2), line("inferno", 40, 50, 1.0), line("ancient", 40, 60, 1.1)]]);
  const rows = compareMaps(us, them, 1, 2);

  it("suggests picking our strongest relative map", () => {
    expect(rows.find((r) => r.suggestion === "pick")?.key).toBe("mirage");
  });

  it("suggests banning their strong maps and maps we never play", () => {
    const bans = rows.filter((r) => r.suggestion === "ban").map((r) => r.key).sort();
    expect(bans).toEqual(["ancient", "nuke"]);
  });

  it("orders by edge, best first", () => {
    expect(rows[0].key).toBe("mirage");
    expect(rows.at(-1)!.edge).toBeLessThan(0);
  });
});
