import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, effectiveApiKey, loadSettings, saveSettings, type Settings } from "./state/settings";
import { useTeamData } from "./state/useTeamData";
import { Overview } from "./components/Overview";
import { PlayerView } from "./components/PlayerView";
import { TeamMatches } from "./components/TeamMatches";
import { SettingsView } from "./components/SettingsView";
import { Avatar } from "./components/common";
import { UpdateBanner } from "./components/UpdateBanner";
import { RangeSelect } from "./components/RangeSelect";
import { OpponentsView } from "./components/OpponentsView";

type View =
  | { name: "overview" }
  | { name: "player"; playerId: string }
  | { name: "matches" }
  | { name: "opponents" }
  | { name: "settings" };

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [view, setView] = useState<View>({ name: "overview" });
  const data = useTeamData(settings);

  useEffect(() => {
    loadSettings().then(setSettings);
  }, []);

  function update(next: Settings) {
    setSettings(next);
    saveSettings(next).catch((e) => console.error("Could not save settings", e));
  }

  const s = settings ?? DEFAULT_SETTINGS;
  const usingDemo = s.demoMode || !effectiveApiKey(s);
  const noRoster = !usingDemo && !s.team && s.roster.length === 0;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          {s.team && !usingDemo ? (
            <>
              <Avatar player={{ playerId: s.team.teamId, nickname: s.team.name, avatar: s.team.avatar }} size={24} />
              {s.team.name}
            </>
          ) : (
            "Team Tracker"
          )}
        </div>
        <nav>
          <button className={view.name === "overview" ? "active" : ""} onClick={() => setView({ name: "overview" })}>
            Overview
          </button>
          <button className={view.name === "matches" ? "active" : ""} onClick={() => setView({ name: "matches" })}>
            Team matches
          </button>
          <button className={view.name === "opponents" ? "active" : ""} onClick={() => setView({ name: "opponents" })}>
            Opponents
          </button>
          <button className={view.name === "settings" ? "active" : ""} onClick={() => setView({ name: "settings" })}>
            Settings
          </button>
        </nav>
        <div className="sidebar-players">
          {data.roster.map((p) => (
            <button
              key={p.playerId}
              className={view.name === "player" && view.playerId === p.playerId ? "active" : ""}
              onClick={() => setView({ name: "player", playerId: p.playerId })}
            >
              <Avatar player={p} size={20} /> {p.nickname}
            </button>
          ))}
        </div>
        <div className="sidebar-foot">
          <button onClick={data.refresh} disabled={data.loading}>
            {data.loading ? "Refreshing…" : "Refresh"}
          </button>
          {data.lastUpdated && (
            <span className="muted small">Updated {new Date(data.lastUpdated).toLocaleTimeString()}</span>
          )}
          <span className="muted small">v{__APP_VERSION__}</span>
        </div>
      </aside>

      <main>
        <UpdateBanner />
        {usingDemo && view.name !== "settings" && (
          <div className="banner info">
            Showing demo data.{" "}
            <button className="link" onClick={() => setView({ name: "settings" })}>Add your API key and team URL</button>{" "}
            to see real stats.
          </div>
        )}
        {data.errors.team && view.name !== "settings" && (
          <div className="banner error">Could not load team members: {data.errors.team}</div>
        )}
        {view.name !== "settings" && !noRoster && (
          <div className="toolbar">
            <RangeSelect value={s.range} onChange={(range) => update({ ...s, range })} />
          </div>
        )}
        {noRoster && view.name !== "settings" ? (
          <div className="page empty">
            <h1>Pick a team to track</h1>
            <p className="muted">Paste your FACEIT team page URL in Settings, or build a custom roster.</p>
            <button className="primary" onClick={() => setView({ name: "settings" })}>Choose team</button>
          </div>
        ) : view.name === "overview" ? (
          <Overview data={data} range={s.range} minTogether={s.minTogether} onSelectPlayer={(id) => setView({ name: "player", playerId: id })} />
        ) : view.name === "player" ? (
          <PlayerView data={data} range={s.range} playerId={view.playerId} onBack={() => setView({ name: "overview" })} />
        ) : view.name === "matches" ? (
          <TeamMatches data={data} range={s.range} minTogether={s.minTogether} />
        ) : view.name === "opponents" ? (
          settings && <OpponentsView data={data} settings={settings} onChange={update} />
        ) : (
          settings && <SettingsView settings={settings} onChange={update} />
        )}
      </main>
    </div>
  );
}
