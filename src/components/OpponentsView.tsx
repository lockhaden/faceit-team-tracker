import { useEffect, useMemo, useState } from "react";
import { parseTeamUrl } from "../api/faceit";
import type { TeamData } from "../state/useTeamData";
import type { GameRange, Settings } from "../state/settings";
import { effectiveApiKey } from "../state/settings";
import { useOpponent, type OpponentData } from "../state/useOpponent";
import { playerRangeStats, rangeLabel } from "../lib/range";
import { compareMaps, teamMapLines, type MapComparison, type TeamMapLine } from "../lib/opponents";
import { fmt, type StatLine } from "../lib/stats";
import { Avatar, EloDelta, LevelBadge, formatDate, kdClass } from "./common";
import { useUpcoming } from "../state/useUpcoming";
import type { UpcomingMatch } from "../lib/upcoming";
import { eloGain } from "../lib/elo";

type Side = { roster: TeamData["roster"]; matchesByPlayer: TeamData["matchesByPlayer"]; lifetimeByPlayer: TeamData["lifetimeByPlayer"] };

function sideStats(side: Side, range: GameRange) {
  return side.roster.map((p) => ({
    player: p,
    stats: playerRangeStats(side.matchesByPlayer[p.playerId] ?? [], side.lifetimeByPlayer[p.playerId], range),
  }));
}

function overallOf(rows: { stats: { overall: StatLine } }[]) {
  const lines = rows.map((r) => r.stats.overall).filter((l) => l.matches > 0);
  const w = (f: (l: StatLine) => number | null) => {
    let sum = 0, weight = 0;
    for (const l of lines) {
      const v = f(l);
      if (v !== null) { sum += v * l.matches; weight += l.matches; }
    }
    return weight ? sum / weight : null;
  };
  return { winRate: w((l) => l.winRate), kd: w((l) => l.kd), adr: w((l) => l.adr) };
}

