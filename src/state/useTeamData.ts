import { useCallback, useEffect, useState } from "react";
import { FaceitClient, type LifetimeStats } from "../api/faceit";
import { DEMO_ROSTER, demoLifetime, demoMatches } from "../api/demo";
import type { PlayerMatch, RosterPlayer } from "../api/types";
import { MAX_RECENT, effectiveApiKey, loadValue, saveValue, type Settings } from "./settings";
import { addSnapshot, type EloSnapshot } from "../lib/elo";

export interface TeamData {
  roster: RosterPlayer[];
  /** Up to the last 100 matches per player, newest first. */
  matchesByPlayer: Record<string, PlayerMatch[]>;
  /** Lifetime (all games) stats per player, when FACEIT has them. */
  lifetimeByPlayer: Record<string, LifetimeStats>;
  /** ELO readings the app saved on earlier refreshes, oldest first. */
  eloSnapshots: Record<string, EloSnapshot[]>;
  errors: Record<string, string>;
  loading: boolean;
  lastUpdated: number | null;
  refresh: () => void;
}

export function useTeamData(settings: Settings | null): TeamData {
  const [roster, setRoster] = useState<RosterPlayer[]>([]);
  const [matchesByPlayer, setMatches] = useState<Record<string, PlayerMatch[]>>({});
  const [lifetimeByPlayer, setLifetime] = useState<Record<string, LifetimeStats>>({});
  const [eloSnapshots, setSnapshots] = useState<Record<string, EloSnapshot[]>>({});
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
      const nextLifetime: Record<string, LifetimeStats> = {};

      const apiKey = effectiveApiKey(s);
      if (s.demoMode || !apiKey) {
        nextRoster = DEMO_ROSTER;
        for (const p of nextRoster) {
          nextMatches[p.playerId] = demoMatches(p.playerId, MAX_RECENT);
          nextLifetime[p.playerId] = demoLifetime(p.playerId);
        }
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
            nextMatches[p.playerId] = (await client.getRecentMatches(p.playerId, MAX_RECENT)).sort(
              (a, b) => b.playedAt - a.playedAt,
            );
            // Per-match ELO is best effort (unofficial endpoint).
            const elo = await client.getEloHistory(p.playerId).catch(() => null);
            if (elo) for (const m of nextMatches[p.playerId]) m.eloAfter = elo.get(m.matchId) ?? m.eloAfter;
            // Lifetime stats are optional: a brand-new account may have none yet.
            const lifetime = await client.getLifetime(p.playerId).catch(() => null);
            if (lifetime) nextLifetime[p.playerId] = lifetime;
          } catch (e) {
            nextRoster.push(p);
            nextMatches[p.playerId] = [];
            nextErrors[p.playerId] = e instanceof Error ? e.message : String(e);
          }
          if (cancelled) return;
        }
      }
      if (cancelled) return;
      // Record today's ELO so gains can be shown even without per-match ELO.
      const snaps = await loadValue<Record<string, EloSnapshot[]>>("eloSnapshots", {});
      if (!(s.demoMode || !apiKey)) {
        for (const p of nextRoster) if (p.elo) snaps[p.playerId] = addSnapshot(snaps[p.playerId] ?? [], p.elo);
        saveValue("eloSnapshots", snaps).catch(() => {});
      }
      if (cancelled) return;
      setSnapshots(snaps);
      setRoster(nextRoster);
      setMatches(nextMatches);
      setLifetime(nextLifetime);
      setErrors(nextErrors);
      setLastUpdated(Date.now());
      setLoading(false);
    }

    run(settings);
    return () => {
      cancelled = true;
    };
    // Range only changes how loaded data is sliced, so it must not trigger a refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.apiKey, settings?.demoMode, settings?.team?.teamId, settings?.roster, tick]);

  return { roster, matchesByPlayer, lifetimeByPlayer, eloSnapshots, errors, loading, lastUpdated, refresh };
}
