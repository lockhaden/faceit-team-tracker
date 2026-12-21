import type { RosterPlayer, TrackedTeam } from "../api/types";

export interface Settings {
  /** The user's own FACEIT Data API key, entered in the app. */
  apiKey: string;
  /** FACEIT team being tracked. When set, the roster follows the team's members. */
  team: TrackedTeam | null;
  matchLimit: number;
  /** Minimum roster players in one match for it to count as a team match. */
  minTogether: number;
  /** Manual roster, used when no FACEIT team is selected. */
  roster: RosterPlayer[];
  demoMode: boolean;
}

export const effectiveApiKey = (s: Settings) => s.apiKey.trim();

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  team: null,
  matchLimit: 30,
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
      return { ...DEFAULT_SETTINGS, ...saved };
    }
    const raw = localStorage.getItem(KEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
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
