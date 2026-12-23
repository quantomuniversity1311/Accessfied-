import { useMyServices } from '@/api/hooks';
import { useAuthStore } from '@/store/auth';
import type { Account, ServiceView, SessionView } from '@/types';
import { serverNow } from '@/api/serverClock';
import { formatDay, formatMinutes, minuteOfDay } from '@/utils/time';

const nobody: Account = { accountId: '', role: 'student', loginId: '', mustChangePassword: false, id: '', name: '' };

/** The signed-in person. Screens are only reachable while signed in; during logout this is blank. */
export function useAccount(): Account {
  return useAuthStore((state) => state.user) ?? nobody;
}

/** Assigned services, the ones in use first. */
export function useServiceViews() {
  const query = useMyServices();
  const views = (query.data ?? []).slice().sort((a, b) => Number(b.active) - Number(a.active));
  return { query, views };
}

const at = (time: number) => formatMinutes(minuteOfDay(time));

/** Words for usage in a session: "1 of 2 used", "No limit". */
export function usageText(session: SessionView): string {
  if (session.max === undefined) return session.used ? `${session.used} used, no limit` : 'No limit';
  if (session.status === 'upcoming' && !session.used) return `${session.max} allowed`;
  return `${session.used ?? 0} of ${session.max} used`;
}

const unavailable: Record<string, string> = {
  SERVICE_PAUSED: 'Paused',
  ASSIGNMENT_DISABLED: 'Turned off',
  NOT_YET_VALID: 'Not started',
};

/** Short lines for a service tile. */
export function tileText(view: ServiceView): { line: string; status: string } {
  const { status, current, next } = view;
  if (!view.active) return { line: 'Not in use', status: unavailable[view.availability] ?? 'Inactive' };
  if (current) return { line: current.name, status: status === 'used' ? 'Already used' : `Open till ${at(current.endsAt)}` };
  if (next && view.status === 'upcoming') return { line: next.name, status: `Opens ${at(next.startsAt)}` };
  return { line: 'Done for today', status: 'Closed' };
}

/** One sentence on why a service can't be used now. */
export function inactiveReason(view: ServiceView): string {
  switch (view.availability) {
    case 'SERVICE_PAUSED':
      return 'This service is paused for now.';
    case 'NOT_YET_VALID':
      return view.validFrom ? `Starts on ${formatDay(view.validFrom, serverNow()).replace(/^(Today|Tomorrow), /, '')}.` : 'Not started on your account yet.';
    default:
      return 'Turned off on your account. Contact the administration office.';
  }
}
