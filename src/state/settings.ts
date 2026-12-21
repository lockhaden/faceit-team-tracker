import type { RosterPlayer, TrackedTeam } from "../api/types";
import type { AuthIdentity } from "../api/auth";
import { BUILT_IN_API_KEY } from "../api/faceit";

export const BUILT_IN_CLIENT_ID: string = import.meta.env.VITE_FACEIT_CLIENT_ID ?? "";

export interface Settings {
  /** User's own Data API key. Empty means use the key built into the app, if any. */
  apiKey: string;
  /** Override for the FACEIT Connect client ID (for forks and self-builds). */
  oauthClientId: string;
  /** Who is logged in (or picked by nickname). */
  account: AuthIdentity | null;
  /** FACEIT team being tracked. When set, the roster follows the team's members. */
  team: TrackedTeam | null;
  matchLimit: number;
  /** Minimum roster players in one match for it to count as a team match. */
  minTogether: number;
  /** Manual roster, used when no FACEIT team is selected. */
  roster: RosterPlayer[];
  demoMode: boolean;
}

export const effectiveApiKey = (s: Settings) => s.apiKey.trim() || BUILT_IN_API_KEY;
export const effectiveClientId = (s: Settings) => s.oauthClientId.trim() || BUILT_IN_CLIENT_ID;

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  oauthClientId: "",
  account: null,
  team: null,
  matchLimit: 30,
  minTogether: 3,
  roster: [],
  demoMode: !BUILT_IN_API_KEY,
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
