import { test } from "node:test";
import assert from "node:assert/strict";
import { createQaClient, call, ApiError, type StoredTokens } from "../src/index.ts";

function memoryStore(initial: StoredTokens | null) {
  let value = initial;
  return {
    get: async () => value,
    set: async (t: StoredTokens) => { value = t; },
    clear: async () => { value = null; },
    peek: () => value,
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("native requests carry bearer + native header; login stores tokens", async () => {
  const store = memoryStore(null);
  const seen: Request[] = [];
  const client = createQaClient({
    baseUrl: "http://api.test",
    auth: { kind: "bearer", tokens: store },
    fetch: async (input) => {
      const req = input as Request;
      seen.push(req);
      if (req.url.endsWith("/auth/login")) return json(200, { accessToken: "a1", refreshToken: "r1", account: { role: "STUDENT" } });
      return json(200, { role: "STUDENT" });
    },
  });
  await client.login("QU27-0001", "secret123");
  assert.deepEqual(store.peek(), { accessToken: "a1", refreshToken: "r1" });
  assert.equal(seen[0]!.headers.get("Authorization"), null, "login never sends a stale token");
  await call(() => client.api.GET("/api/v1/me"));
  assert.equal(seen[1]!.headers.get("Authorization"), "Bearer a1");
  assert.equal(seen[1]!.headers.get("X-QA-Client"), "native");
});

test("concurrent 401s share one refresh rotation, then retry with the new token", async () => {
  const store = memoryStore({ accessToken: "old", refreshToken: "r1" });
  let refreshCalls = 0;
  const client = createQaClient({
    baseUrl: "http://api.test",
    auth: { kind: "bearer", tokens: store },
    fetch: async (input) => {
      const req = input as Request;
      if (req.url.endsWith("/auth/refresh")) {
        refreshCalls++;
        await new Promise((r) => setTimeout(r, 20));
        return json(200, { accessToken: "new", refreshToken: "r2" });
      }
      return req.headers.get("Authorization") === "Bearer new" ? json(200, { ok: true }) : json(401, { code: "UNAUTHENTICATED" });
    },
  });
  const results = await Promise.all([1, 2, 3, 4, 5].map(() => client.api.GET("/api/v1/me")));
  assert.equal(refreshCalls, 1);
  assert.ok(results.every((r) => r.response.status === 200));
  assert.deepEqual(store.peek(), { accessToken: "new", refreshToken: "r2" });
});

test("failed refresh clears tokens and reports session expiry", async () => {
  const store = memoryStore({ accessToken: "old", refreshToken: "stolen" });
  let expired = 0;
  const client = createQaClient({
    baseUrl: "http://api.test",
    auth: { kind: "bearer", tokens: store },
    onSessionExpired: () => { expired++; },
    fetch: async () => json(401, { code: "UNAUTHENTICATED", message: "Sign in again" }),
  });
  await assert.rejects(call(() => client.api.GET("/api/v1/me")), (e: unknown) => e instanceof ApiError && e.status === 401);
  assert.equal(expired, 1);
  assert.equal(store.peek(), null);
});

test("network failure is status 0 and an unknown outcome, never success", async () => {
  const client = createQaClient({
    baseUrl: "http://api.test",
    auth: { kind: "bearer", tokens: memoryStore({ accessToken: "a", refreshToken: "r" }) },
    fetch: async () => { throw new TypeError("Failed to fetch"); },
  });
  await assert.rejects(
    call(() => client.api.POST("/api/v1/scans/verify", {
      params: { header: { "Idempotency-Key": "3fd784ad-4bd4-4d4b-8c4e-df4d93216e6a" } },
      body: { serviceId: "3fd784ad-4bd4-4d4b-8c4e-df4d93216e6a", qrToken: "QA1:x" },
    } as never)),
    (e: unknown) => e instanceof ApiError && e.status === 0 && e.isUnknownOutcome,
  );
});

test("timeouts abort and surface as unknown outcome", async () => {
  const client = createQaClient({
    baseUrl: "http://api.test",
    timeoutMs: 30,
    auth: { kind: "bearer", tokens: memoryStore({ accessToken: "a", refreshToken: "r" }) },
    fetch: (input) => new Promise((_, reject) => {
      (input as Request).signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    }),
  });
  await assert.rejects(call(() => client.api.GET("/api/v1/me")), (e: unknown) => e instanceof ApiError && e.isUnknownOutcome);
});

test("error envelope is preserved", async () => {
  const client = createQaClient({
    baseUrl: "http://api.test",
    auth: { kind: "bearer", tokens: memoryStore({ accessToken: "a", refreshToken: "r" }) },
    fetch: async () => json(409, { code: "IDEMPOTENCY_CONFLICT", message: "Key reused", correlationId: "c-1" }),
  });
  await assert.rejects(call(() => client.api.GET("/api/v1/me")), (e: unknown) =>
    e instanceof ApiError && e.code === "IDEMPOTENCY_CONFLICT" && e.correlationId === "c-1" && !e.isUnknownOutcome);
});

test("a 401 from before login never reports the new session as expired", async () => {
  const store = memoryStore(null);
  let expired = 0;
  let releaseProbe!: () => void;
  const probeGate = new Promise<void>((r) => { releaseProbe = r; });
  const client = createQaClient({
    baseUrl: "http://api.test",
    auth: { kind: "bearer", tokens: store },
    onSessionExpired: () => { expired++; },
    fetch: async (input) => {
      const req = input as Request;
      if (req.url.endsWith("/auth/login")) return json(200, { accessToken: "a1", refreshToken: "r1", account: {} });
      if (req.url.endsWith("/me") && !req.headers.get("Authorization")) { await probeGate; return json(401, {}); }
      return json(200, {});
    },
  });
  const probe = client.api.GET("/api/v1/me"); // signed-out probe, still in flight
  await client.login("admin", "secret123");
  releaseProbe();
  await probe;
  assert.equal(expired, 0);
});
