/**
 * "Log in with FACEIT" (FACEIT Connect / OAuth2).
 *
 * The app uses the implicit flow because it is a public, open-source client
 * and cannot keep a client secret. Login is only used to find out who you are
 * (your FACEIT player id); all stats still come from the Data API.
 */

export const FACEIT_AUTH_URL = "https://accounts.faceit.com/accounts";
export const FACEIT_USERINFO_URL = "https://api.faceit.com/auth/v1/resources/userinfo";
export const OAUTH_PORT = 47823;
export const OAUTH_REDIRECT_URI = `http://127.0.0.1:${OAUTH_PORT}/callback`;

export interface AuthIdentity {
  playerId: string;
  nickname?: string;
  avatar?: string;
}

export function buildAuthUrl(clientId: string, state: string, redirectUri = OAUTH_REDIRECT_URI): string {
  const url = new URL(FACEIT_AUTH_URL);
  url.searchParams.set("response_type", "token");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("redirect_popup", "false");
  url.searchParams.set("scope", "openid profile");
  url.searchParams.set("state", state);
  return url.toString();
}

export interface CallbackResult {
  accessToken?: string;
  idToken?: string;
  state?: string;
  error?: string;
}

export function parseCallback(query: string): CallbackResult {
  const p = new URLSearchParams(query.replace(/^[?#]/, ""));
  const error = p.get("error_description") || p.get("error") || undefined;
  return {
    accessToken: p.get("access_token") ?? undefined,
    idToken: p.get("id_token") ?? undefined,
    state: p.get("state") ?? undefined,
    error,
  };
}

/** Read the claims of a JWT. The signature is not checked: we only use it to learn the player id. */
export function decodeJwt(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function identityFromClaims(claims: Record<string, unknown> | null): AuthIdentity | null {
  if (!claims) return null;
  const id = claims.guid ?? claims.sub;
  if (typeof id !== "string" || !id) return null;
  return {
    playerId: id,
    nickname: typeof claims.nickname === "string" ? claims.nickname : undefined,
    avatar: typeof claims.picture === "string" ? claims.picture : undefined,
  };
}

export function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export const isDesktop = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

/** Runs the whole login: open the browser, wait for the redirect, work out who logged in. */
export async function loginWithFaceit(clientId: string): Promise<AuthIdentity> {
  if (!isDesktop()) throw new Error("Log in with FACEIT works in the desktop app only.");
  if (!clientId) throw new Error("This build has no FACEIT client ID. Set one under Advanced, or find yourself by nickname.");

  const { invoke } = await import("@tauri-apps/api/core");
  const state = randomState();
  const query = await invoke<string>("faceit_login", { authUrl: buildAuthUrl(clientId, state), port: OAUTH_PORT });
  const result = parseCallback(query);
  if (result.error) throw new Error(`FACEIT login failed: ${result.error}`);
  if (result.state !== state) throw new Error("Login response did not match this request. Please try again.");

  const fromIdToken = result.idToken ? identityFromClaims(decodeJwt(result.idToken)) : null;
  if (fromIdToken) return fromIdToken;

  if (result.accessToken) {
    const { fetch } = await import("@tauri-apps/plugin-http");
    const res = await fetch(FACEIT_USERINFO_URL, { headers: { Authorization: `Bearer ${result.accessToken}` } });
    if (res.ok) {
      const identity = identityFromClaims(await res.json());
      if (identity) return identity;
    }
  }
  throw new Error("FACEIT did not tell us who logged in. Please try again.");
}
