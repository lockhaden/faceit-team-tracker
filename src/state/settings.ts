import type { RosterPlayer, TrackedTeam } from "../api/types";

/** How many recent games the stats cover. "all" uses FACEIT's lifetime stats. */
export type GameRange = 30 | 50 | 100 | "all";
export const GAME_RANGES: GameRange[] = [30, 50, 100, "all"];
/** Most matches we fetch per player (FACEIT's page size). */
export const MAX_RECENT = 100;

export interface Settings {
  /** The user's own FACEIT Data API key, entered in the app. */
  apiKey: string;
  /** FACEIT team being tracked. When set, the roster follows the team's members. */
  team: TrackedTeam | null;
  range: GameRange;
  /** Minimum roster players in one match for it to count as a team match. */
  minTogether: number;
  /** Opponent teams looked at recently, newest first. */
  recentOpponents: TrackedTeam[];
  /** Manual roster, used when no FACEIT team is selected. */
  roster: RosterPlayer[];
  demoMode: boolean;
}

export const effectiveApiKey = (s: Settings) => s.apiKey.trim();

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  team: null,
  range: 30,
  recentOpponents: [],
  minTogether: 3,
  roster: [],
  demoMode: true,
};

const STORE_FILE = "settings.json";
const KEY = "settings";
const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/**
 * Settings live on the user's machine only: in the Tauri app via the store
 * plugin (a JSON file in the app's data folder), in the browser via localStorage.
 * The API key never leaves the device except in requests to FACEIT.
 */
export async function loadSettings(): Promise<Settings> {
  try {
    if (isTauri()) {
      const { load } = await import("@tauri-apps/plugin-store");
      const store = await load(STORE_FILE);
      const saved = await store.get<Partial<Settings>>(KEY);
      return migrate({ ...DEFAULT_SETTINGS, ...saved });
    }
    const raw = localStorage.getItem(KEY);
    return migrate({ ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Generic small JSON values kept next to the settings (same file in the desktop app). */
export async function loadValue<T>(key: string, fallback: T): Promise<T> {
  try {
    if (isTauri()) {
      const { load } = await import("@tauri-apps/plugin-store");
      return ((await (await load(STORE_FILE)).get<T>(key)) ?? fallback) as T;
    }
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function saveValue<T>(key: string, value: T): Promise<void> {
  if (isTauri()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load(STORE_FILE);
    await store.set(key, value);
    await store.save();
    return;
  }
  localStorage.setItem(key, JSON.stringify(value));
}

export async function saveSettings(settings: Settings): Promise<void> {
  if (isTauri()) {
    const { load } = await import("@tauri-apps/plugin-store");
    const store = await load(STORE_FILE);
    await store.set(KEY, settings);
    await store.save();
    return;
  }
  localStorage.setItem(KEY, JSON.stringify(settings));
}

function migrate(s: Settings & { matchLimit?: number }): Settings {
  const { matchLimit: _old, ...rest } = s;
  if (!GAME_RANGES.includes(rest.range)) rest.range = DEFAULT_SETTINGS.range;
  return rest;
}
