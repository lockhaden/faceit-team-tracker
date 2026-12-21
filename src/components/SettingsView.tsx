import { useEffect, useState } from "react";
import { FaceitClient } from "../api/faceit";
import { isDesktop, loginWithFaceit } from "../api/auth";
import type { TrackedTeam } from "../api/types";
import { BUILT_IN_CLIENT_ID, effectiveApiKey, effectiveClientId, type Settings } from "../state/settings";
import { BUILT_IN_API_KEY } from "../api/faceit";
import { Avatar, LevelBadge } from "./common";

type Msg = { kind: "error" | "ok"; text: string } | null;
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function SettingsView({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const apiKey = effectiveApiKey(settings);
  const client = apiKey ? new FaceitClient(apiKey) : null;

  return (
    <div className="page settings">
      <h1>Settings</h1>
      <AccountSection settings={settings} onChange={onChange} client={client} />
      {settings.account && <TeamSection settings={settings} onChange={onChange} client={client} />}
      {!settings.team && <ManualRoster settings={settings} onChange={onChange} client={client} />}
      <TrackingSection settings={settings} onChange={onChange} />
      <AdvancedSection settings={settings} onChange={onChange} />
    </div>
  );
}

type SectionProps = { settings: Settings; onChange: (s: Settings) => void; client: FaceitClient | null };

function AccountSection({ settings, onChange, client }: SectionProps) {
  const [busy, setBusy] = useState(false);
  const [nickname, setNickname] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const clientId = effectiveClientId(settings);
  const canLogin = isDesktop() && !!clientId;

  async function login() {
    setBusy(true);
    setMsg(null);
    try {
      const id = await loginWithFaceit(clientId);
      // Fill in nickname/avatar from the Data API when the login token did not include them.
      const player = client ? await client.getPlayer(id.playerId).catch(() => null) : null;
      onChange({
        ...settings,
        account: { playerId: id.playerId, nickname: player?.nickname ?? id.nickname, avatar: player?.avatar ?? id.avatar },
        demoMode: false,
      });
    } catch (e) {
      setMsg({ kind: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function useNickname() {
    if (!client) return setMsg({ kind: "error", text: "Add a FACEIT API key under Advanced first." });
    setBusy(true);
    setMsg(null);
    try {
      const p = await client.findPlayerByNickname(nickname.trim());
      onChange({ ...settings, account: { playerId: p.playerId, nickname: p.nickname, avatar: p.avatar }, demoMode: false });
      setNickname("");
    } catch (e) {
      setMsg({ kind: "error", text: errText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2>Your FACEIT account</h2>
      {settings.account ? (
        <div className="account-card">
          <Avatar player={{ playerId: settings.account.playerId, nickname: settings.account.nickname ?? "?", avatar: settings.account.avatar }} size={40} />
          <div>
            <div className="strong">{settings.account.nickname ?? settings.account.playerId}</div>
            <div className="muted small">Signed in</div>
          </div>
          <button className="right" onClick={() => onChange({ ...settings, account: null, team: null })}>
            Log out
          </button>
        </div>
      ) : (
        <>
          <button className="primary big" onClick={login} disabled={busy || !canLogin}>
            {busy ? "Waiting for FACEIT…" : "Log in with FACEIT"}
          </button>
          {!canLogin && (
            <p className="muted small">
              {isDesktop()
                ? "This build has no FACEIT login client ID yet. You can find yourself by nickname instead."
                : "Login works in the desktop app. In the browser preview, find yourself by nickname."}
            </p>
          )}
          <p className="muted small">Or find your account by nickname:</p>
          <div className="row">
            <input
              placeholder="Your FACEIT nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && nickname.trim() && useNickname()}
            />
            <button onClick={useNickname} disabled={busy || !nickname.trim()}>Find me</button>
          </div>
        </>
      )}
      {msg && <div className={`banner ${msg.kind}`}>{msg.text}</div>}
    </section>
  );
}

function TeamSection({ settings, onChange, client }: SectionProps) {
  const [teams, setTeams] = useState<TrackedTeam[] | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const playerId = settings.account?.playerId;

  useEffect(() => {
    if (!client || !playerId) return;
    let cancelled = false;
    setTeams(null);
    client
      .getPlayerTeams(playerId)
      .then((t) => !cancelled && setTeams(t))
      .catch((e) => !cancelled && (setTeams([]), setMsg({ kind: "error", text: errText(e) })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId, settings.apiKey]);

  return (
    <section>
      <h2>Team to track</h2>
      {!client ? (
        <p className="muted">Add a FACEIT API key under Advanced to load your teams.</p>
      ) : teams === null ? (
        <p className="muted">Loading your CS2 teams…</p>
      ) : (
        <div className="team-grid">
          {teams.map((t) => (
            <button
              key={t.teamId}
              className={`team-option ${settings.team?.teamId === t.teamId ? "active" : ""}`}
              onClick={() => onChange({ ...settings, team: t, demoMode: false })}
            >
              <Avatar player={{ playerId: t.teamId, nickname: t.name, avatar: t.avatar }} size={36} />
              <span>{t.name}</span>
            </button>
          ))}
          <button
            className={`team-option ${!settings.team ? "active" : ""}`}
            onClick={() => onChange({ ...settings, team: null })}
          >
            <span className="avatar avatar-fallback" style={{ width: 36, height: 36 }}>+</span>
            <span>Custom roster</span>
          </button>
        </div>
      )}
      {teams?.length === 0 && !msg && (
        <p className="muted small">You are not in any CS2 teams on FACEIT. Use a custom roster instead.</p>
      )}
      {settings.team && <p className="muted small">The roster follows this team's members on FACEIT.</p>}
      {msg && <div className={`banner ${msg.kind}`}>{msg.text}</div>}
    </section>
  );
}

function ManualRoster({ settings, onChange, client }: SectionProps) {
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function addPlayer() {
    const nick = nickname.trim();
    if (!nick) return;
    if (!client) return setMsg({ kind: "error", text: "Add a FACEIT API key under Advanced first." });
    setBusy(true);
    setMsg(null);
    try {
      const player = await client.findPlayerByNickname(nick);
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
      <h2>Custom roster</h2>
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

function TrackingSection({ settings, onChange }: Omit<SectionProps, "client">) {
  return (
    <section>
      <h2>Tracking</h2>
      <div className="grid2">
        <label>
          Matches per player
          <select value={settings.matchLimit} onChange={(e) => onChange({ ...settings, matchLimit: Number(e.target.value) })}>
            {[20, 30, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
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

function AdvancedSection({ settings, onChange }: Omit<SectionProps, "client">) {
  const [keyDraft, setKeyDraft] = useState(settings.apiKey);
  const [clientDraft, setClientDraft] = useState(settings.oauthClientId);
  return (
    <details className="advanced" open={!BUILT_IN_API_KEY && !settings.apiKey}>
      <summary>Advanced</summary>
      <label>
        FACEIT Data API key {BUILT_IN_API_KEY ? "(optional, overrides the built-in key)" : "(required)"}
        <span className="muted small">Create one in the FACEIT Developer Portal under App Studio → API keys. Stored only on this computer.</span>
        <div className="row">
          <input type="password" placeholder="API key" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} />
          <button onClick={() => onChange({ ...settings, apiKey: keyDraft.trim(), demoMode: !(keyDraft.trim() || BUILT_IN_API_KEY) })}>
            Save
          </button>
        </div>
      </label>
      <label>
        FACEIT login client ID {BUILT_IN_CLIENT_ID ? "(optional override)" : ""}
        <span className="muted small">Only needed for self-built copies. Redirect URL to register: http://127.0.0.1:47823/callback</span>
        <div className="row">
          <input placeholder="Client ID" value={clientDraft} onChange={(e) => setClientDraft(e.target.value)} />
          <button onClick={() => onChange({ ...settings, oauthClientId: clientDraft.trim() })}>Save</button>
        </div>
      </label>
    </details>
  );
}
