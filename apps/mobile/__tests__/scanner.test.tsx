import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { unknownVerdict } from '@/api/mappers';
import { useScanner, verifyAttempt, type Attempt } from '@/hooks/useScanner';
import type { VerificationResult } from '@/types';
import { json, server } from './support/server';

const mess = { id: '00000000-0000-4000-8000-0000000000aa', name: 'Mess' };
const decided = (outcome: 'granted' | 'denied'): VerificationResult => ({ outcome, headline: outcome, reason: '', serviceName: 'Mess', at: 0, replayed: false, decided: true });

async function setup(verify: (attempt: Attempt) => Promise<VerificationResult>) {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return await renderHook(() => useScanner(verify), { wrapper });
}

beforeEach(() => server.reset());

describe('scanner state machine (LLD p.6)', () => {
  it('ignores codes while a request is in flight', async () => {
    let finish!: (value: VerificationResult) => void;
    const verify = jest.fn(() => new Promise<VerificationResult>((resolve) => (finish = resolve)));
    const { result } = await setup(verify);

    await act(async () => void result.current.onCode('QA1:first', mess));
    expect(result.current.phase.name).toBe('submitting');
    let accepted = true;
    await act(async () => {
      accepted = result.current.onCode('QA1:second', mess);
    });
    expect(accepted).toBe(false);
    expect(verify).toHaveBeenCalledTimes(1);

    await act(async () => finish(decided('granted')));
    expect(result.current.phase.name).toBe('result');
    // Still blocked while the result is on screen.
    await act(async () => void result.current.onCode('QA1:third', mess));
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('retries an unknown outcome with the same request ID, code and service', async () => {
    const verify = jest.fn<Promise<VerificationResult>, [Attempt]>().mockResolvedValueOnce(unknownVerdict('Mess', 0)).mockResolvedValueOnce(decided('granted'));
    const { result } = await setup(verify);

    await act(async () => void result.current.onCode('QA1:abc', mess));
    expect(result.current.phase).toMatchObject({ name: 'result', result: { outcome: 'unknown', decided: false } });
    await act(async () => result.current.retry());

    expect(verify).toHaveBeenCalledTimes(2);
    const [first, second] = verify.mock.calls.map(([attempt]) => attempt);
    expect(second).toEqual(first);
    expect(result.current.phase).toMatchObject({ name: 'result', result: { outcome: 'granted' } });
  });

  it('does not offer a retry once the server has decided', async () => {
    const verify = jest.fn().mockResolvedValue(decided('denied'));
    const { result } = await setup(verify);
    await act(async () => void result.current.onCode('QA1:abc', mess));
    await act(async () => result.current.retry());
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('uses a new request ID for the next scan, and skips the same code still in view', async () => {
    const verify = jest.fn().mockResolvedValue(decided('granted'));
    const { result } = await setup(verify);
    await act(async () => void result.current.onCode('QA1:abc', mess));
    await act(async () => result.current.next());
    expect(result.current.phase.name).toBe('ready');

    let accepted = true;
    await act(async () => {
      accepted = result.current.onCode('QA1:abc', mess);
    });
    expect(accepted).toBe(false);

    await act(async () => void result.current.onCode('QA1:other', mess));
    expect(verify).toHaveBeenCalledTimes(2);
    expect(verify.mock.calls[1][0].requestId).not.toBe(verify.mock.calls[0][0].requestId);
  });
});

describe('verifyAttempt turns every answer into a verdict', () => {
  const attempt: Attempt = { requestId: '8d2c6c2e-4b8e-4d6f-9f43-2f6c6b0a8e11', token: 'QA1:abc', serviceId: mess.id, serviceName: 'Mess' };

  it('sends the idempotency key and only the code and service', async () => {
    server.on('POST', '/api/v1/scans/verify', () => json(200, { decision: 'GRANTED', reasonCode: 'OK', service: 'Mess', replayed: false }));
    const verdict = await verifyAttempt(attempt);
    expect(verdict.outcome).toBe('granted');
    const call = server.calls.find((item) => item.path === '/api/v1/scans/verify');
    expect(call?.headers.get('Idempotency-Key')).toBe(attempt.requestId);
    expect(call?.body).toEqual({ serviceId: mess.id, qrToken: 'QA1:abc' });
  });

  it('turns a network failure into unknown, never granted', async () => {
    server.on('POST', '/api/v1/scans/verify', () => Promise.reject(new TypeError('Network request failed')));
    expect(await verifyAttempt(attempt)).toMatchObject({ outcome: 'unknown', decided: false });
  });

  it('turns a server failure into unknown', async () => {
    server.on('POST', '/api/v1/scans/verify', () => json(503, { code: 'UNAVAILABLE', message: 'down' }));
    expect(await verifyAttempt(attempt)).toMatchObject({ outcome: 'unknown', decided: false });
  });

  it('shows a staff member who may not scan here as a refusal', async () => {
    server.on('POST', '/api/v1/scans/verify', () => json(403, { code: 'STAFF_FORBIDDEN', message: 'no' }));
    expect(await verifyAttempt(attempt)).toMatchObject({ outcome: 'denied', headline: 'Not authorised for this service', decided: true });
  });
});
