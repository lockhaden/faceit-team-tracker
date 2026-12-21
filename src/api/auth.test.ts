import { describe, expect, it } from "vitest";
import { buildAuthUrl, decodeJwt, identityFromClaims, parseCallback } from "./auth";
import { FaceitClient } from "./faceit";

const b64url = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

describe("FACEIT login helpers", () => {
  it("builds an implicit-flow auth URL", () => {
    const url = new URL(buildAuthUrl("client-123", "st8"));
    expect(url.origin).toBe("https://accounts.faceit.com");
    expect(url.searchParams.get("response_type")).toBe("token");
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("state")).toBe("st8");
    expect(url.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:47823/callback");
  });

  it("parses the callback query", () => {
    expect(parseCallback("access_token=a&id_token=b&state=s")).toEqual({ accessToken: "a", idToken: "b", state: "s", error: undefined });
    expect(parseCallback("error=access_denied").error).toBe("access_denied");
  });

  it("reads the player id from an id_token", () => {
    const token = `${b64url({ alg: "RS256" })}.${b64url({ guid: "abc-123", nickname: "s1mple", picture: "p.png" })}.sig`;
    expect(identityFromClaims(decodeJwt(token))).toEqual({ playerId: "abc-123", nickname: "s1mple", avatar: "p.png" });
    expect(decodeJwt("garbage")).toBeNull();
  });
});

describe("FaceitClient teams", () => {
  const fakeFetch = (body: unknown) => async (url: string) => {
    fakeFetch.lastUrl = url;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  fakeFetch.lastUrl = "";

  it("lists only CS2 teams", async () => {
    const client = new FaceitClient("key", fakeFetch({
      items: [
        { team_id: "t1", name: "Alpha", game: "cs2" },
        { team_id: "t2", name: "Dota squad", game: "dota2" },
      ],
    }));
    expect(await client.getPlayerTeams("p1")).toEqual([{ teamId: "t1", name: "Alpha", avatar: undefined }]);
    expect(fakeFetch.lastUrl).toContain("/players/p1/teams");
  });

  it("maps team members to roster players", async () => {
    const client = new FaceitClient("key", fakeFetch({
      team_id: "t1", name: "Alpha",
      members: [{ user_id: "u1", nickname: "one", skill_level: 8 }],
    }));
    expect(await client.getTeamMembers("t1")).toEqual([
      { playerId: "u1", nickname: "one", avatar: undefined, country: undefined, skillLevel: 8 },
    ]);
  });

  it("explains a rejected key", async () => {
    const client = new FaceitClient("bad", async () => new Response("", { status: 401 }));
    await expect(client.getPlayer("x")).rejects.toThrow(/API key was rejected/);
  });
});
