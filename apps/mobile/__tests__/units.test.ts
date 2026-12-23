import { toAccount, toScanRecord, toServiceView, toVerdict, unknownVerdict } from '@/api/mappers';
import { checkPassword, passwordReady } from '@/utils/password';
import { campusDate, formatDayAndTime, formatTime, minuteOfDay, startOfDay } from '@/utils/time';
import { fixtures } from './support/server';

describe('campus time (Asia/Kolkata, UTC+05:30)', () => {
  it('reads instants in campus time whatever the device zone', () => {
    const at = Date.parse('2027-03-01T19:00:00Z'); // 00:30 next day in Kolkata
    expect(minuteOfDay(at)).toBe(30);
    expect(campusDate(at)).toBe('2027-03-02');
    expect(formatTime(at)).toBe('12:30\u00A0AM');
    expect(new Date(startOfDay(at)).toISOString()).toBe('2027-03-01T18:30:00.000Z');
  });

  it('names today, yesterday and tomorrow by campus date', () => {
    const now = Date.parse('2027-03-01T07:30:00Z');
    expect(formatDayAndTime(Date.parse('2027-03-01T18:00:00Z'), now)).toBe('Today, 11:30\u00A0PM');
    expect(formatDayAndTime(Date.parse('2027-03-01T18:30:00Z'), now)).toBe('Tomorrow, 12:00\u00A0AM');
    expect(formatDayAndTime(Date.parse('2027-02-28T18:29:00Z'), now)).toBe('Yesterday, 11:59\u00A0PM');
  });
});

describe('mapping server answers', () => {
  it('takes the role from the server and refuses admin accounts', () => {
    expect(toAccount(fixtures.student as never)?.role).toBe('student');
    expect(toAccount(fixtures.staff as never)?.role).toBe('staff');
    expect(toAccount(fixtures.admin as never)).toBeNull();
  });

  it('keeps the server’s session states and usage', () => {
    const view = toServiceView(fixtures.mess as never, Date.parse(fixtures.serverTime));
    expect(view.status).toBe('available');
    expect(view.current?.name).toBe('Lunch');
    expect(view.sessions.map((session) => session.status)).toEqual(['used', 'available', 'upcoming']);
    expect(view.icon).toBe('utensils');
  });

  it('marks a paused service inactive, whatever its sessions say', () => {
    const view = toServiceView({ ...fixtures.mess, availability: 'SERVICE_PAUSED' } as never, Date.parse(fixtures.serverTime));
    expect(view.active).toBe(false);
    expect(view.status).toBe('inactive');
    expect(view.sessions.every((session) => session.status === 'inactive')).toBe(true);
  });

  it('grants only on decision GRANTED with reason OK', () => {
    const base = { scanId: 's1', serviceId: 'x', service: 'Mess', session: 'Lunch', scannedAt: fixtures.serverTime, student: { id: 'QU-TEST-001', name: 'Test Student', hasPhoto: false }, replayed: false };
    expect(toVerdict({ ...base, decision: 'GRANTED', reasonCode: 'OK' } as never, 'Mess').outcome).toBe('granted');
    expect(toVerdict({ ...base, decision: 'DENIED', reasonCode: 'LIMIT_REACHED' } as never, 'Mess').outcome).toBe('denied');
    // A malformed answer is not a grant.
    expect(toVerdict({ ...base, decision: 'GRANTED', reasonCode: 'SOMETHING_NEW' } as never, 'Mess').outcome).not.toBe('granted');
    expect(toVerdict({ ...base, decision: 'DENIED', reasonCode: 'SCHEDULE_UNAVAILABLE' } as never, 'Mess')).toMatchObject({ outcome: 'unknown', decided: true });
  });

  it('never shows who a rejected code belonged to', () => {
    for (const reasonCode of ['QR_INVALID', 'QR_EXPIRED', 'QR_REVOKED']) {
      const verdict = toVerdict({ decision: 'DENIED', reasonCode, student: { id: 'QU-TEST-001', name: 'Test Student', hasPhoto: true }, replayed: false } as never, 'Mess');
      expect(verdict.student).toBeUndefined();
      expect(verdict.outcome).toBe('denied');
    }
  });

  it('marks a replayed answer as a repeat', () => {
    expect(toVerdict({ decision: 'GRANTED', reasonCode: 'OK', replayed: true } as never, 'Mess').replayed).toBe(true);
  });

  it('treats no answer as unknown and retryable, never granted', () => {
    expect(unknownVerdict('Mess', 0)).toMatchObject({ outcome: 'unknown', decided: false });
  });

  it('words denials in history', () => {
    expect(toScanRecord({ id: 'a', decision: 'DENIED', reasonCode: 'LIMIT_REACHED', serviceName: 'Mess' } as never).reasonText).toBe('Already used');
    expect(toScanRecord({ id: 'b', decision: 'GRANTED', reasonCode: 'OK', serviceName: 'Mess' } as never).reasonText).toBeUndefined();
  });
});

describe('password rules match the server', () => {
  it('needs 8 to 128 characters, a number, and not the ID', () => {
    expect(passwordReady(checkPassword('short1', 'short1', 'qu-1'))).toBe(false);
    expect(passwordReady(checkPassword('longenough', 'longenough', 'qu-1'))).toBe(false);
    expect(passwordReady(checkPassword('qu-test-001', 'qu-test-001', 'QU-TEST-001'))).toBe(false);
    expect(passwordReady(checkPassword('a'.repeat(128) + '1', 'a'.repeat(128) + '1', 'x'))).toBe(false);
    expect(passwordReady(checkPassword('garden42x', 'garden42y', 'x'))).toBe(false);
    expect(passwordReady(checkPassword('garden42x', 'garden42x', 'qu-1'))).toBe(true);
  });
});
