import createClient, { type Client } from "openapi-fetch";
import type { paths } from "./schema";
import { ApiError, toApiError, type ErrorEnvelope } from "./errors.ts";

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

/** Native secure storage (expo-secure-store). Never localStorage. */
export interface TokenStore {
  get(): Promise<StoredTokens | null>;
  set(tokens: StoredTokens): Promise<void>;
  clear(): Promise<void>;
}

export type AuthMode =
  /** Browser: HttpOnly SameSite cookies set by the server + double-submit CSRF header. */
  | { kind: "cookie" }
  /** Native: bearer access token + rotating refresh token in secure storage. */
  | { kind: "bearer"; tokens: TokenStore };

export interface QaClientOptions {
  /** Origin of the API, e.g. "https://access.example.edu". Empty string = same origin. */
  baseUrl: string;
  auth: AuthMode;
  /** Called once when the session can't be refreshed (expired, revoked, deactivated). */
  onSessionExpired?: () => void;
  /** Per-request timeout. Default 10 s; scans fail into UNKNOWN on timeout. */
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

const AUTH_PATHS = ["/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/csrf"];
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export interface QaClient {
  api: Client<paths>;
  /** The raw authenticated fetch (for downloads: exports, photos, credential CSV). */
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  login(loginId: string, password: string): Promise<paths["/api/v1/auth/login"]["post"]["responses"]["200"]["content"]["application/json"]>;
  logout(): Promise<void>;
  /** Native only: whether tokens are stored (does not validate them). */
  hasStoredSession(): Promise<boolean>;
}

export function createQaClient(options: QaClientOptions): QaClient {
  // Looked up per request, so a polyfill or test double installed later is still used.
  const baseFetch: typeof globalThis.fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const timeoutMs = options.timeoutMs ?? 10_000;
  const auth = options.auth;
  let refreshing: Promise<boolean> | null = null;
  /** Bumped on login/logout. A request started under an older session never reports expiry. */
  let generation = 0;
  let csrfPending: Promise<string | null> | null = null;

  async function timed(req: Request): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await baseFetch(new Request(req, { signal: controller.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function csrfToken(): Promise<string | null> {
    const existing = readCookie("XSRF-TOKEN");
    if (existing) return existing;
    csrfPending ??= (async () => {
      try {
        const res = await timed(new Request(`${options.baseUrl}/api/v1/auth/csrf`, { credentials: "same-origin" }));
        if (!res.ok) return null;
        const body = (await res.json()) as { token?: string };
        return readCookie("XSRF-TOKEN") ?? body.token ?? null;
      } finally {
        csrfPending = null;
      }
    })();
    return csrfPending;
  }

  async function decorate(req: Request): Promise<Request> {
    const headers = new Headers(req.headers);
    if (auth.kind === "bearer") {
      headers.set("X-QA-Client", "native");
      const tokens = await auth.tokens.get();
      const path = new URL(req.url).pathname;
      if (tokens && !AUTH_PATHS.includes(path)) headers.set("Authorization", `Bearer ${tokens.accessToken}`);
      return new Request(req, { headers, credentials: "omit" });
    }
    if (!SAFE.has(req.method)) {
      const token = await csrfToken();
      if (token) headers.set("X-XSRF-TOKEN", token);
    }
    return new Request(req, { headers, credentials: "same-origin" });
  }

  async function doRefresh(): Promise<boolean> {
    if (auth.kind === "bearer") {
      const tokens = await auth.tokens.get();
      if (!tokens) return false;
      const res = await timed(new Request(`${options.baseUrl}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-QA-Client": "native" },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      }));
      if (!res.ok) {
        if (res.status === 401) await auth.tokens.clear();
        return false;
      }
      const body = (await res.json()) as { accessToken?: string; refreshToken?: string };
      if (!body.accessToken || !body.refreshToken) return false;
      await auth.tokens.set({ accessToken: body.accessToken, refreshToken: body.refreshToken });
      return true;
    }
    const csrf = await csrfToken();
    const res = await timed(new Request(`${options.baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "same-origin",
      headers: csrf ? { "X-XSRF-TOKEN": csrf } : {},
    }));
    return res.ok;
  }

  /** Single-flight refresh: concurrent 401s share one rotation (a second rotation would look like reuse). */
  function refreshOnce(): Promise<boolean> {
    refreshing ??= doRefresh().catch(() => false).finally(() => {
      setTimeout(() => { refreshing = null; }, 0);
    });
    return refreshing;
  }

  async function authFetch(input: Request): Promise<Response> {
    const startedIn = generation;
    const retry = input.clone();
    const path = new URL(input.url).pathname;
    let res = await timed(await decorate(input));
    if (res.status === 401 && !AUTH_PATHS.includes(path) && path !== "/api/v1/auth/logout") {
      if (await refreshOnce()) {
        res = await timed(await decorate(retry));
      }
      if (res.status === 401 && startedIn === generation) options.onSessionExpired?.();
    }
    if (res.status === 403 && auth.kind === "cookie") {
      // A rotated CSRF cookie: the server answers CSRF_INVALID; retry once with the fresh cookie.
      const body = await res.clone().json().catch(() => null) as { code?: string } | null;
      if (body?.code === "CSRF_INVALID") {
        res = await timed(await decorate(retry));
      }
    }
    return res;
  }

  const api = createClient<paths>({
    baseUrl: options.baseUrl,
    fetch: (req: Request) => authFetch(req),
  });

  return {
    api,
    fetch: async (input, init) => {
      try {
        return await authFetch(new Request(`${options.baseUrl}${input}`, init));
      } catch (e) {
        throw await toApiError(undefined, e);
      }
    },
    async login(loginId, password) {
      const { data, response } = await call(() => api.POST("/api/v1/auth/login", { body: { loginId, password } }));
      generation++;
      if (auth.kind === "bearer") {
        if (!data.accessToken || !data.refreshToken) throw new ApiError(response.status, { code: "PROTOCOL", message: "Unexpected login response" });
        await auth.tokens.set({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      }
      return data;
    },
    async logout() {
      try {
        if (auth.kind === "bearer") {
          const tokens = await auth.tokens.get();
          await api.POST("/api/v1/auth/logout", { body: tokens ? { refreshToken: tokens.refreshToken } : undefined } as never);
        } else {
          await api.POST("/api/v1/auth/logout", {} as never);
        }
      } catch {
        // Logging out locally must succeed even when offline.
      } finally {
        generation++;
        if (auth.kind === "bearer") await auth.tokens.clear();
      }
    },
    async hasStoredSession() {
      return auth.kind === "bearer" ? (await auth.tokens.get()) !== null : false;
    },
  };
}

/**
 * Runs an openapi-fetch call and returns data, or throws ApiError (status 0 on network failure).
 * Usage: const me = (await call(() => api.GET("/api/v1/me"))).data;
 */
export async function call<T, E>(
  fn: () => Promise<{ data?: T; error?: E; response: Response }>,
): Promise<{ data: T; response: Response }> {
  let result: { data?: T; error?: E; response: Response };
  try {
    result = await fn();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw await toApiError(undefined, e);
  }
  if (!result.response.ok) {
    // openapi-fetch has already read the body into `error`.
    if (result.error && typeof result.error === "object") {
      throw new ApiError(result.response.status, result.error as Partial<ErrorEnvelope>);
    }
    throw await toApiError(result.response);
  }
  return { data: result.data as T, response: result.response };
}
