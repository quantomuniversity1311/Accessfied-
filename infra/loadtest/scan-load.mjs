#!/usr/bin/env node
/**
 * Quantum Access scan load test (LLD p.17: 100 scans/s for 5 minutes, p95 under 500 ms).
 *
 * Open-loop: requests start on a fixed schedule whether or not earlier ones have answered, so a
 * slow server shows up as latency instead of quietly lowering the rate. Latency is measured from
 * each request's scheduled start, which counts any delay in sending it.
 *
 * Setup uses the admin API to create fictional students (IDs LT-0001…, names "Load Test 0001…")
 * and assign them to the chosen services. Each student then keeps a live code the way the app
 * does (a new one every 30 s), and staff verify those codes with a fresh Idempotency-Key per scan,
 * spreading scans across the services.
 *
 * Besides latency it checks the LLD's other two targets:
 *   - no extra grants: no student gets more grants in a quota window than its limit;
 *   - no lost records: the server's committed granted/denied counts for each service rise by
 *     exactly the decisions the client received.
 * It also simulates a rush: at --login-burst-at seconds every student logs in at the same moment,
 * while scans continue (password hashing must not starve scans of database connections).
 * Run it while a quota-limited session is open (for example MESS during a meal) so the first
 * check has something to catch.
 *
 * Writes test data. It refuses any host other than localhost unless --allow-remote is given, and
 * must never be pointed at production.
 *
 *   node infra/loadtest/scan-load.mjs --base http://127.0.0.1:8080 \
 *     --admin admin --admin-password … --staff qs-0412 --staff-password … --service HOSTEL
 *
 * Options: --service HOSTEL,MESS --rate 100 --duration 300 --students 200 --staff-sessions 4
 *          --out docs/reports/load-test.json --wait-for-open 30 (minutes to wait for every service to
 *          have an open session before scanning)
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';

const { values: opt } = parseArgs({
  options: {
    base: { type: 'string', default: 'http://127.0.0.1:8080' },
    admin: { type: 'string', default: process.env.QA_LT_ADMIN ?? 'admin' },
    'admin-password': { type: 'string', default: process.env.QA_LT_ADMIN_PASSWORD },
    staff: { type: 'string', default: process.env.QA_LT_STAFF ?? 'qs-0412' },
    'staff-password': { type: 'string', default: process.env.QA_LT_STAFF_PASSWORD },
    service: { type: 'string', default: 'HOSTEL,MESS' },
    rate: { type: 'string', default: '100' },
    duration: { type: 'string', default: '300' },
    students: { type: 'string', default: '200' },
    'staff-sessions': { type: 'string', default: '4' },
    out: { type: 'string', default: 'docs/reports/load-test.json' },
    'allow-remote': { type: 'boolean', default: false },
    'wait-for-open': { type: 'string', default: '0' },
    'login-burst-at': { type: 'string', default: '60' },
  },
});

const base = opt.base.replace(/\/$/, '');
const rate = Number(opt.rate);
const duration = Number(opt.duration);
const studentCount = Number(opt.students);
const staffSessions = Number(opt['staff-sessions']);
const host = new URL(base).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host) && !opt['allow-remote']) {
  console.error(`Refusing to write test data to ${host}. Pass --allow-remote for a disposable staging stack. Never production.`);
  process.exit(2);
}
if (!opt['admin-password'] || !opt['staff-password']) {
  console.error('Give --admin-password and --staff-password (or QA_LT_ADMIN_PASSWORD / QA_LT_STAFF_PASSWORD).');
  process.exit(2);
}

const NATIVE = { 'X-QA-Client': 'native', 'Content-Type': 'application/json' };

async function api(method, path, { token, body, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...NATIVE, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function login(loginId, password) {
  const res = await api('POST', '/api/v1/auth/login', { body: { loginId, password } });
  if (res.status !== 200) throw new Error(`login ${loginId}: HTTP ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
}

/**
 * A session like the app's: on a 401 it uses its rotating refresh token (one refresh at a time per
 * session), and logs in again only if the refresh is refused.
 */
