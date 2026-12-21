# FACEIT Team Tracker

A free, open-source desktop app for tracking how your CS2 team performs on FACEIT.
Paste your FACEIT team link and your API key, and see every player's ELO, K/D, ADR, headshot %, form,
map win rates and the matches you played together, all in one place.

![Overview](docs/screenshot-overview.png)

> Not affiliated with or endorsed by FACEIT. Uses the public
> [FACEIT Data API](https://docs.faceit.com/docs/data-api/).

## Features

- **Track any FACEIT team** by pasting its link; the roster follows the team's members.
- **Custom roster** if you play as a stack without a FACEIT team: add players by nickname.
- **Roster overview**: ELO, level, win rate, K/D, K/R, ADR, HS % and last-5 form for every player.
- **Player pages**: per-map stats (matches, win %, K/D, K/R, ADR, HS %), trend charts and match history.
- **Game range**: switch every view between the last 30, 50 or 100 games or all games (lifetime).
- **ELO gained**: how much ELO each player won or lost over the selected games.
- **Opponents**: finds your upcoming league and cup matches automatically, or paste any rival team's link to compare both rosters map by map, with suggested picks and bans.
- **Team matches**: finds the games where 2–5 of you were on the same side, with each lineup's stats.
- **Map pool**: team win rate per map, so you know what to pick and ban.
- **Demo mode**: try the app with sample data before you have an API key.
- **Start with Windows** (optional, opens minimized).
- **Private by design**: your API key and roster are stored only on your computer.

## Using the app

1. Get a free FACEIT API key: sign in at the [FACEIT Developer Portal](https://developers.faceit.com/),
   open **App Studio**, create an app and add an **API key**.
2. In the app, open **Settings** and paste the key. It is saved only on your computer.
3. Open your team on faceit.com, copy the link (like `https://www.faceit.com/en/teams/...`)
   and paste it under **Your team**. No team? Add players by nickname instead.
4. Browse the overview, player pages and team matches. Hit **Refresh** for new games.

| Player page | Opponents |
| --- | --- |
| ![Player](docs/screenshot-player.png) | ![Settings](docs/screenshot-settings.png) |

## Download

Installers for Windows, macOS and Linux are attached to each
[GitHub release](../../releases).

## Development

Requirements: Node.js 20+, Rust (stable) and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```bash
npm install
npm run tauri dev     # desktop app with hot reload
npm run dev           # UI only, in the browser (demo mode)
npm test              # unit tests
npm run tauri build   # build an installer for your OS
```

### Project layout

```
src/
  api/        FACEIT API client, response types, demo data
  lib/        stat calculations (pure functions, unit tested)
  state/      settings persistence and data loading
  components/ React views
src-tauri/    Tauri (Rust) desktop shell
```

## Updates

The app checks GitHub Releases on launch and every 30 minutes while open, and offers to install a newer version in one click.
Settings are kept across updates.

## Releasing

Releases are automatic. Bump the version in `package.json`, `src-tauri/tauri.conf.json` and
`src-tauri/Cargo.toml` and push to `main`. The `release` workflow sees the new version, builds
signed installers for every platform plus `latest.json` (the update manifest), and publishes
release `v<version>`. Pushes that don't change the version don't create a release.

The workflow needs the repository secret `TAURI_SIGNING_PRIVATE_KEY` (the updater signing
key). If the key is lost, existing installs can no longer auto-update.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