export function OpponentsView({
  data,
  settings,
  onChange,
}: {
  data: TeamData;
  settings: Settings;
  onChange: (s: Settings) => void;
}) {
  const [url, setUrl] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const opponent = useOpponent();
  const apiKey = effectiveApiKey(settings);
  const demo = settings.demoMode || !apiKey;

  const upcoming = useUpcoming({
    apiKey: demo ? null : apiKey,
    teamId: settings.team?.teamId,
    roster: data.roster,
    minTogether: settings.minTogether,
    enabled: !data.loading,
  });
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);

  function compareUpcoming(m: UpcomingMatch) {
    setSelectedMatch(m.matchId);
    setInputError(null);
    if (demo) return opponent.load("demo-opponent", null);
    opponent.load(m.opponent.teamId ?? "", apiKey, { name: m.opponent.name, avatar: m.opponent.avatar, players: m.opponent.players });
  }

  function compare(teamUrl: string) {
    setSelectedMatch(null);
    const teamId = demo ? "demo-opponent" : parseTeamUrl(teamUrl);
    if (!teamId) {
      setInputError("That doesn't look like a FACEIT team link. It should look like faceit.com/en/teams/…");
      return;
    }
    setInputError(null);
    opponent.load(teamId, demo ? null : apiKey);
  }

  // Remember opponents we have looked at, for one-click re-checks.
  const loaded = opponent.data;
  const recent = settings.recentOpponents ?? [];
  useEffect(() => {
    if (!loaded || demo || recent.some((t) => t.teamId === loaded.team.teamId)) return;
    onChange({ ...settings, recentOpponents: [loaded.team, ...recent].slice(0, 8) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  return (
    <div className="page">
      <h1>Opponents</h1>

      <div className="section-head">
        <h2>Upcoming team matches</h2>
        <button className="link" onClick={upcoming.refresh} disabled={!!upcoming.progress}>Check again</button>
      </div>
      {upcoming.progress ? (
        <ProgressBar {...upcoming.progress} />
      ) : upcoming.error ? (
        <div className="banner error">{upcoming.error}</div>
      ) : upcoming.matches && upcoming.matches.length > 0 ? (
        <div className="upcoming-list">
          {upcoming.matches.map((m) => (
            <div key={m.matchId} className={`upcoming ${selectedMatch === m.matchId ? "active" : ""}`}>
              <Avatar player={{ playerId: m.opponent.teamId ?? m.matchId, nickname: m.opponent.name, avatar: m.opponent.avatar }} size={36} />
              <div className="upcoming-info">
                <div className="strong">vs {m.opponent.name}</div>
                <div className="muted small">
                  {m.status === "ONGOING" ? "Live now" : m.scheduledAt ? formatDate(m.scheduledAt) : "Time not set"} · {m.competition}
                </div>
              </div>
              <button className="primary" onClick={() => compareUpcoming(m)} disabled={!!opponent.progress}>
                Compare
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">
          No scheduled matches found. The app looks for upcoming matches in leagues and cups your team played in during the
          last 4 months. You can still paste any team's link below.
        </p>
      )}

      <h2>Compare any team</h2>
      <p className="muted small">
        Paste the opponent's FACEIT team link to compare both rosters map by map. Picks and bans are suggested purely from
        stats ({rangeLabel(settings.range)}).
      </p>
      <div className="row">
        <input
          placeholder={demo ? "Demo mode: any text works" : "https://www.faceit.com/en/teams/…"}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && compare(url)}
          disabled={!!opponent.progress}
        />
        <button className="primary" onClick={() => compare(url)} disabled={!!opponent.progress || (!demo && !url.trim())}>
          Compare
        </button>
      </div>
      {recent.length > 0 && !opponent.progress && (
        <div className="chips">
          <span className="muted small">Recent:</span>
          {recent.map((t) => (
            <button key={t.teamId} className="chip" onClick={() => opponent.load(t.teamId, apiKey)}>
              {t.name}
            </button>
          ))}
        </div>
      )}
      {inputError && <div className="banner error">{inputError}</div>}
      {opponent.error && <div className="banner error">{opponent.error}</div>}

      {opponent.progress && <ProgressBar {...opponent.progress} />}

      {loaded && !opponent.progress && (
        <Comparison us={data} usName={demo ? "Your team" : settings.team?.name ?? "Your team"} them={loaded} range={settings.range} />
      )}
    </div>
  );
}

function ProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  const pct = Math.round((done / Math.max(total, 1)) * 100);
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-head">
        <span>{label}</span>
        <span className="muted">{pct}%</span>
      </div>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
    </div>
  );
}

function Comparison({ us, usName, them, range }: { us: TeamData; usName: string; them: OpponentData; range: GameRange }) {
  const ourRows = useMemo(() => sideStats(us, range), [us, range]);
  const theirRows = useMemo(() => sideStats(them, range), [them, range]);
  const rows = useMemo(
    () =>
      compareMaps(
        teamMapLines(ourRows.map((r) => r.stats.maps)),
        teamMapLines(theirRows.map((r) => r.stats.maps)),
      ),
    [ourRows, theirRows],
  );
  const ourAll = overallOf(ourRows);
  const theirAll = overallOf(theirRows);
  const avgElo = (rs: typeof ourRows) => {
    const e = rs.map((r) => r.player.elo).filter((x): x is number => !!x);
    return e.length ? Math.round(e.reduce((a, b) => a + b, 0) / e.length) : null;
  };
  const picks = rows.filter((r) => r.suggestion === "pick");
  const bans = rows.filter((r) => r.suggestion === "ban");

  return (
    <>
      <div className="versus">
        <TeamSummary title={usName} elo={avgElo(ourRows)} {...ourAll} />
        <div className="vs">VS</div>
        <TeamSummary title={them.team.name} avatar={them.team.avatar} elo={avgElo(theirRows)} {...theirAll} />
      </div>

      <div className="suggest">
        <div className="suggest-box pick">
          <div className="suggest-title">Suggested picks</div>
          {picks.length ? picks.map((r) => <div key={r.key} className="suggest-map">{r.label} <span className="muted small">+{r.edge}</span></div>) : <div className="muted small">No clear advantage on any map.</div>}
        </div>
        <div className="suggest-box ban">
          <div className="suggest-title">Suggested bans</div>
          {bans.length ? bans.map((r) => <div key={r.key} className="suggest-map">{r.label} <span className="muted small">{r.edge}</span></div>) : <div className="muted small">No map stands out as a weakness.</div>}
        </div>
      </div>

      <h2>Map by map · {rangeLabel(range)}</h2>
      <table className="table compare">
        <thead>
          <tr>
            <th>Map</th>
            <th className="num">Us: games</th>
            <th className="num">Win %</th>
            <th className="num">K/D</th>
            <th className="num">Them: games</th>
            <th className="num">Win %</th>
            <th className="num">K/D</th>
            <th>Edge</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => <CompareRow key={r.key} row={r} />)}
        </tbody>
      </table>
      <p className="muted small">
        Games are player-games (one game for each player who played it). Edge combines the win rate gap, the K/D gap
        and the ADR gap, and shrinks when either side has few games on the map.
      </p>

      <h2>Their roster</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Player</th><th>Lvl</th><th className="num">ELO</th><th className="num">ELO ±</th><th className="num">Matches</th>
            <th className="num">Win %</th><th className="num">K/D</th><th className="num">ADR</th><th>Best map</th>
          </tr>
        </thead>
        <tbody>
          {theirRows.map(({ player, stats }) => {
            const best = [...stats.maps].filter((m) => m.matches >= 3).sort((a, b) => b.winRate - a.winRate)[0];
            return (
              <tr key={player.playerId}>
                <td>
                  <span className="player-cell">
                    <Avatar player={player} size={24} />
                    {player.nickname}
                    {them.errors[player.playerId] && <span className="error-dot" title={them.errors[player.playerId]}>!</span>}
                  </span>
                </td>
                <td><LevelBadge level={player.skillLevel} /></td>
                <td className="num">{player.elo ?? "–"}</td>
                <td className="num"><EloDelta gain={eloGain(them.matchesByPlayer[player.playerId] ?? [], player.elo, range)?.gain} /></td>
                <td className="num">{stats.overall.matches}</td>
                <td className="num">{fmt(stats.overall.winRate)}</td>
                <td className={`num ${stats.overall.kd !== null ? kdClass(stats.overall.kd) : ""}`}>{fmt(stats.overall.kd, 2)}</td>
                <td className="num">{fmt(stats.overall.adr)}</td>
                <td>{best ? `${best.label} (${fmt(best.winRate, 0)}%)` : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

function TeamSummary({ title, avatar, elo, winRate, kd, adr }: { title: string; avatar?: string; elo: number | null; winRate: number | null; kd: number | null; adr: number | null }) {
  return (
    <div className="team-summary">
      <div className="team-summary-head">
        <Avatar player={{ playerId: title, nickname: title, avatar }} size={32} />
        <span className="strong">{title}</span>
      </div>
      <div className="team-summary-stats">
        <span><span className="muted small">ELO</span> {elo ?? "–"}</span>
        <span><span className="muted small">Win %</span> {fmt(winRate)}</span>
        <span><span className="muted small">K/D</span> {fmt(kd, 2)}</span>
        <span><span className="muted small">ADR</span> {fmt(adr)}</span>
      </div>
    </div>
  );
}

function sideCells(line: TeamMapLine | null) {
  if (!line) return [<td key="g" className="num muted">0</td>, <td key="w" className="num muted">–</td>, <td key="k" className="num muted">–</td>];
  return [
    <td key="g" className="num">{line.matches}<span className="cell-sub">{line.players}p</span></td>,
    <td key="w" className="num">{fmt(line.winRate)}</td>,
    <td key="k" className={`num ${line.kd !== null ? kdClass(line.kd) : ""}`}>{fmt(line.kd, 2)}</td>,
  ];
}

function CompareRow({ row }: { row: MapComparison }) {
  const width = Math.min(50, Math.abs(row.edge) * 3);
  return (
    <tr className={row.suggestion ? `row-${row.suggestion}` : ""}>
      <td className="strong">{row.label}</td>
      {sideCells(row.us)}
      {sideCells(row.them)}
      <td>
        <span className="edge-bar" title={`Confidence ${Math.round(row.confidence * 100)}%`}>
          <span className={`edge-fill ${row.edge >= 0 ? "pos" : "neg"}`} style={row.edge >= 0 ? { left: "50%", width: `${width}%` } : { right: "50%", width: `${width}%` }} />
        </span>
        <span className={`edge-num ${row.edge >= 0 ? "good" : "bad"}`}>{row.edge > 0 ? "+" : ""}{row.edge}</span>
      </td>
      <td>{row.suggestion && <span className={`tag tag-${row.suggestion}`}>{row.suggestion === "pick" ? "Pick" : "Ban"}</span>}</td>
    </tr>
  );
}
