import { useEffect, useState } from "react";
import { FaceitClient, parseTeamUrl } from "../api/faceit";
import { effectiveApiKey, type Settings } from "../state/settings";
import { Avatar, LevelBadge } from "./common";

type Msg = { kind: "error" | "ok"; text: string } | null;
type SectionProps = { settings: Settings; onChange: (s: Settings) => void };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SettingsView({ settings, onChange }: SectionProps) {
  return (
    <div className="page settings">
      <h1>Settings</h1>
      <ApiKeySection settings={settings} onChange={onChange} />
      <TeamSection settings={settings} onChange={onChange} />
      {!settings.team && <ManualRoster settings={settings} onChange={onChange} />}
      <TrackingSection settings={settings} onChange={onChange} />
      <StartupSection />
    </div>
  );
}

function ApiKeySection({ settings, onChange }: SectionProps) {
  const [draft, setDraft] = useState(settings.apiKey);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function save() {
    const key = draft.trim();
    if (!key) {
      onChange({ ...settings, apiKey: "", demoMode: true });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      // Any cheap authenticated call tells us whether FACEIT accepts the key.
      await new FaceitClient(key).findPlayerByNickname("s1mple").catch((e) => {
        if (e?.status === 401 || e?.status === 403) throw e;
      });
      onChange({ ...settings, apiKey: key, demoMode: false });
      setMsg({ kind: "ok", text: "Key saved and accepted by FACEIT." });
    } catch (e) {
      setMsg({ kind: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>1. FACEIT API key</h2>
      <p className="muted small">
        Get a free key at developers.faceit.com → App Studio → your app → API keys. Either key type works.
        The key is saved only on this computer.
      </p>
      <div className="row">
        <input
          type="password"
          placeholder="Paste your API key"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <button className="primary" onClick={save} disabled={busy}>{busy ? "Checking…" : "Save key"}</button>
      </div>
      {msg && <div className={`banner ${msg.kind}`}>{msg.text}</div>}
    </section>
  );
}

function TeamSection({ settings, onChange }: SectionProps) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const apiKey = effectiveApiKey(settings);

  async function track() {
    const teamId = parseTeamUrl(url);
    if (!teamId) {
      setMsg({ kind: "error", text: "That doesn't look like a FACEIT team link. It should look like faceit.com/en/teams/…" });
      return;
    }
    if (!apiKey) {
      setMsg({ kind: "error", text: "Save your API key first." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const team = await new FaceitClient(apiKey).getTeam(teamId);
      onChange({ ...settings, team, demoMode: false });
      setUrl("");
    } catch (e) {
      setMsg({ kind: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>2. Your team</h2>
      {settings.team ? (
        <div className="account-card">
          <Avatar player={{ playerId: settings.team.teamId, nickname: settings.team.name, avatar: settings.team.avatar }} size={40} />
          <div>
            <div className="strong">{settings.team.name}</div>
            <div className="muted small">Roster follows this team's members on FACEIT</div>
          </div>
          <button className="right" onClick={() => onChange({ ...settings, team: null })}>Change team</button>
        </div>
      ) : (
        <>
          <p className="muted small">Open your team on faceit.com, copy the link from the address bar and paste it here.</p>
          <div className="row">
            <input
              placeholder="https://www.faceit.com/en/teams/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && track()}
            />
            <button className="primary" onClick={track} disabled={busy || !url.trim()}>
              {busy ? "Loading…" : "Track team"}
            </button>
          </div>
        </>
      )}
      {msg && <div className={`banner ${msg.kind}`}>{msg.text}</div>}
    </section>
  );
}

function ManualRoster({ settings, onChange }: SectionProps) {
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const apiKey = effectiveApiKey(settings);

  async function addPlayer() {
    const nick = nickname.trim();
    if (!nick) return;
    if (!apiKey) return setMsg({ kind: "error", text: "Save your API key first." });
    setBusy(true);
    setMsg(null);
    try {
      const player = await new FaceitClient(apiKey).findPlayerByNickname(nick);
      if (settings.roster.some((p) => p.playerId === player.playerId)) {
        setMsg({ kind: "error", text: `${player.nickname} is already on the roster.` });
      } else {
        onChange({ ...settings, roster: [...settings.roster, player], demoMode: false });
        setNickname("");
      }
    } catch (e) {
      setMsg({ kind: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>No FACEIT team? Build a custom roster</h2>
      <div className="row">
        <input
          placeholder="Teammate's FACEIT nickname"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addPlayer()}
        />
        <button onClick={addPlayer} disabled={busy}>{busy ? "Looking up…" : "Add player"}</button>
      </div>
      {msg && <div className={`banner ${msg.kind}`}>{msg.text}</div>}
      {settings.roster.length > 0 && (
        <ul className="roster-list">
          {settings.roster.map((p) => (
            <li key={p.playerId}>
              <Avatar player={p} size={28} />
              <span>{p.nickname}</span>
              <LevelBadge level={p.skillLevel} />
              <button
                className="link danger"
                onClick={() => onChange({ ...settings, roster: settings.roster.filter((r) => r.playerId !== p.playerId) })}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TrackingSection({ settings, onChange }: SectionProps) {
  return (
    <section>
      <h2>Tracking</h2>
      <div className="grid2">
        <label>
          Team match = at least
          <select value={settings.minTogether} onChange={(e) => onChange({ ...settings, minTogether: Number(e.target.value) })}>
            {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} roster players</option>)}
          </select>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={settings.demoMode} onChange={(e) => onChange({ ...settings, demoMode: e.target.checked })} />
        Demo mode (show sample data)
      </label>
    </section>
  );
}

const isDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** "Start with Windows": the OS login entry is the source of truth, not our settings file. */
function StartupSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDesktop()) return;
    import("@tauri-apps/plugin-autostart")
      .then(({ isEnabled }) => isEnabled())
      .then(setEnabled)
      .catch((e) => setError(errText(e)));
  }, []);

  if (!isDesktop()) return null;

  async function toggle(on: boolean) {
    setError(null);
    try {
      const { enable, disable, isEnabled } = await import("@tauri-apps/plugin-autostart");
      await (on ? enable() : disable());
      setEnabled(await isEnabled());
    } catch (e) {
      setError(errText(e));
    }
  }

  return (
    <section>
      <h2>Startup</h2>
      <label className="check">
        <input type="checkbox" checked={!!enabled} disabled={enabled === null} onChange={(e) => toggle(e.target.checked)} />
        Start with Windows (opens minimized when you log in)
      </label>
      {error && <div className="banner error">{error}</div>}
    </section>
  );
}
