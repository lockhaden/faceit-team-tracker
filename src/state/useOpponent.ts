import { useCallback, useRef, useState } from "react";
import { FaceitClient, type LifetimeStats } from "../api/faceit";
import { demoOpponent } from "../api/demo";
import type { PlayerMatch, RosterPlayer, TrackedTeam } from "../api/types";
import { MAX_RECENT } from "./settings";

export interface OpponentData {
  team: TrackedTeam;
  roster: RosterPlayer[];
  matchesByPlayer: Record<string, PlayerMatch[]>;
  lifetimeByPlayer: Record<string, LifetimeStats>;
  errors: Record<string, string>;
}

export interface LoadProgress {
  done: number;
  total: number;
  label: string;
}

/** Loads an opponent team step by step so the UI can show a progress bar. */
export function useOpponent() {
  const [data, setData] = useState<OpponentData | null>(null);
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runId = useRef(0);

  /**
   * Load an opponent. Pass a team id, or (for opponents without a FACEIT team,
   * e.g. a mixed lineup in a cup) a name plus the player list.
   */
  const load = useCallback(async (
    teamId: string,
    apiKey: string | null,
    fallback?: { name: string; avatar?: string; players: { playerId: string; nickname: string }[] },
  ) => {
    const id = ++runId.current;
    const alive = () => id === runId.current;
    setError(null);
    setProgress({ done: 0, total: 1, label: "Looking up team…" });
    try {
      if (!apiKey) {
        // Demo mode: fake a short load so the flow looks like the real one.
        const demo = demoOpponent();
        const total = demo.roster.length + 1;
        for (let i = 0; i <= demo.roster.length; i++) {
          if (!alive()) return;
          setProgress({ done: i, total, label: i === 0 ? "Looking up team…" : `Loading ${demo.roster[i - 1].nickname}…` });
          await new Promise((r) => setTimeout(r, 250));
        }
        if (alive()) setData(demo);
        return;
      }

      const client = new FaceitClient(apiKey);
      let team: TrackedTeam;
      let members: RosterPlayer[];
      if (teamId) {
        team = await client.getTeam(teamId);
        members = await client.getTeamMembers(teamId);
      } else if (fallback) {
        team = { teamId: "", name: fallback.name, avatar: fallback.avatar };
        members = fallback.players.map((p) => ({ playerId: p.playerId, nickname: p.nickname }));
      } else {
        throw new Error("No opponent to load.");
      }
      if (!alive()) return;
      // 3 requests per player: profile, recent matches, lifetime.
      const total = 1 + members.length * 3;
      let done = 1;
      const step = (label: string) => alive() && setProgress({ done, total, label });
      step(`Found ${team.name}`);

      const result: OpponentData = { team, roster: [], matchesByPlayer: {}, lifetimeByPlayer: {}, errors: {} };
      for (const m of members) {
        try {
          step(`Loading ${m.nickname}: profile`);
          result.roster.push(await client.getPlayer(m.playerId));
          done++;
          step(`Loading ${m.nickname}: recent matches`);
          result.matchesByPlayer[m.playerId] = await client.getRecentMatches(m.playerId, MAX_RECENT);
          done++;
          step(`Loading ${m.nickname}: lifetime stats`);
          const elo = await client.getEloHistory(m.playerId).catch(() => null);
          if (elo) for (const x of result.matchesByPlayer[m.playerId]) x.eloAfter = elo.get(x.matchId);
          const life = await client.getLifetime(m.playerId).catch(() => null);
          if (life) result.lifetimeByPlayer[m.playerId] = life;
          done++;
        } catch (e) {
          if (!result.roster.some((p) => p.playerId === m.playerId)) result.roster.push(m);
          result.matchesByPlayer[m.playerId] ??= [];
          result.errors[m.playerId] = e instanceof Error ? e.message : String(e);
          done = 1 + result.roster.length * 3;
        }
        if (!alive()) return;
      }
      setData(result);
    } catch (e) {
      if (alive()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (alive()) setProgress(null);
    }
  }, []);

  const clear = useCallback(() => {
    runId.current++;
    setData(null);
    setProgress(null);
    setError(null);
  }, []);

  return { data, progress, error, load, clear };
}
