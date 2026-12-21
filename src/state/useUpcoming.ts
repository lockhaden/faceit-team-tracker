import { useCallback, useEffect, useRef, useState } from "react";
import { FaceitClient } from "../api/faceit";
import { DEMO_OPPONENT_ROSTER } from "../api/demo";
import type { FaceitMatchSummary, RosterPlayer } from "../api/types";
import { ourCompetitions, ourUpcoming, type UpcomingMatch } from "../lib/upcoming";
import type { LoadProgress } from "./useOpponent";

/**
 * Finds our scheduled team matches. FACEIT's API has no "team schedule"
 * endpoint, so we look at which championships (leagues, cups) the roster played
 * in recently, then list those championships' upcoming matches that involve us.
 */
export function useUpcoming(opts: {
  apiKey: string | null;
  teamId?: string;
  roster: RosterPlayer[];
  minTogether: number;
  enabled: boolean;
}) {
  const [matches, setMatches] = useState<UpcomingMatch[] | null>(null);
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runId = useRef(0);
  const rosterKey = opts.roster.map((p) => p.playerId).join(",");

  const refresh = useCallback(async () => {
    const id = ++runId.current;
    const alive = () => id === runId.current;
    setError(null);

    if (!opts.apiKey) {
      setProgress({ done: 0, total: 1, label: "Checking schedule…" });
      await new Promise((r) => setTimeout(r, 400));
      if (!alive()) return;
      const now = Date.now();
      setMatches([
        {
          matchId: "demo-upcoming-1",
          scheduledAt: now + 26 * 3600_000,
          status: "SCHEDULED",
          competition: "ESEA Open · Demo Season",
          opponent: { name: "Demo Rivals", teamId: "demo-opponent", players: DEMO_OPPONENT_ROSTER.map((p) => ({ playerId: p.playerId, nickname: p.nickname })) },
        },
        {
          matchId: "demo-upcoming-2",
          scheduledAt: now + 5 * 86400_000,
          status: "SCHEDULED",
          competition: "Weekend Cup · Demo",
          opponent: { name: "Demo Rivals B", teamId: "demo-opponent", players: [] },
        },
      ]);
      setProgress(null);
      return;
    }

    const client = new FaceitClient(opts.apiKey);
    const us = { teamId: opts.teamId, playerIds: opts.roster.map((p) => p.playerId), minTogether: Math.min(opts.minTogether, opts.roster.length || 1) };
    try {
      const total = opts.roster.length + 1;
      const histories: FaceitMatchSummary[][] = [];
      for (const [i, p] of opts.roster.entries()) {
        if (!alive()) return;
        setProgress({ done: i, total, label: `Checking ${p.nickname}'s recent competitions…` });
        histories.push(await client.getHistory(p.playerId).catch(() => []));
      }
      const comps = ourCompetitions(histories, us);
      const found: FaceitMatchSummary[] = [];
      for (const [i, c] of comps.entries()) {
        if (!alive()) return;
        setProgress({ done: opts.roster.length + i / Math.max(comps.length, 1), total, label: "Looking for scheduled matches…" });
        found.push(...(await client.getChampionshipMatches(c, "upcoming").catch(() => [])));
        found.push(...(await client.getChampionshipMatches(c, "ongoing").catch(() => [])));
      }
      if (alive()) setMatches(ourUpcoming(found, us));
    } catch (e) {
      if (alive()) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (alive()) setProgress(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.apiKey, opts.teamId, rosterKey, opts.minTogether]);

  useEffect(() => {
    if (opts.enabled && opts.roster.length) refresh();
  }, [opts.enabled, refresh, opts.roster.length]);

  return { matches, progress, error, refresh };
}
