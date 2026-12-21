import { useState } from "react";
import { FaceitClient } from "../api/faceit";
import type { Settings } from "../state/settings";
import { Avatar, LevelBadge } from "./common";

export function SettingsView({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const [keyDraft, setKeyDraft] = useState(settings.apiKey);
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  async function addPlayer() {
    const nick = nickname.trim();
    if (!nick) return;
    if (!settings.apiKey) {
      setMessage({ kind: "error", text: "Save a FACEIT API key first to look up players." });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const player = await new FaceitClient(settings.apiKey, settings.game).findPlayerByNickname(nick);
      if (settings.roster.some((p) => p.playerId === player.playerId)) {
        setMessage({ kind: "error", text: `${player.nickname} is already on the roster.` });
      } else {
        onChange({ ...settings, roster: [...settings.roster, player], demoMode: false });
        setMessage({ kind: "ok", text: `Added ${player.nickname}.` });
        setNickname("");
      }
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page settings">
      <h1>Settings</h1>

      <section>
        <h2>FACEIT API key</h2>
        <p className="muted">
          Create a free key in the FACEIT Developer Portal (App Studio → API keys). A server-side key is
          recommended. It is stored only on this computer.
        </p>
        <div className="row">
          <input
            type="password"
            placeholder="Paste your API key"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
          />
          <button
            onClick={() => onChange({ ...settings, apiKey: keyDraft.trim(), demoMode: !keyDraft.trim() })}
          >
            Save key
          </button>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.demoMode}
            onChange={(e) => onChange({ ...settings, demoMode: e.target.checked })}
          />
          Demo mode (show sample data instead of your roster)
        </label>
      </section>

      <section>
        <h2>Roster</h2>
        <div className="row">
          <input
            placeholder="FACEIT nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addPlayer()}
          />
          <button onClick={addPlayer} disabled={busy}>{busy ? "Looking up…" : "Add player"}</button>
        </div>
        {message && <div className={`banner ${message.kind}`}>{message.text}</div>}
        {settings.roster.length === 0 ? (
          <p className="muted">No players yet.</p>
        ) : (
          <ul className="roster-list">
            {settings.roster.map((p) => (
              <li key={p.playerId}>
                <Avatar player={p} size={28} />
                <span>{p.nickname}</span>
                <LevelBadge level={p.skillLevel} />
                <button
                  className="link danger"
                  onClick={() =>
                    onChange({ ...settings, roster: settings.roster.filter((r) => r.playerId !== p.playerId) })
                  }
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Tracking</h2>
        <div className="grid2">
          <label>
            Game
            <select value={settings.game} onChange={(e) => onChange({ ...settings, game: e.target.value })}>
              <option value="cs2">Counter-Strike 2</option>
            </select>
          </label>
          <label>
            Matches per player
            <select
              value={settings.matchLimit}
              onChange={(e) => onChange({ ...settings, matchLimit: Number(e.target.value) })}
            >
              {[20, 30, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label>
            Team match = at least
            <select
              value={settings.minTogether}
              onChange={(e) => onChange({ ...settings, minTogether: Number(e.target.value) })}
            >
              {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} roster players</option>)}
            </select>
          </label>
        </div>
      </section>
    </div>
  );
}
