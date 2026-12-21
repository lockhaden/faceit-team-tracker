import { useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from "./state/settings";
import { useTeamData } from "./state/useTeamData";
import { Overview } from "./components/Overview";
import { PlayerView } from "./components/PlayerView";
import { TeamMatches } from "./components/TeamMatches";
import { SettingsView } from "./components/SettingsView";
import { Avatar } from "./components/common";

type View = { name: "overview" } | { name: "player"; playerId: string } | { name: "matches" } | { name: "settings" };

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
  const usingDemo = s.demoMode || !s.apiKey;
  const noRoster = !usingDemo && s.roster.length === 0;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">Team Tracker</div>
        <nav>
          <button className={view.name === "overview" ? "active" : ""} onClick={() => setView({ name: "overview" })}>
            Overview
          </button>
          <button className={view.name === "matches" ? "active" : ""} onClick={() => setView({ name: "matches" })}>
            Team matches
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
        </div>
      </aside>

      <main>
        {usingDemo && view.name !== "settings" && (
          <div className="banner info">
            Showing demo data. Add your FACEIT API key and roster in{" "}
            <button className="link" onClick={() => setView({ name: "settings" })}>Settings</button>.
          </div>
        )}
        {noRoster && view.name !== "settings" ? (
          <div className="page empty">
            <h1>No players yet</h1>
            <p className="muted">Add your teammates by FACEIT nickname to start tracking.</p>
            <button onClick={() => setView({ name: "settings" })}>Add players</button>
          </div>
        ) : view.name === "overview" ? (
          <Overview data={data} minTogether={s.minTogether} onSelectPlayer={(id) => setView({ name: "player", playerId: id })} />
        ) : view.name === "player" ? (
          <PlayerView data={data} playerId={view.playerId} onBack={() => setView({ name: "overview" })} />
        ) : view.name === "matches" ? (
          <TeamMatches data={data} minTogether={s.minTogether} />
        ) : (
          settings && <SettingsView settings={settings} onChange={update} />
        )}
      </main>
    </div>
  );
}
