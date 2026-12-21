import { useMemo } from "react";
import type { TeamData } from "../state/useTeamData";
import { mapLabel, teamMatches } from "../lib/stats";
import { formatDate, kdClass } from "./common";
import type { GameRange } from "../state/settings";
import { rangeLabel, sliceByPlayer } from "../lib/range";

export function TeamMatches({ data, minTogether, range }: { data: TeamData; minTogether: number; range: GameRange }) {
  const matches = useMemo(
    () => teamMatches(sliceByPlayer(data.matchesByPlayer, range), minTogether),
    [data, minTogether, range],
  );
  const nick = (id: string) => data.roster.find((p) => p.playerId === id)?.nickname ?? id;

  return (
    <div className="page">
      <h1>Team matches</h1>
      <p className="muted">Games where {minTogether} or more roster players were on the same side · {range === "all" ? "last 100 games" : rangeLabel(range)}.</p>
      {matches.length === 0 && <p className="muted">None found in the loaded history.</p>}
      <div className="match-list">
        {matches.map((m) => (
          <div key={m.matchId} className={`match-card ${m.won ? "won" : "lost"}`}>
            <div className="match-head">
              <span className="match-result">{m.won ? "WIN" : "LOSS"}</span>
              <span>{mapLabel(m.map)}</span>
              <span className="muted">{m.score}</span>
              <span className="muted right">{formatDate(m.playedAt)}</span>
            </div>
            <table className="table compact">
              <tbody>
                {m.lineup.map(({ playerId, match }) => {
                  const kd = match.deaths ? match.kills / match.deaths : match.kills;
                  return (
                    <tr key={playerId}>
                      <td>{nick(playerId)}</td>
                      <td className="num">{match.kills}-{match.deaths}-{match.assists}</td>
                      <td className={`num ${kdClass(kd)}`}>{kd.toFixed(2)}</td>
                      <td className="num">{match.adr} ADR</td>
                      <td className="num">{match.hsPercent}% HS</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
