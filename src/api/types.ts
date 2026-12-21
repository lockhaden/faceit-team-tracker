// Shapes we actually use from the FACEIT Data API v4.
// Only the fields the app reads are typed; the API returns more.

export interface FaceitGameInfo {
  faceit_elo?: number;
  skill_level?: number;
  region?: string;
  game_player_name?: string;
}

export interface FaceitPlayer {
  player_id: string;
  nickname: string;
  avatar?: string;
  country?: string;
  faceit_url?: string;
  games?: Record<string, FaceitGameInfo>;
}

/** One item of GET /players/{id}/games/{game}/stats. Stat values come back as strings. */
export interface FaceitMatchStatsItem {
  stats: Record<string, string | number | undefined>;
}

export interface FaceitMatchStatsPage {
  items: FaceitMatchStatsItem[];
  start?: number;
  end?: number;
}

/** Normalised per-match row that the rest of the app works with. */
export interface PlayerMatch {
  matchId: string;
  playedAt: number; // epoch ms
  map: string;
  won: boolean;
  kills: number;
  deaths: number;
  assists: number;
  adr: number;
  hsPercent: number;
  kr: number; // kills per round
  rounds: number;
  score: string; // e.g. "13 / 9"
}

export interface RosterPlayer {
  playerId: string;
  nickname: string;
  avatar?: string;
  country?: string;
  elo?: number;
  skillLevel?: number;
}

export interface FaceitTeamSummary {
  team_id: string;
  name: string;
  nickname?: string;
  avatar?: string;
  game?: string;
}

export interface FaceitTeamMember {
  user_id: string;
  nickname: string;
  avatar?: string;
  country?: string;
  skill_level?: number;
}

export interface FaceitTeam extends FaceitTeamSummary {
  leader?: string;
  members?: FaceitTeamMember[];
}

export interface TrackedTeam {
  teamId: string;
  name: string;
  avatar?: string;
}

/** GET /players/{id}/stats/{game}: lifetime totals plus per-map segments. Values are strings. */
export interface FaceitLifetimeStats {
  lifetime?: Record<string, string | number | undefined>;
  segments?: { type?: string; mode?: string; label?: string; stats?: Record<string, string | number | undefined> }[];
}
