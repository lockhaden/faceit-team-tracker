import { describe, expect, it } from "vitest";
import { form, mapRecords, summarize, teamMatches } from "./stats";
import { parseMatchStats } from "../api/faceit";
import type { PlayerMatch } from "../api/types";

const m = (over: Partial<PlayerMatch>): PlayerMatch => ({
  matchId: "x", playedAt: 0, map: "de_mirage", won: true, kills: 20, deaths: 10, assists: 3,
  adr: 90, hsPercent: 50, kr: 0.9, rounds: 22, score: "13 / 9", ...over,
});

describe("summarize", () => {
  it("computes K/D from totals and win rate", () => {
    const s = summarize([m({ kills: 20, deaths: 10 }), m({ kills: 10, deaths: 20, won: false })]);
    expect(s.kd).toBe(1);
    expect(s.winRate).toBe(50);
    expect(s.adr).toBe(90);
  });
  it("handles no matches", () => {
    expect(summarize([]).matches).toBe(0);
  });
});

describe("form", () => {
  it("returns newest first", () => {
    expect(form([m({ playedAt: 1, won: false }), m({ playedAt: 2, won: true })], 2)).toEqual(["W", "L"]);
  });
});

describe("teamMatches", () => {
  it("groups shared matches on the same side only", () => {
    const res = teamMatches(
      {
        a: [m({ matchId: "1" }), m({ matchId: "2" })],
        b: [m({ matchId: "1" }), m({ matchId: "2", won: false })],
        c: [m({ matchId: "1" })],
      },
      2,
    );
    expect(res).toHaveLength(1);
    expect(res[0].lineup).toHaveLength(3);
  });
});

describe("mapRecords", () => {
  it("counts wins per map", () => {
    const r = mapRecords([m({}), m({ won: false }), m({ map: "de_nuke" })]);
    expect(r[0]).toMatchObject({ map: "de_mirage", played: 2, wins: 1, winRate: 50 });
  });
});

describe("parseMatchStats", () => {
  it("parses string stat values from the API", () => {
    const p = parseMatchStats({
      stats: {
        "Match Id": "1-abc", Map: "de_inferno", Result: "1", Kills: "24", Deaths: "15", Assists: "4",
        ADR: "98.2", "Headshots %": "46", "K/R Ratio": "0.96", Rounds: "25", Score: "13 / 12",
        "Match Finished At": 1766000000000,
      },
    });
    expect(p).toMatchObject({ matchId: "1-abc", won: true, kills: 24, adr: 98.2, kr: 0.96, playedAt: 1766000000000 });
  });
  it("skips items without a match id", () => {
    expect(parseMatchStats({ stats: {} })).toBeNull();
  });
});

import { mapLines } from "./stats";
import { parseLifetime } from "../api/faceit";
import { playerRangeStats, sliceMatches } from "./range";

describe("mapLines", () => {
  it("groups by normalised map name", () => {
    const lines = mapLines([m({ map: "de_mirage" }), m({ map: "de_mirage", won: false }), m({ map: "de_nuke" })]);
    expect(lines[0]).toMatchObject({ key: "mirage", label: "Mirage", matches: 2, wins: 1, winRate: 50 });
  });
});

describe("parseLifetime", () => {
  it("reads overall and 5v5 map segments", () => {
    const l = parseLifetime({
      lifetime: { Matches: "812", "Win Rate %": "53", "Average K/D Ratio": "1.12", "Average Headshots %": "47", ADR: "81.4" },
      segments: [
        { type: "Map", mode: "5v5", label: "Mirage", stats: { Matches: "200", Wins: "110", "Win Rate %": "55", "Average K/D Ratio": "1.2" } },
        { type: "Map", mode: "2v2", label: "Mirage", stats: { Matches: "5" } },
      ],
    });
    expect(l.overall).toMatchObject({ matches: 812, winRate: 53, kd: 1.12, adr: 81.4, wins: 430 });
    expect(l.maps).toHaveLength(1);
    expect(l.maps[0]).toMatchObject({ key: "mirage", matches: 200, wins: 110, kd: 1.2 });
  });
});

describe("game range", () => {
  const ms = Array.from({ length: 60 }, (_, i) => m({ matchId: String(i), playedAt: i }));
  it("keeps the newest N matches", () => {
    const s = sliceMatches(ms, 30);
    expect(s).toHaveLength(30);
    expect(s[0].playedAt).toBe(59);
  });
  it("uses lifetime stats for all games when available", () => {
    const life = parseLifetime({ lifetime: { Matches: "900", "Win Rate %": "51" }, segments: [] });
    expect(playerRangeStats(ms, life, "all").overall.matches).toBe(900);
    expect(playerRangeStats(ms, undefined, "all").overall.matches).toBe(60);
    expect(playerRangeStats(ms, life, 50).overall.matches).toBe(50);
  });
});
