"use client";

import { ApiError, call, createQaClient } from "@quantum-access/api-client";

/** Same-origin API with HttpOnly cookies + CSRF. No credentials ever touch localStorage. */
export const qa = createQaClient({
  baseUrl: "",
  auth: { kind: "cookie" },
  onSessionExpired: () => {
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.assign(`/login?next=${next}&expired=1`);
    }
  },
});

export const api = qa.api;
export { call, ApiError };

/** Unwraps an openapi-fetch call into data or throws ApiError. */
export async function get<T>(fn: () => Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  return (await call(fn)).data;
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  return "Something went wrong. Try again.";
}

export function fieldErrors(e: unknown): Record<string, string> {
  return e instanceof ApiError && e.fields ? e.fields : {};
}

/** Throws an ApiError for a failed raw fetch (downloads). */
export async function ensureOk(res: Response): Promise<Response> {
  if (res.ok) return res;
  let body: { code?: string; message?: string } = {};
  try { body = await res.json(); } catch { /* not JSON */ }
  throw new ApiError(res.status, body);
}
