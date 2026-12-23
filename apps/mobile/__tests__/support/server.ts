/**
 * A small in-memory stand-in for the API, so tests run the real client (tokens, refresh, errors)
 * and the real screens without a network. Fixture data only: no real student data.
 */
type Handler = (request: Request, body: unknown) => Response | Promise<Response>;

export const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const at = (iso: string) => new Date(iso).toISOString();

export const fixtures = {
  serverTime: at('2027-03-01T07:30:00Z'), // 1:00 PM campus time
  student: { accountId: '00000000-0000-4000-8000-000000000001', role: 'STUDENT', loginId: 'qu-test-001', status: 'ACTIVE', mustChangePassword: false, profile: { id: 'QU-TEST-001', fullName: 'Test Student', email: 'student@example.test', mobile: '9000000001', hasPhoto: false } },
  staff: { accountId: '00000000-0000-4000-8000-000000000002', role: 'STAFF', loginId: 'qs-test-001', status: 'ACTIVE', mustChangePassword: false, profile: { id: 'QS-TEST-001', fullName: 'Test Staff', email: 'staff@example.test', mobile: '9000000002', hasPhoto: false } },
  admin: { accountId: '00000000-0000-4000-8000-000000000003', role: 'ADMIN', loginId: 'admin', status: 'ACTIVE', mustChangePassword: false },
  mess: {
    id: '00000000-0000-4000-8000-0000000000aa',
    code: 'MESS',
    name: 'Mess',
    availability: 'ACTIVE',
    mode: 'SESSION',
    current: { instanceId: 'lunch', name: 'Lunch', startsAt: at('2027-03-01T07:00:00Z'), endsAt: at('2027-03-01T09:00:00Z'), state: 'OPEN', used: 0, max: 1, remaining: 1 },
    next: { instanceId: 'dinner', name: 'Dinner', startsAt: at('2027-03-01T14:00:00Z'), endsAt: at('2027-03-01T16:00:00Z'), state: 'UPCOMING', used: 0, max: 1, remaining: 1 },
    today: [
      { instanceId: 'breakfast', name: 'Breakfast', startsAt: at('2027-03-01T02:30:00Z'), endsAt: at('2027-03-01T04:00:00Z'), state: 'USED', used: 1, max: 1, remaining: 0 },
      { instanceId: 'lunch', name: 'Lunch', startsAt: at('2027-03-01T07:00:00Z'), endsAt: at('2027-03-01T09:00:00Z'), state: 'OPEN', used: 0, max: 1, remaining: 1 },
      { instanceId: 'dinner', name: 'Dinner', startsAt: at('2027-03-01T14:00:00Z'), endsAt: at('2027-03-01T16:00:00Z'), state: 'UPCOMING', used: 0, max: 1, remaining: 1 },
    ],
    grantedToday: 4,
    deniedToday: 1,
  },
};

class FakeServer {
  routes = new Map<string, Handler>();
  calls: { method: string; path: string; headers: Headers; body: unknown }[] = [];
  /** Answers when no route matches. */
  fallback: Handler = () => json(404, { code: 'NOT_FOUND', message: 'Not found' });

  reset() {
    this.routes.clear();
    this.calls = [];
  }

  on(method: string, path: string, handler: Handler | unknown) {
    this.routes.set(`${method} ${path}`, typeof handler === 'function' ? (handler as Handler) : () => json(200, handler));
  }

  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const text = request.method === 'GET' ? '' : await request.clone().text();
    const body = text ? JSON.parse(text) : undefined;
    this.calls.push({ method: request.method, path: url.pathname, headers: request.headers, body });
    const handler = this.routes.get(`${request.method} ${url.pathname}`) ?? this.fallback;
    return handler(request, body);
  };
}

export const server = new FakeServer();

/** A signed-in phone: login answers with tokens and the account. */
export function signedInAs(account: typeof fixtures.student | typeof fixtures.staff | typeof fixtures.admin) {
  server.on('POST', '/api/v1/auth/login', () => json(200, { account, accessToken: 'access-1', refreshToken: 'refresh-1' }));
  server.on('GET', '/api/v1/me', () => json(200, { ...account, serverTime: fixtures.serverTime }));
  server.on('POST', '/api/v1/auth/logout', () => new Response(null, { status: 200 }));
}
