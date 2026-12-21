import { GAME_RANGES, type GameRange } from "../state/settings";
import { rangeLabel } from "../lib/range";

export function RangeSelect({ value, onChange }: { value: GameRange; onChange: (r: GameRange) => void }) {
  return (
    <label className="range-select">
      <span className="muted small">Stats from</span>
      <select
        value={String(value)}
        onChange={(e) => onChange(e.target.value === "all" ? "all" : (Number(e.target.value) as GameRange))}
      >
        {GAME_RANGES.map((r) => (
          <option key={String(r)} value={String(r)}>
            {rangeLabel(r)}
          </option>
        ))}
      </select>
    </label>
  );
}