function session(loginId, password, first) {
  let token = first.accessToken;
  let refreshToken = first.refreshToken;
  let renewing = null;
  async function renew() {
    const res = await api('POST', '/api/v1/auth/refresh', { body: { refreshToken } });
    const fresh = res.status === 200 ? res.data : await login(loginId, password);
    token = fresh.accessToken;
    refreshToken = fresh.refreshToken;
  }
  const self = {
    async renew() {
      renewing ??= renew().finally(() => (renewing = null));
      await renewing;
    },
    async call(method, path, init = {}) {
      const used = token;
      let res = await api(method, path, { ...init, token: used });
      if (res.status === 401) {
        if (token === used) await self.renew();
        res = await api(method, path, { ...init, token });
      }
      return res;
    },
  };
  return self;
}

const pad = (n) => String(n).padStart(4, '0');
const studentPassword = (i) => `LoadTest-${pad(i)}-${randomUUID().slice(0, 8)}9`;

async function setup() {
  console.log(`Setting up against ${base}`);
  const admin = session(opt.admin, opt['admin-password'], await login(opt.admin, opt['admin-password']));
  const all = await admin.call('GET', '/api/v1/admin/services');
  const services = opt.service.split(',').map((code) => {
    const found = all.data?.find?.((s) => s.code === code.trim());
    if (!found) throw new Error(`No service with code ${code}`);
    return found;
  });

  const ids = Array.from({ length: studentCount }, (_, k) => `LT-${pad(k + 1)}`);
  const credentials = [];
  for (const [k, studentId] of ids.entries()) {
    const created = await admin.call('POST', '/api/v1/admin/students', { body: { studentId, fullName: `Load Test ${pad(k + 1)}`, status: 'ACTIVE' } });
    let temporary;
    if (created.status === 201) {
      temporary = created.data.temporaryPassword;
    } else if (created.status === 409 || (created.status === 400 && created.data?.fields?.studentId)) {
      // From an earlier run: issue a new temporary password.
      const found = await admin.call('GET', `/api/v1/admin/students?q=${encodeURIComponent(studentId)}&size=5`);
      const row = found.data.items.find((s) => s.studentId === studentId);
      if (!row) throw new Error(`${studentId} exists but was not found`);
      if (row.status !== 'ACTIVE') await admin.call('PATCH', `/api/v1/admin/students/${row.accountId}`, { body: { studentId, fullName: row.fullName, status: 'ACTIVE' } });
      temporary = (await admin.call('POST', `/api/v1/admin/students/${row.accountId}/reset-password`)).data.temporaryPassword;
    } else {
      throw new Error(`create ${studentId}: HTTP ${created.status} ${JSON.stringify(created.data)}`);
    }
    credentials.push({ studentId, loginId: studentId.toLowerCase(), temporary });
  }
  for (const service of services) {
    const bulk = await admin.call('POST', `/api/v1/admin/services/${service.id}/student-assignments/bulk`, {
      body: { requestId: randomUUID(), action: 'ASSIGN', studentIds: ids },
    });
    if (bulk.status !== 200) throw new Error(`bulk assign ${service.code}: HTTP ${bulk.status} ${JSON.stringify(bulk.data)}`);
  }

  // Each student sets their own password, as the app requires after a temporary one.
  const students = [];
  for (const c of credentials) {
    const first = await login(c.loginId, c.temporary);
    const password = studentPassword(students.length + 1);
    const changed = await api('POST', '/api/v1/auth/change-password', { token: first.accessToken, body: { currentPassword: c.temporary, newPassword: password } });
    if (changed.status !== 200) throw new Error(`change password ${c.studentId}: HTTP ${changed.status} ${JSON.stringify(changed.data)}`);
    students.push({ loginId: c.loginId, password, session: session(c.loginId, password, changed.data), token: null });
  }

  const staffFirst = await login(opt.staff, opt['staff-password']);
  const staff = [session(opt.staff, opt['staff-password'], staffFirst)];
  for (let k = 1; k < staffSessions; k++) staff.push(session(opt.staff, opt['staff-password'], await login(opt.staff, opt['staff-password'])));
  console.log(`Ready: ${students.length} students on ${services.map((s) => s.code).join(', ')}, ${staff.length} staff sessions`);
  return { admin, services, students, staff };
}

