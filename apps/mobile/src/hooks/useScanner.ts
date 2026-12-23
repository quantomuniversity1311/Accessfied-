import { ApiError, call, reasonCopy } from '@quantum-access/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { qa } from '@/api/client';
import { keys } from '@/api/hooks';
import { forbiddenVerdict, toVerdict, unknownVerdict } from '@/api/mappers';
import { serverNow } from '@/api/serverClock';
import { SAME_CODE_GAP_MS } from '@/config';
import type { VerificationResult } from '@/types';
import { newRequestId } from '@/utils/id';

/** One scan as sent: the request ID, code and service never change between retries. */
export interface Attempt {
  requestId: string;
  token: string;
  serviceId: string;
  serviceName: string;
}

/**
 * LLD p.6: IDLE -> CAMERA_READY -> SUBMITTING -> GRANTED / DENIED / UNKNOWN -> SCAN_NEXT.
 * IDLE (no camera yet) belongs to the screen; this covers the rest.
 */
export type ScannerPhase =
  | { name: 'ready' }
  | { name: 'submitting'; attempt: Attempt }
  | { name: 'result'; attempt: Attempt; result: VerificationResult };

export type Verify = (attempt: Attempt) => Promise<VerificationResult>;

/** Sends one attempt and turns every possible answer into a verdict. It never throws. */
export async function verifyAttempt(attempt: Attempt): Promise<VerificationResult> {
  try {
    const { data } = await call(() =>
      qa.api.POST('/api/v1/scans/verify', {
        params: { header: { 'Idempotency-Key': attempt.requestId } },
        body: { serviceId: attempt.serviceId, qrToken: attempt.token },
      }),
    );
    return toVerdict(data, attempt.serviceName);
  } catch (error) {
    const problem = error instanceof ApiError ? error : new ApiError(0, {});
    if (problem.status === 403 && problem.code === 'STAFF_FORBIDDEN') return forbiddenVerdict(attempt.serviceName, serverNow());
    if (problem.status === 400) {
      // Rejected before any lookup, such as text far too long to be a code. Nothing was recorded.
      const copy = reasonCopy('QR_INVALID');
      return { outcome: 'denied', headline: copy.title, reason: copy.action, serviceName: attempt.serviceName, at: serverNow(), replayed: false, decided: true };
    }
    if (problem.status === 409) {
      return { ...unknownVerdict(attempt.serviceName, serverNow(), 'This scan clashed with an earlier one. Scan the code again.'), decided: true };
    }
    if (problem.status === 429) return unknownVerdict(attempt.serviceName, serverNow(), 'Too many scans at once. Wait a moment, then retry.');
    // Offline, timed out, or the server failed: nothing is known about the decision.
    return unknownVerdict(attempt.serviceName, serverNow());
  }
}

/**
 * The scanner's state machine. Codes reported while a request is in flight or a result is up
 * are dropped; a retry after UNKNOWN repeats the same request ID, so the server can never
 * count one scan twice.
 */
export function useScanner(verify: Verify = verifyAttempt) {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<ScannerPhase>({ name: 'ready' });
  // The camera reports the same code many times a second. A ref closes the gate at once.
  const busy = useRef(false);
  // The code just handled. A phone still held up must not be scanned a second time.
  const handled = useRef<{ token: string; seenAt: number } | null>(null);

  const submit = useCallback(
    async (attempt: Attempt) => {
      busy.current = true;
      setPhase({ name: 'submitting', attempt });
      const result = await verify(attempt);
      if (result.decided) {
        handled.current = { token: attempt.token, seenAt: Date.now() };
        // Counts and history changed on the server.
        void queryClient.invalidateQueries({ queryKey: keys.services });
        void queryClient.invalidateQueries({ queryKey: keys.allScans });
      }
      setPhase({ name: 'result', attempt, result });
      return result;
    },
    [queryClient, verify],
  );

  /** A code from the camera. Returns false when it was ignored. */
  const onCode = useCallback(
    (token: string, service: { id: string; name: string }) => {
      if (busy.current) return false;
      const last = handled.current;
      if (last?.token === token && Date.now() - last.seenAt < SAME_CODE_GAP_MS) {
        last.seenAt = Date.now();
        return false;
      }
      void submit({ requestId: newRequestId(), token, serviceId: service.id, serviceName: service.name });
      return true;
    },
    [submit],
  );

  /** UNKNOWN only: send the very same attempt again. */
  const retry = useCallback(() => {
    if (phase.name !== 'result' || phase.result.decided) return;
    void submit(phase.attempt);
  }, [phase, submit]);

  /** SCAN_NEXT: back to the camera. */
  const next = useCallback(() => {
    if (handled.current) handled.current.seenAt = Date.now();
    busy.current = false;
    setPhase({ name: 'ready' });
  }, []);

  return { phase, onCode, retry, next };
}
