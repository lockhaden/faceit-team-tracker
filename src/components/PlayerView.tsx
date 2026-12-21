import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PlayerMatch } from "../api/types";
import type { TeamData } from "../state/useTeamData";
import { mapLabel, mapRecords, rolling, summarize } from "../lib/stats";
import { Avatar, LevelBadge, StatTile, formatDate, kdClass } from "./common";

const METRICS: { key: string; label: string; pick: (m: PlayerMatch) => number }[] = [
  { key: "kd", label: "K/D", pick: (m) => (m.deaths ? m.kills / m.deaths : m.kills) },
  { key: "adr", label: "ADR", pick: (m) => m.adr },
  { key: "kr", label: "K/R", pick: (m) => m.kr },
  { key: "hs", label: "HS %", pick: (m) => m.hsPercent },
];

export function PlayerView({ data, playerId, onBack }: { data: TeamData; playerId: string; onBack: () => void }) {
  const player = data.roster.find((p) => p.playerId === playerId);
  const matches = data.matchesByPlayer[playerId] ?? [];
  const [metric, setMetric] = useState(METRICS[0]);
  const summary = useMemo(() => summarize(matches), [matches]);
  const trend = useMemo(() => rolling(matches, metric.pick, 5), [matches, metric]);
  const maps = useMemo(() => mapRecords(matches), [matches]);

  if (!player) return <div className="page">Player not found.</div>;

  return (
    <div className="page">
      <button className="link" onClick={onBack}>← Back to team</button>
      <div className="player-header">
        <Avatar player={player} size={56} />
        <div>
          <h1>{player.nickname}</h1>
          <span className="muted">
            <LevelBadge level={player.skillLevel} /> {player.elo ?? "–"} ELO
            {player.country ? ` · ${player.country.toUpperCase()}` : ""}
          </span>
        </div>
      </div>
      {data.errors[playerId] && <div className="banner error">{data.errors[playerId]}</div>}

      <div className="tiles">
        <StatTile label="Matches" value={summary.matches} hint={`${summary.wins}W ${summary.matches - summary.wins}L`} />
        <StatTile label="Win rate" value={`${summary.winRate}%`} />
        <StatTile label="K/D" value={summary.kd.toFixed(2)} />
        <StatTile label="ADR" value={summary.adr} />
        <StatTile label="HS %" value={summary.hsPercent} />
        <StatTile label="Avg kills" value={summary.avgKills} />
      </div>

      <div className="section-head">
        <h2>Trend (5-match rolling average)</h2>
        <div className="segmented">
          {METRICS.map((m) => (
            <button key={m.key} className={m.key === metric.key ? "active" : ""} onClick={() => setMetric(m)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={trend} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="index" stroke="var(--muted)" tickLine={false} />
            <YAxis stroke="var(--muted)" tickLine={false} domain={["auto", "auto"]} />
            <Tooltip
              contentStyle={{ background: "var(--panel)", border: "1px solid var(--border)" }}
              labelFormatter={(i) => formatDate(trend[Number(i) - 1]?.playedAt ?? 0)}
            />
            <Line type="monotone" dataKey="raw" name="Match" stroke="var(--muted)" dot={false} strokeWidth={1} />
            <Line type="monotone" dataKey="value" name="Rolling" stroke="var(--accent)" dot={false} strokeWidth={2.5} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <h2>Maps</h2>
      <div className="maps">
        {maps.map((m) => (
          <div key={m.map} className="map-row">
            <span className="map-name">{mapLabel(m.map)}</span>
            <span className="bar"><span className="bar-fill" style={{ width: `${m.winRate}%` }} /></span>
            <span className="map-meta">{m.winRate}% · {m.wins}-{m.played - m.wins}</span>
          </div>
        ))}
      </div>

      <h2>Recent matches</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Date</th><th>Map</th><th>Result</th><th>Score</th>
            <th className="num">K</th><th className="num">D</th><th className="num">A</th>
            <th className="num">K/D</th><th className="num">ADR</th><th className="num">HS %</th>
          </tr>
        </thead>
        <tbody>
          {[...matches].sort((a, b) => b.playedAt - a.playedAt).map((m) => {
            const kd = m.deaths ? m.kills / m.deaths : m.kills;
            return (
              <tr key={m.matchId}>
                <td>{formatDate(m.playedAt)}</td>
                <td>{mapLabel(m.map)}</td>
                <td className={m.won ? "good" : "bad"}>{m.won ? "Win" : "Loss"}</td>
                <td>{m.score}</td>
                <td className="num">{m.kills}</td>
                <td className="num">{m.deaths}</td>
                <td className="num">{m.assists}</td>
                <td className={`num ${kdClass(kd)}`}>{kd.toFixed(2)}</td>
                <td className="num">{m.adr}</td>
                <td className="num">{m.hsPercent}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
