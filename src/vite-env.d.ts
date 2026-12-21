/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** FACEIT client-side Data API key baked into release builds. */
  readonly VITE_FACEIT_API_KEY?: string;
  /** FACEIT Connect (OAuth) client ID baked into release builds. */
  readonly VITE_FACEIT_CLIENT_ID?: string;
}

