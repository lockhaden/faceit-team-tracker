import type {
  FaceitMatchStatsItem,
  FaceitTeam,
  TrackedTeam,
  FaceitMatchStatsPage,
  FaceitPlayer,
  PlayerMatch,
  RosterPlayer,
} from "./types";

export const FACEIT_BASE_URL = "https://open.faceit.com/data/v4";
/** The app tracks Counter-Strike 2 only. */
export const GAME = "cs2";

export class FaceitApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "FaceitApiError";
  }
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Inside the Tauri shell, requests go through the Rust HTTP plugin so they are
 * not subject to browser CORS rules. In a plain browser (`npm run dev`) we fall
 * back to window.fetch, which works for demo mode and for client-side keys.
 */
async function resolveFetch(): Promise<FetchFn> {
  if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
    const mod = await import("@tauri-apps/plugin-http");
    return mod.fetch as FetchFn;
  }
  return (input, init) => fetch(input, init);
}

export class FaceitClient {
  private fetchFn: Promise<FetchFn>;

  constructor(
    private apiKey: string,
    fetchFn?: FetchFn,
  ) {
    this.fetchFn = fetchFn ? Promise.resolve(fetchFn) : resolveFetch();
  }

  private async get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const url = new URL(FACEIT_BASE_URL + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    const doFetch = await this.fetchFn;
    const res = await doFetch(url.toString(), {
      headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/json" },
    });
    if (!res.ok) {
      const hint =
        res.status === 401
          ? "API key was rejected. Check it in Settings."
          : res.status === 404
            ? "Not found on FACEIT."
            : res.status === 429
              ? "Rate limited by FACEIT. Try again in a minute."
              : `FACEIT returned ${res.status}.`;
      throw new FaceitApiError(hint, res.status);
    }
    return (await res.json()) as T;
  }

  async findPlayerByNickname(nickname: string): Promise<RosterPlayer> {
    const p = await this.get<FaceitPlayer>("/players", { nickname, game: GAME });
    return toRosterPlayer(p, GAME);
  }

  async getPlayer(playerId: string): Promise<RosterPlayer> {
    const p = await this.get<FaceitPlayer>(`/players/${encodeURIComponent(playerId)}`);
    return toRosterPlayer(p, GAME);
  }

  /** Team name and logo, for showing which team is tracked. */
  async getTeam(teamId: string): Promise<TrackedTeam> {
    const t = await this.get<FaceitTeam>(`/teams/${encodeURIComponent(teamId)}`);
    return { teamId: t.team_id, name: t.name || t.nickname || "Unnamed team", avatar: t.avatar || undefined };
  }

  /** Current members of a FACEIT team, as roster entries (ELO is filled in later per player). */
  async getTeamMembers(teamId: string): Promise<RosterPlayer[]> {
    const team = await this.get<FaceitTeam>(`/teams/${encodeURIComponent(teamId)}`);
    return (team.members ?? []).map((m) => ({
      playerId: m.user_id,
      nickname: m.nickname,
      avatar: m.avatar || undefined,
      country: m.country,
      skillLevel: m.skill_level,
    }));
  }

  /** Most recent matches with per-match stats, newest first. FACEIT caps `limit` at 100. */
  async getRecentMatches(playerId: string, limit = 30): Promise<PlayerMatch[]> {
    const page = await this.get<FaceitMatchStatsPage>(
      `/players/${encodeURIComponent(playerId)}/games/${GAME}/stats`,
      { offset: 0, limit: Math.min(limit, 100) },
    );
    return (page.items ?? []).map(parseMatchStats).filter((m): m is PlayerMatch => m !== null);
  }
}

export function toRosterPlayer(p: FaceitPlayer, game: string): RosterPlayer {
  const g = p.games?.[game];
  return {
    playerId: p.player_id,
    nickname: p.nickname,
    avatar: p.avatar || undefined,
    country: p.country,
    elo: g?.faceit_elo,
    skillLevel: g?.skill_level,
  };
}

function num(v: unknown): number {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
}

/** Turn a raw stats item (string values, spaced keys) into a PlayerMatch. */
export function parseMatchStats(item: FaceitMatchStatsItem): PlayerMatch | null {
  const s = item.stats ?? {};
  const matchId = String(s["Match Id"] ?? "");
  if (!matchId) return null;
  const rounds = num(s["Rounds"]);
  const kills = num(s["Kills"]);
  const created = s["Match Finished At"] ?? s["Created At"];
  const playedAt =
    typeof created === "number"
      ? created
      : created
        ? Date.parse(String(created)) || num(created)
        : 0;
  return {
    matchId,
    playedAt,
    map: String(s["Map"] ?? "unknown"),
    won: String(s["Result"]) === "1",
    kills,
    deaths: num(s["Deaths"]),
    assists: num(s["Assists"]),
    adr: num(s["ADR"]),
    hsPercent: num(s["Headshots %"]),
    kr: s["K/R Ratio"] !== undefined ? num(s["K/R Ratio"]) : rounds ? kills / rounds : 0,
    rounds,
    score: String(s["Score"] ?? ""),
  };
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/**
 * Pull the team id out of whatever the user pasted: a FACEIT team page URL
 * (https://www.faceit.com/en/teams/<id>, with or without extra path) or the bare id.
 */
export function parseTeamUrl(input: string): string | null {
  const text = input.trim();
  const afterTeams = text.match(/\/teams\/([^/?#\s]+)/i);
  const candidate = afterTeams ? afterTeams[1] : text;
  const id = candidate.match(UUID);
  return id ? id[0].toLowerCase() : null;
}
