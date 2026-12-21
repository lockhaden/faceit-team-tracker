import { useMemo, useState } from "react";
import type { TeamData } from "../state/useTeamData";
import type { GameRange } from "../state/settings";
import { fmt, form, mapLabel, mapRecords, teamMatches, type StatLine } from "../lib/stats";
import { playerRangeStats, rangeLabel, sliceByPlayer } from "../lib/range";
import { Avatar, EloDelta, Form, LevelBadge, StatTile, kdClass } from "./common";
import { eloGain } from "../lib/elo";

type MatrixMetric = "winRate" | "kd" | "adr" | "matches";
const METRICS: { key: MatrixMetric; label: string }[] = [
  { key: "winRate", label: "Win %" },
  { key: "kd", label: "K/D" },
  { key: "adr", label: "ADR" },
  { key: "matches", label: "Matches" },
];

export function Overview({
  data,
  range,
  minTogether,
  onSelectPlayer,
}: {
  data: TeamData;
  range: GameRange;
  minTogether: number;
  onSelectPlayer: (id: string) => void;
}) {
  const [metric, setMetric] = useState<MatrixMetric>("winRate");
  const rows = useMemo(
    () =>
      data.roster.map((p) => {
        const matches = data.matchesByPlayer[p.playerId] ?? [];
        const stats = playerRangeStats(matches, data.lifetimeByPlayer[p.playerId], range);
        const elo = eloGain(matches, p.elo, range, data.eloSnapshots[p.playerId]);
        return { player: p, stats, elo, form: form(matches) };
      }),
    [data, range],
  );
  const team = useMemo(
    () => teamMatches(sliceByPlayer(data.matchesByPlayer, range), minTogether),
    [data, range, minTogether],
  );
  const maps = useMemo(() => mapRecords(team), [team]);
  const teamWins = team.filter((m) => m.won).length;
  const withElo = rows.filter((r) => r.player.elo);
  const avgElo = Math.round(withElo.reduce((a, r) => a + (r.player.elo ?? 0), 0) / Math.max(withElo.length, 1));
  const bestMap = maps.filter((m) => m.played >= 2).sort((a, b) => b.winRate - a.winRate)[0];

  // Map columns: every map anyone played, most played first.
  const mapColumns = useMemo(() => {
    const totals = new Map<string, { label: string; matches: number }>();
    for (const r of rows)
      for (const l of r.stats.maps) {
        const t = totals.get(l.key) ?? { label: l.label, matches: 0 };
        t.matches += l.matches;
        totals.set(l.key, t);
      }
    return [...totals.entries()].sort((a, b) => b[1].matches - a[1].matches).map(([key, t]) => ({ key, label: t.label }));
  }, [rows]);

  const teamNote = range === "all" ? " (from the last 100 games)" : "";

  return (
    <div className="page">
      <h1>Team overview</h1>
      <div className="tiles">
        <StatTile
          label="Average ELO"
          value={avgElo || "–"}
          hint={teamEloHint(rows.map((r) => r.elo?.gain ?? null), range)}
        />
        <StatTile label="Team matches" value={team.length} hint={`${minTogether}+ of you together${teamNote}`} />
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

      <h2>Roster · {rangeLabel(range)}</h2>
      <table className="table clickable">
        <thead>
          <tr>
            <th>Player</th>
            <th>Lvl</th>
            <th className="num">ELO</th>
            <th className="num" title="ELO won or lost over the selected games">ELO ±</th>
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
          {rows.map(({ player, stats, elo, form: f }) => {
            const s = stats.overall;
            return (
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
                <td className="num">
                  <EloDelta
                    gain={elo?.gain}
                    title={elo ? `${elo.from} → ${elo.to} over ${elo.matches} games${elo.source === "snapshots" ? " (from saved ELO readings)" : ""}` : undefined}
                  />
                </td>
                <td className="num">{s.matches}</td>
                <td className="num">{fmt(s.winRate)}</td>
                <td className={`num ${s.kd !== null ? kdClass(s.kd) : ""}`}>{fmt(s.kd, 2)}</td>
                <td className="num">{fmt(s.kr, 2)}</td>
                <td className="num">{fmt(s.adr)}</td>
                <td className="num">{fmt(s.hsPercent)}</td>
                <td><Form results={f} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="section-head">
        <h2>Maps by player · {rangeLabel(range)}</h2>
        <div className="segmented">
          {METRICS.map((m) => (
            <button key={m.key} className={m.key === metric ? "active" : ""} onClick={() => setMetric(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {mapColumns.length === 0 ? (
        <p className="muted">No map data yet.</p>
      ) : (
        <div className="table-scroll">
          <table className="table matrix">
            <thead>
              <tr>
                <th>Player</th>
                {mapColumns.map((c) => <th key={c.key} className="num">{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ player, stats }) => (
                <tr key={player.playerId}>
                  <td>{player.nickname}</td>
                  {mapColumns.map((c) => {
                    const l = stats.maps.find((m) => m.key === c.key);
                    return <MatrixCell key={c.key} line={l} metric={metric} />;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2>Map pool (team matches{teamNote})</h2>
      {maps.length === 0 ? (
        <p className="muted">No team matches in this range.</p>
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

/** One player × map cell, tinted green/red by how good the value is. */
function MatrixCell({ line, metric }: { line?: StatLine; metric: MatrixMetric }) {
  if (!line || line.matches === 0) return <td className="num muted">–</td>;
  const value = line[metric];
  let tone = "";
  if (metric === "winRate") tone = line.winRate >= 55 ? "good" : line.winRate < 45 ? "bad" : "";
  if (metric === "kd" && line.kd !== null) tone = kdClass(line.kd);
  if (metric === "adr" && line.adr !== null) tone = line.adr >= 85 ? "good" : line.adr < 70 ? "bad" : "";
  const text = metric === "kd" ? fmt(value, 2) : metric === "matches" ? String(value) : fmt(value);
  return (
    <td className={`num ${tone}`} title={`${line.matches} matches`}>
      {text}
      {metric !== "matches" && <span className="cell-sub">{line.matches}</span>}
    </td>
  );
}

function teamEloHint(gains: (number | null)[], range: GameRange): string | undefined {
  const known = gains.filter((g): g is number => g !== null);
  if (!known.length) return undefined;
  const avg = Math.round(known.reduce((a, b) => a + b, 0) / known.length);
  return `${avg > 0 ? "+" : ""}${avg} avg ELO · ${rangeLabel(range).toLowerCase()}`;
}