/** Names a failed request by its cause (for example ECONNRESET), so the report says what happened. */
const failureName = (e) => `network:${e?.cause?.code ?? e?.code ?? e?.name ?? 'error'}`;

async function refreshCode(student) {
  try {
    const res = await student.session.call('POST', '/api/v1/me/qr-token');
    if (res.status === 200) student.token = res.data.token;
    return res.status;
  } catch (e) {
    return failureName(e);
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}

/** Committed granted/denied scans today (IST) for each service, as the admin reports count them. */
async function committed(admin, services) {
  const out = {};
  for (const service of services) {
    const res = await admin.call('GET', `/api/v1/admin/reports/summary?serviceId=${service.id}`);
    if (res.status !== 200) throw new Error(`summary ${service.code}: HTTP ${res.status}`);
    out[service.code] = { granted: res.data.granted, denied: res.data.denied };
  }
  return out;
}

/** Waits until every chosen service has a session open now, as the student app sees it. */
async function waitForOpen(services, student, minutes) {
  const deadline = Date.now() + minutes * 60_000;
  for (;;) {
    const res = await student.session.call('GET', '/api/v1/me/services');
    const open = services.filter((s) => res.data?.services?.find((v) => v.id === s.id)?.current);
    if (open.length === services.length) return;
    if (Date.now() > deadline) throw new Error(`No open session for ${services.filter((s) => !open.includes(s)).map((s) => s.code).join(', ')}`);
    console.log(`Waiting for an open session (${open.length}/${services.length} open)…`);
    await new Promise((r) => setTimeout(r, 15_000));
  }
}

async function run({ admin, services, students, staff }) {
  if (Number(opt['wait-for-open']) > 0) {
    await waitForOpen(services, students[0], Number(opt['wait-for-open']));
    // Access tokens last 10 minutes: renew them all before measuring, as open apps would have.
    for (const s of [...students.map((x) => x.session), ...staff, admin]) await s.renew();
  }
  await Promise.all(students.map(refreshCode));
  const before = await committed(admin, services);
  const qrStatuses = {};
  // Background: every student gets a new code every 30 s, spread evenly, like phones showing the code.
  const refreshEvery = 30_000 / students.length;
  let refreshIndex = 0;
  const refresher = setInterval(() => {
    const student = students[refreshIndex++ % students.length];
    void refreshCode(student).then((status) => (qrStatuses[status] = (qrStatuses[status] ?? 0) + 1));
  }, refreshEvery);

  const total = rate * duration;
  const interval = 1000 / rate;
  const latencies = [];
  const decisions = {};
  const statuses = {};
  const seen = Object.fromEntries(services.map((s) => [s.code, { granted: 0, denied: 0 }]));
  // Grants this run per student, service and quota window, with the window's limit.
  const windows = new Map();
  let overLimit = 0;
  let failures = 0;
  let maxLag = 0;
  const inflight = new Set();
  const t0 = performance.now() + 500;
  const burst = { at: Number(opt['login-burst-at']), logins: students.length, statuses: {}, latenciesMs: [] };
  let burstDone = Promise.resolve();
  const burstTimer = burst.at > 0 && burst.at < duration
    ? setTimeout(() => {
        burstDone = Promise.all(students.map(async (st) => {
          const started = performance.now();
          const res = await api('POST', '/api/v1/auth/login', { body: { loginId: st.loginId, password: st.password } }).catch((e) => ({ status: failureName(e) }));
          burst.latenciesMs.push(performance.now() - started);
          burst.statuses[res.status] = (burst.statuses[res.status] ?? 0) + 1;
        }));
      }, 500 + burst.at * 1000)
    : null;
  console.log(`Running ${total} scans at ${rate}/s for ${duration} s`);

  for (let i = 0; i < total; i++) {
    const due = t0 + i * interval;
    const wait = due - performance.now();
    if (wait > 1) await new Promise((r) => setTimeout(r, wait));
    maxLag = Math.max(maxLag, performance.now() - due);
    const student = students[i % students.length];
    const desk = staff[i % staff.length];
    const service = services[Math.floor(i / students.length) % services.length];
    const p = desk
      .call('POST', '/api/v1/scans/verify', { headers: { 'Idempotency-Key': randomUUID() }, body: { serviceId: service.id, qrToken: student.token } })
      .then((res) => {
        latencies.push(performance.now() - due);
        statuses[res.status] = (statuses[res.status] ?? 0) + 1;
        if (res.status === 200) {
          const d = res.data;
          const key = `${service.code} ${d.decision} ${d.reasonCode}`;
          decisions[key] = (decisions[key] ?? 0) + 1;
          if (!d.replayed) seen[service.code][d.decision === 'GRANTED' ? 'granted' : 'denied']++;
          if (d.decision === 'GRANTED' && d.usage?.max != null) {
            const w = `${student.loginId}|${service.code}|${d.session ?? ''}|${d.service ?? ''}`;
            const entry = windows.get(w) ?? { grants: 0, max: d.usage.max };
            entry.grants++;
            windows.set(w, entry);
            if (d.usage.used > d.usage.max) overLimit++;
          }
        } else failures++;
      })
      .catch((e) => {
        latencies.push(performance.now() - due);
        const name = failureName(e);
        statuses[name] = (statuses[name] ?? 0) + 1;
        failures++;
      })
      .finally(() => inflight.delete(p));
    inflight.add(p);
    if (i > 0 && i % (rate * 30) === 0) console.log(`  ${Math.round((i / total) * 100)}% sent, ${inflight.size} waiting`);
  }
  const sendEnded = performance.now();
  await Promise.all(inflight);
  await burstDone;
  if (burstTimer) clearTimeout(burstTimer);
  clearInterval(refresher);
  const after = await committed(admin, services);
  const reconciliation = Object.fromEntries(
    services.map((s) => {
      const delta = { granted: after[s.code].granted - before[s.code].granted, denied: after[s.code].denied - before[s.code].denied };
      return [s.code, { serverDelta: delta, clientSaw: seen[s.code], matches: delta.granted === seen[s.code].granted && delta.denied === seen[s.code].denied }];
    }),
  );
  const extraGrants = [...windows.values()].reduce((n, w) => n + Math.max(0, w.grants - w.max), 0) + overLimit;
  const limitedWindows = windows.size;

  const sorted = [...latencies].sort((a, b) => a - b);
  const ms = (v) => (v === null ? null : Math.round(v * 10) / 10);
  const p95 = percentile(sorted, 95);
  return {
    target: { rate, durationSeconds: duration, scans: total, p95BudgetMs: 500 },
    achievedRate: Math.round((total / ((sendEnded - t0) / 1000)) * 10) / 10,
    latencyMs: { p50: ms(percentile(sorted, 50)), p90: ms(percentile(sorted, 90)), p95: ms(p95), p99: ms(percentile(sorted, 99)), max: ms(sorted.at(-1) ?? null) },
    maxSendLagMs: ms(maxLag),
    httpStatuses: statuses,
    decisions,
    failures,
    qrRefreshStatuses: qrStatuses,
    loginBurst: burst.at > 0 && burst.at < duration ? (() => {
      const l = [...burst.latenciesMs].sort((a, b) => a - b);
      return { atSecond: burst.at, logins: burst.logins, statuses: burst.statuses, latencyMs: { p50: ms(percentile(l, 50)), p95: ms(percentile(l, 95)), max: ms(l.at(-1) ?? null) } };
    })() : null,
    extraGrants,
    limitedWindowsChecked: limitedWindows,
    reconciliation,
    students: students.length,
    staffSessions: staff.length,
    services: services.map((s) => s.code),
    checks: {
      p95Under500ms: p95 !== null && p95 < 500,
      noFailedRequests: failures === 0,
      noExtraGrants: extraGrants === 0,
      noLostRecords: Object.values(reconciliation).every((r) => r.matches),
    },
  };
}

process.on('unhandledRejection', (e) => console.error('Unhandled (counted as a script error):', failureName(e)));

const started = new Date();
const setupResult = await setup();
const result = await run(setupResult);
const report = { tool: 'infra/loadtest/scan-load.mjs', base, startedAt: started.toISOString(), finishedAt: new Date().toISOString(), node: process.version, ...result };
report.passed = Object.values(report.checks).every(Boolean);
mkdirSync(dirname(opt.out), { recursive: true });
writeFileSync(opt.out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
process.exit(report.passed ? 0 : 1);
