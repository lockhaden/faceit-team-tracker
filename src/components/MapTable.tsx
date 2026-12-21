import type { StatLine } from "../lib/stats";
import { fmt } from "../lib/stats";
import { kdClass } from "./common";

/** Per-map stats for one player. Rows sorted by matches played. */
export function MapTable({ lines, overall }: { lines: StatLine[]; overall?: StatLine }) {
  if (lines.length === 0) return <p className="muted">No map data for this range.</p>;
  const best = [...lines].filter((l) => l.matches >= 3).sort((a, b) => b.winRate - a.winRate)[0];
  return (
    <table className="table maps-table">
      <thead>
        <tr>
          <th>Map</th>
          <th className="num">Matches</th>
          <th className="num">W–L</th>
          <th>Win %</th>
          <th className="num">K/D</th>
          <th className="num">K/R</th>
          <th className="num">ADR</th>
          <th className="num">HS %</th>
          <th className="num">Avg kills</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => (
          <tr key={l.key}>
            <td>
              {l.label}
              {best?.key === l.key && <span className="tag">best</span>}
            </td>
            <td className="num">{l.matches}</td>
            <td className="num">{l.wins}–{l.matches - l.wins}</td>
            <td>
              <span className="win-cell">
                <span className="bar small">
                  <span className="bar-fill" style={{ width: `${l.winRate}%` }} />
                </span>
                <span className={l.winRate >= 55 ? "good" : l.winRate < 45 ? "bad" : ""}>{fmt(l.winRate)}</span>
              </span>
            </td>
            <td className={`num ${l.kd !== null ? kdClass(l.kd) : ""}`}>{fmt(l.kd, 2)}</td>
            <td className="num">{fmt(l.kr, 2)}</td>
            <td className="num">{fmt(l.adr)}</td>
            <td className="num">{fmt(l.hsPercent)}</td>
            <td className="num">{fmt(l.avgKills)}</td>
          </tr>
        ))}
        {overall && (
          <tr className="total-row">
            <td>All maps</td>
            <td className="num">{overall.matches}</td>
            <td className="num">{overall.wins}–{overall.matches - overall.wins}</td>
            <td>{fmt(overall.winRate)}</td>
            <td className="num">{fmt(overall.kd, 2)}</td>
            <td className="num">{fmt(overall.kr, 2)}</td>
            <td className="num">{fmt(overall.adr)}</td>
            <td className="num">{fmt(overall.hsPercent)}</td>
            <td className="num">{fmt(overall.avgKills)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
