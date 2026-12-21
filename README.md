# FACEIT Team Tracker

A free, open-source desktop app for tracking how your CS2 team performs on FACEIT.
Log in with your FACEIT account, pick your team, and see every player's ELO, K/D, ADR, headshot %, form,
map win rates and the matches you played together, all in one place.

![Overview](docs/screenshot-overview.png)

> Not affiliated with or endorsed by FACEIT. Uses the public
> [FACEIT Data API](https://docs.faceit.com/docs/data-api/).

## Features

- **Log in with FACEIT** and pick one of your CS2 teams; the roster follows the team's members.
- **Custom roster** if you play as a stack without a FACEIT team: add players by nickname.
- **Roster overview**: ELO, level, win rate, K/D, K/R, ADR, HS % and last-5 form for every player.
- **Player pages**: rolling-average trend charts, per-map win rates and recent match history.
- **Team matches**: finds the games where 2–5 of you were on the same side, with each lineup's stats.
- **Map pool**: team win rate per map, so you know what to pick and ban.
- **Demo mode**: try the app with sample data before you have an API key.
- **Private by design**: your API key and roster are stored only on your computer.

## Using the app

1. Open **Settings** and click **Log in with FACEIT** (or find yourself by nickname).
2. Pick the team you want to track, or build a custom roster.
3. Browse the overview, player pages and team matches. Hit **Refresh** for new games.

Release builds include a FACEIT API key and login client ID, so there is nothing to set up.
If you build the app yourself, see below.

| Player page | Settings |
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

### FACEIT credentials for your own build

1. Sign in at the [FACEIT Developer Portal](https://developers.faceit.com/) and open **App Studio**.
2. Create an app and add a **client-side API key**. This key is shipped inside the app.
3. To enable "Log in with FACEIT", set up **FACEIT Connect (OAuth2)** for the app and register
   the redirect URL `http://127.0.0.1:47823/callback`.
4. Put them in a `.env` file (never commit it):

```bash
VITE_FACEIT_API_KEY=your-client-side-key
VITE_FACEIT_CLIENT_ID=your-oauth-client-id
```

Without these, the app starts in demo mode, and users can paste their own key and client ID
under **Settings → Advanced**. Login uses the implicit flow, so no client secret is ever
stored in the app.

### Project layout

```
src/
  api/        FACEIT API client, response types, demo data
  lib/        stat calculations (pure functions, unit tested)
  state/      settings persistence and data loading
  components/ React views
src-tauri/    Tauri (Rust) desktop shell
```

## Releasing

Add `VITE_FACEIT_API_KEY` and `VITE_FACEIT_CLIENT_ID` as repository secrets, then push a
tag like `v0.1.0`. The `release` workflow builds installers for all platforms and creates
a draft GitHub release.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
