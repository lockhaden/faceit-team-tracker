import { describe, expect, it } from "vitest";
import { ourCompetitions, ourUpcoming } from "./upcoming";
import type { FaceitMatchSummary } from "../api/types";

const NOW = Date.UTC(2026, 11, 21, 18, 0, 0);
const us = { teamId: "team-us", playerIds: ["a", "b", "c", "d", "e"], minTogether: 3 };
const faction = (team_id: string, ids: string[], name = team_id) => ({ team_id, name, roster: ids.map((player_id) => ({ player_id, nickname: player_id })) });

const match = (over: Partial<FaceitMatchSummary>): FaceitMatchSummary => ({
  match_id: "m1",
  competition_type: "championship",
  competition_id: "champ-1",
  competition_name: "ESEA Open",
  status: "SCHEDULED",
  scheduled_at: NOW / 1000 + 3600,
  teams: { faction1: faction("team-us", ["a", "b", "c", "d", "e"]), faction2: faction("team-x", ["x1", "x2"], "Rivals") },
  ...over,
});

describe("ourCompetitions", () => {
  it("collects championships the team played in, ignoring matchmaking", () => {
    const ids = ourCompetitions(
      [[match({}), match({ competition_type: "matchmaking", competition_id: "mm" })], [match({ competition_id: "champ-2" })]],
      us,
    );
    expect(ids.sort()).toEqual(["champ-1", "champ-2"]);
  });

  it("recognises a custom roster by player overlap", () => {
    const m = match({ teams: { faction1: faction("random", ["x", "y"]), faction2: faction("", ["a", "b", "c", "z", "q"]) } });
    expect(ourCompetitions([[m]], { playerIds: ["a", "b", "c"], minTogether: 3 })).toEqual(["champ-1"]);
  });
});

describe("ourUpcoming", () => {
  it("finds our scheduled matches and the opponent", () => {
    const list = ourUpcoming([match({}), match({ match_id: "m2", teams: { f1: faction("p", []), f2: faction("q", []) } })], us, NOW);
    expect(list).toHaveLength(1);
    expect(list[0].opponent).toMatchObject({ name: "Rivals", teamId: "team-x" });
  });

  it("drops finished and duplicate matches and sorts by time", () => {
    const list = ourUpcoming(
      [
        match({ match_id: "late", scheduled_at: NOW / 1000 + 7200 }),
        match({ match_id: "soon" }),
        match({ match_id: "soon" }),
        match({ match_id: "done", status: "FINISHED" }),
      ],
      us,
      NOW,
    );
    expect(list.map((m) => m.matchId)).toEqual(["soon", "late"]);
  });
});
