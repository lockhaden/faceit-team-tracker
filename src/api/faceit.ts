import { mapKey, type StatLine } from "../lib/stats";
import type {
  FaceitMatchStatsItem,
  FaceitLifetimeStats,
  FaceitMatchSummary,
  FaceitTeam,
  TrackedTeam,
  FaceitMatchStatsPage,
  FaceitPlayer,
  PlayerMatch,
  RosterPlayer,
} from "./types";

export const FACEIT_BASE_URL = "https://open.faceit.com/data/v4";
/**
 * FACEIT's own website stats endpoint. Not part of the official Data API, but it is the
 * only public source of per-match ELO. Used best-effort: if it fails, the app falls back
 * to ELO snapshots it records itself.
 */
export const FACEIT_ELO_HISTORY_URL = "https://www.faceit.com/api/stats/v1/stats/time/users";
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

  /** Stats over every CS2 match the player has played, overall and per map. */
  async getLifetime(playerId: string): Promise<LifetimeStats> {
    const raw = await this.get<FaceitLifetimeStats>(`/players/${encodeURIComponent(playerId)}/stats/${GAME}`);
    return parseLifetime(raw);
  }

  /** Match history (finished matches, any competition), newest first. */
  async getHistory(playerId: string, limit = 100, sinceDays = 120): Promise<FaceitMatchSummary[]> {
    const from = Math.floor(Date.now() / 1000) - sinceDays * 86400;
    const page = await this.get<{ items: FaceitMatchSummary[] }>(`/players/${encodeURIComponent(playerId)}/history`, {
      game: GAME,
      from,
      offset: 0,
      limit: Math.min(limit, 100),
    });
    return page.items ?? [];
  }

  async getChampionshipMatches(championshipId: string, type: "upcoming" | "ongoing" = "upcoming"): Promise<FaceitMatchSummary[]> {
    const page = await this.get<{ items: FaceitMatchSummary[] }>(
      `/championships/${encodeURIComponent(championshipId)}/matches`,
      { type, offset: 0, limit: 100 },
    );
    return page.items ?? [];
  }

  /** Per-match ELO (best effort, unofficial endpoint, no API key needed). */
  async getEloHistory(playerId: string): Promise<Map<string, number>> {
    const doFetch = await this.fetchFn;
    const res = await doFetch(
      `${FACEIT_ELO_HISTORY_URL}/${encodeURIComponent(playerId)}/games/${GAME}?page=0&size=100`,
      { headers: { Accept: "application/json" } },
    );
    if (!res.ok) throw new FaceitApiError(`ELO history unavailable (${res.status}).`, res.status);
    return parseEloHistory(await res.json());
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

export interface LifetimeStats {
  overall: StatLine;
  maps: StatLine[];
}

type RawStats = Record<string, string | number | undefined>;
const pick = (s: RawStats, ...keys: string[]): number | null => {
  for (const k of keys) {
    if (s[k] === undefined || s[k] === "") continue;
    const n = num(s[k]);
    if (Number.isFinite(n)) return n;
  }
  return null;
};

function lifetimeLine(key: string, label: string, s: RawStats): StatLine {
  const matches = pick(s, "Matches", "Total Matches") ?? 0;
  const winRate = pick(s, "Win Rate %") ?? 0;
  const wins = pick(s, "Wins") ?? Math.round((winRate / 100) * matches);
  const kills = pick(s, "Kills", "Total Kills with extended stats");
  const deaths = pick(s, "Deaths");
  const rounds = pick(s, "Rounds", "Total Rounds with extended stats");
  return {
    key,
    label,
    matches,
    wins,
    winRate,
    kd: pick(s, "Average K/D Ratio", "K/D Ratio") ?? (kills !== null && deaths ? kills / deaths : null),
    adr: pick(s, "ADR", "Average ADR"),
    hsPercent: pick(s, "Average Headshots %", "Headshots %"),
    kr: pick(s, "Average K/R Ratio", "K/R Ratio") ?? (kills !== null && rounds ? Math.round((kills / rounds) * 100) / 100 : null),
    avgKills: pick(s, "Average Kills") ?? (kills !== null && matches ? Math.round((kills / matches) * 10) / 10 : null),
  };
}

/** Lifetime stats from FACEIT. Only 5v5 map segments are kept. */
export function parseLifetime(raw: FaceitLifetimeStats): LifetimeStats {
  const maps = (raw.segments ?? [])
    .filter((seg) => (seg.type ?? "Map") === "Map" && (!seg.mode || seg.mode === "5v5") && seg.label)
    .map((seg) => lifetimeLine(mapKey(seg.label!), seg.label!, seg.stats ?? {}))
    .filter((l) => l.matches > 0)
    .sort((a, b) => b.matches - a.matches);
  return { overall: lifetimeLine("all", "All maps", raw.lifetime ?? {}), maps };
}

/** Map matchId -> ELO after that match from the website stats endpoint. Tolerates missing fields. */
export function parseEloHistory(raw: unknown): Map<string, number> {
  const out = new Map<string, number>();
  const items = Array.isArray(raw) ? raw : Array.isArray((raw as { items?: unknown[] })?.items) ? (raw as { items: unknown[] }).items : [];
  for (const it of items as Record<string, unknown>[]) {
    const id = it.matchId ?? it.match_id ?? (it._id as { matchId?: string } | undefined)?.matchId;
    const elo = num(it.elo);
    if (typeof id === "string" && elo > 0) out.set(id, elo);
  }
  return out;
}
