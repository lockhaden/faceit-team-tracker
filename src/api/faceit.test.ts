import { describe, expect, it } from "vitest";
import { FaceitClient, parseTeamUrl } from "./faceit";

const ID = "0f3c5e2a-1b2c-4d5e-8f90-a1b2c3d4e5f6";

describe("parseTeamUrl", () => {
  it.each([
    `https://www.faceit.com/en/teams/${ID}`,
    `https://www.faceit.com/bg/teams/${ID}/leagues`,
    `faceit.com/en/teams/${ID.toUpperCase()}?tab=stats`,
    `  ${ID}  `,
  ])("finds the team id in %s", (input) => {
    expect(parseTeamUrl(input)).toBe(ID);
  });

  it("rejects links that are not team pages", () => {
    expect(parseTeamUrl("https://www.faceit.com/en/players/s1mple")).toBeNull();
    expect(parseTeamUrl("")).toBeNull();
  });
});

describe("FaceitClient teams", () => {
  const respond = (body: unknown) => async () => new Response(JSON.stringify(body), { status: 200 });

  it("loads team name and avatar", async () => {
    const client = new FaceitClient("key", respond({ team_id: ID, name: "Alpha", avatar: "a.png" }));
    expect(await client.getTeam(ID)).toEqual({ teamId: ID, name: "Alpha", avatar: "a.png" });
  });

  it("maps team members to roster players", async () => {
    const client = new FaceitClient("key", respond({
      team_id: ID, name: "Alpha",
      members: [{ user_id: "u1", nickname: "one", skill_level: 8 }],
    }));
    expect(await client.getTeamMembers(ID)).toEqual([
      { playerId: "u1", nickname: "one", avatar: undefined, country: undefined, skillLevel: 8 },
    ]);
  });

  it("explains a rejected key", async () => {
    const client = new FaceitClient("bad", async () => new Response("", { status: 401 }));
    await expect(client.getPlayer("x")).rejects.toThrow(/API key was rejected/);
  });
});
