import type { RosterPlayer } from "../api/types";

const LEVEL_COLORS = [
  "#eeeeee", "#1ce400", "#1ce400", "#ffc800", "#ffc800",
  "#ffc800", "#ffc800", "#ff6309", "#ff6309", "#fe1f00",
];

export function LevelBadge({ level }: { level?: number }) {
  if (!level) return <span className="level level-none">–</span>;
  const color = LEVEL_COLORS[Math.min(Math.max(level, 1), 10) - 1];
  return (
    <span className="level" style={{ borderColor: color, color }} title={`Skill level ${level}`}>
      {level}
    </span>
  );
}

export function Avatar({ player, size = 32 }: { player: RosterPlayer; size?: number }) {
  if (player.avatar) {
    return <img className="avatar" src={player.avatar} width={size} height={size} alt="" />;
  }
  return (
    <span className="avatar avatar-fallback" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {player.nickname.slice(0, 2).toUpperCase()}
    </span>
  );
}

export function Form({ results }: { results: ("W" | "L")[] }) {
  return (
    <span className="form">
      {results.map((r, i) => (
        <span key={i} className={r === "W" ? "form-w" : "form-l"}>
          {r}
        </span>
      ))}
    </span>
  );
}

export function StatTile({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "good" | "bad" }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className={`tile-value ${tone ?? ""}`}>{value}</div>
      {hint && <div className="tile-hint">{hint}</div>}
    </div>
  );
}

export function kdClass(kd: number) {
  return kd >= 1.15 ? "good" : kd < 0.9 ? "bad" : "";
}

export function formatDate(ms: number) {
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "+42" / "-17" ELO change, coloured. Shows "–" when unknown. */
export function EloDelta({ gain, title }: { gain: number | null | undefined; title?: string }) {
  if (gain === null || gain === undefined) return <span className="muted" title={title ?? "Not enough ELO history yet"}>–</span>;
  return (
    <span className={gain > 0 ? "good" : gain < 0 ? "bad" : "muted"} title={title}>
      {gain > 0 ? `+${gain}` : gain}
    </span>
  );
}
