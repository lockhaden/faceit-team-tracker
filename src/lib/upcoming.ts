import type { FaceitFaction, FaceitMatchSummary } from "../api/types";

export interface UpcomingMatch {
  matchId: string;
  /** Epoch ms; 0 when FACEIT has no time yet. */
  scheduledAt: number;
  status: string;
  competition: string;
  url?: string;
  opponent: {
    name: string;
    avatar?: string;
    /** FACEIT team id, when the opponent is a registered team. */
    teamId?: string;
    /** Opponent players, used when there is no team id. */
    players: { playerId: string; nickname: string }[];
  };
}

export interface OurSide {
  teamId?: string;
  playerIds: string[];
  /** How many roster players must be in a faction for it to count as "us". */
  minTogether: number;
}

const factionTeamId = (f: FaceitFaction) => f.team_id ?? f.faction_id;
const factionPlayers = (f: FaceitFaction) =>
  (f.roster ?? f.players ?? []).map((p) => ({ playerId: p.player_id, nickname: p.nickname ?? p.player_id }));

function isUs(f: FaceitFaction, us: OurSide): boolean {
  if (us.teamId && factionTeamId(f) === us.teamId) return true;
  const ids = new Set(us.playerIds);
  return factionPlayers(f).filter((p) => ids.has(p.playerId)).length >= us.minTogether;
}

/** Split a match into our faction and theirs, or null when we are not in it. */
function sides(m: FaceitMatchSummary, us: OurSide): { ours: FaceitFaction; theirs: FaceitFaction } | null {
  const factions = Object.values(m.teams ?? {});
  if (factions.length !== 2) return null;
  const [a, b] = factions;
  if (isUs(a, us)) return { ours: a, theirs: b };
  if (isUs(b, us)) return { ours: b, theirs: a };
  return null;
}

/** Championships (leagues, cups) our team has played in recently, from players' match history. */
export function ourCompetitions(histories: FaceitMatchSummary[][], us: OurSide): string[] {
  const ids = new Set<string>();
  for (const history of histories)
    for (const m of history)
      if (m.competition_type === "championship" && m.competition_id && sides(m, us)) ids.add(m.competition_id);
  return [...ids];
}

/** Our scheduled matches from championship match lists, soonest first, without duplicates. */
export function ourUpcoming(matches: FaceitMatchSummary[], us: OurSide, now = Date.now()): UpcomingMatch[] {
  const seen = new Set<string>();
  const out: UpcomingMatch[] = [];
  for (const m of matches) {
    if (seen.has(m.match_id)) continue;
    const s = sides(m, us);
    if (!s) continue;
    const status = (m.status ?? "").toUpperCase();
    if (["FINISHED", "CANCELLED", "ABORTED"].includes(status)) continue;
    seen.add(m.match_id);
    const when = (m.scheduled_at ?? m.started_at ?? 0) * 1000;
    if (when && when < now - 6 * 3600_000 && status !== "ONGOING") continue; // stale
    out.push({
      matchId: m.match_id,
      scheduledAt: when,
      status: status || "SCHEDULED",
      competition: m.competition_name ?? "Championship",
      url: m.faceit_url?.replace("{lang}", "en"),
      opponent: {
        name: s.theirs.name ?? s.theirs.nickname ?? "Unknown team",
        avatar: s.theirs.avatar || undefined,
        teamId: factionTeamId(s.theirs),
        players: factionPlayers(s.theirs),
      },
    });
  }
  return out.sort((a, b) => (a.scheduledAt || Infinity) - (b.scheduledAt || Infinity));
}
