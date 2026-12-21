import { useCallback, useEffect, useState } from "react";
import { FaceitClient } from "../api/faceit";
import { DEMO_ROSTER, demoMatches } from "../api/demo";
import type { PlayerMatch, RosterPlayer } from "../api/types";
import { effectiveApiKey, type Settings } from "./settings";

export interface TeamData {
  roster: RosterPlayer[];
  matchesByPlayer: Record<string, PlayerMatch[]>;
  errors: Record<string, string>;
  loading: boolean;
  lastUpdated: number | null;
  refresh: () => void;
}

export function useTeamData(settings: Settings | null): TeamData {
  const [roster, setRoster] = useState<RosterPlayer[]>([]);
  const [matchesByPlayer, setMatches] = useState<Record<string, PlayerMatch[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!settings) return;
    let cancelled = false;

    async function run(s: Settings) {
      setLoading(true);
      const nextErrors: Record<string, string> = {};
      let nextRoster: RosterPlayer[];
      const nextMatches: Record<string, PlayerMatch[]> = {};

      const apiKey = effectiveApiKey(s);
      if (s.demoMode || !apiKey) {
        nextRoster = DEMO_ROSTER;
        for (const p of nextRoster) nextMatches[p.playerId] = demoMatches(p.playerId, s.matchLimit);
      } else {
        const client = new FaceitClient(apiKey);
        let base = s.roster;
        if (s.team) {
          try {
            base = await client.getTeamMembers(s.team.teamId);
          } catch (e) {
            nextErrors.team = e instanceof Error ? e.message : String(e);
          }
        }
        // One player at a time keeps us well under FACEIT's rate limits.
        nextRoster = [];
        for (const p of base) {
          try {
            const fresh = await client.getPlayer(p.playerId);
            nextRoster.push(fresh);
            nextMatches[p.playerId] = await client.getRecentMatches(p.playerId, s.matchLimit);
          } catch (e) {
            nextRoster.push(p);
            nextMatches[p.playerId] = [];
            nextErrors[p.playerId] = e instanceof Error ? e.message : String(e);
          }
          if (cancelled) return;
        }
      }
      if (cancelled) return;
      setRoster(nextRoster);
      setMatches(nextMatches);
      setErrors(nextErrors);
      setLastUpdated(Date.now());
      setLoading(false);
    }

    run(settings);
    return () => {
      cancelled = true;
    };
  }, [settings, tick]);

  return { roster, matchesByPlayer, errors, loading, lastUpdated, refresh };
}
