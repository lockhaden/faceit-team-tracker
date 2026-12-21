# Contributing

Thanks for helping out!

1. Fork the repo and create a branch from `main`.
2. `npm install`, then `npm run tauri dev` (or `npm run dev` for the UI alone in demo mode).
3. Keep stat logic in `src/lib` as pure functions and add tests for it.
4. Run `npm run typecheck && npm test` before opening a pull request.

Please never commit API keys. The app stores keys locally and they should stay that way.
