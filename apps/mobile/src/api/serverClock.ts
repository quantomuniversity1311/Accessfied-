import { toMs } from '@/utils/time';

/**
 * The difference between the server's clock and the phone's. QR expiry and session times are the
 * server's; a phone set a few minutes wrong must not count down the wrong code.
 */
let offset = 0;

export function noteServerTime(serverTime: string | null | undefined, receivedAt = Date.now()) {
  const server = toMs(serverTime);
  if (server !== undefined) offset = server - receivedAt;
}

export const serverNow = (): number => Date.now() + offset;
