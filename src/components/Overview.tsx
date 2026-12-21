import { useMemo } from "react";
import type { TeamData } from "../state/useTeamData";
import { form, mapLabel, mapRecords, summarize, teamMatches } from "../lib/stats";
import { Avatar, Form, LevelBadge, StatTile, kdClass } from "./common";

export function Overview({
  data,
  minTogether,
  onSelectPlayer,
}: {
  data: TeamData;
  minTogether: number;
  onSelectPlayer: (id: string) => void;
}) {
  const rows = useMemo(
    () =>
      data.roster.map((p) => {
        const matches = data.matchesByPlayer[p.playerId] ?? [];
        return { player: p, summary: summarize(matches), form: form(matches) };
      }),
    [data],
  );
  const team = useMemo(() => teamMatches(data.matchesByPlayer, minTogether), [data, minTogether]);
  const maps = useMemo(() => mapRecords(team), [team]);
  const teamWins = team.filter((m) => m.won).length;
  const avgElo = Math.round(
    rows.reduce((a, r) => a + (r.player.elo ?? 0), 0) / Math.max(rows.filter((r) => r.player.elo).length, 1),
  );
  const bestMap = maps.filter((m) => m.played >= 2).sort((a, b) => b.winRate - a.winRate)[0];

  return (
    <div className="page">
      <h1>Team overview</h1>
      <div className="tiles">
        <StatTile label="Average ELO" value={avgElo || "–"} />
        <StatTile label="Team matches" value={team.length} hint={`${minTogether}+ of you in the same game`} />
        <StatTile
          label="Team win rate"
          value={team.length ? `${Math.round((teamWins / team.length) * 100)}%` : "–"}
          hint={`${teamWins}W ${team.length - teamWins}L`}
        />
        <StatTile
          label="Best map"
          value={bestMap ? mapLabel(bestMap.map) : "–"}
          hint={bestMap ? `${bestMap.winRate}% over ${bestMap.played}` : undefined}
        />
      </div>

      <h2>Roster</h2>
      <table className="table clickable">
        <thead>
          <tr>
            <th>Player</th>
            <th>Lvl</th>
            <th className="num">ELO</th>
            <th className="num">Matches</th>
            <th className="num">Win %</th>
            <th className="num">K/D</th>
            <th className="num">K/R</th>
            <th className="num">ADR</th>
            <th className="num">HS %</th>
            <th>Last 5</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player, summary, form: f }) => (
            <tr key={player.playerId} onClick={() => onSelectPlayer(player.playerId)}>
              <td>
                <span className="player-cell">
                  <Avatar player={player} size={28} />
                  {player.nickname}
                  {data.errors[player.playerId] && (
                    <span className="error-dot" title={data.errors[player.playerId]}>!</span>
                  )}
                </span>
              </td>
              <td><LevelBadge level={player.skillLevel} /></td>
              <td className="num">{player.elo ?? "–"}</td>
              <td className="num">{summary.matches}</td>
              <td className="num">{summary.winRate}</td>
              <td className={`num ${kdClass(summary.kd)}`}>{summary.kd.toFixed(2)}</td>
              <td className="num">{summary.kr.toFixed(2)}</td>
              <td className="num">{summary.adr}</td>
              <td className="num">{summary.hsPercent}</td>
              <td><Form results={f} /></td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Map pool (team matches)</h2>
      {maps.length === 0 ? (
        <p className="muted">No team matches yet in the loaded history.</p>
      ) : (
        <div className="maps">
          {maps.map((m) => (
            <div key={m.map} className="map-row">
              <span className="map-name">{mapLabel(m.map)}</span>
              <span className="bar">
                <span className="bar-fill" style={{ width: `${m.winRate}%` }} />
              </span>
              <span className="map-meta">
                {m.winRate}% · {m.wins}-{m.played - m.wins}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
