# FACEIT Team Tracker

A free, open-source desktop app for tracking how your team performs on FACEIT.
Add your teammates by nickname and see their ELO, K/D, ADR, headshot %, form,
map win rates and the matches you played together, all in one place.

![Overview](docs/screenshot-overview.png)

> Not affiliated with or endorsed by FACEIT. Uses the public
> [FACEIT Data API](https://docs.faceit.com/docs/data-api/).

## Features

- **Roster overview**: ELO, level, win rate, K/D, K/R, ADR, HS % and last-5 form for every player.
- **Player pages**: rolling-average trend charts, per-map win rates and recent match history.
- **Team matches**: finds the games where 2–5 of you were on the same side, with each lineup's stats.
- **Map pool**: team win rate per map, so you know what to pick and ban.
- **Demo mode**: try the app with sample data before you have an API key.
- **Private by design**: your API key and roster are stored only on your computer.

## Getting a FACEIT API key

1. Sign in at the [FACEIT Developer Portal](https://developers.faceit.com/).
2. Open **App Studio**, create an app, and add an **API key** (server-side is recommended).
3. Paste it into **Settings → FACEIT API key** in the app.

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

## Releasing

Push a tag like `v0.1.0`. The `release` workflow builds installers for all
platforms and creates a draft GitHub release.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
