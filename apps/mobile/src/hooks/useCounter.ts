import { useServiceViews } from '@/hooks/useStudent';
import { usePreferences } from '@/store/preferences';
import type { ServiceView } from '@/types';

/**
 * The counter a staff member is working: one of the services they may scan for right now.
 * The server lists only current, enabled assignments, and checks the assignment again on every scan.
 */
export function useCounter(): { query: ReturnType<typeof useServiceViews>['query']; assigned: ServiceView[]; service?: ServiceView; selectService: (id: string) => void } {
  const { query, views } = useServiceViews();
  const chosen = usePreferences((state) => state.counterServiceId);
  const setPreference = usePreferences((state) => state.set);
  // A saved choice only counts while that service is still assigned.
  const service = views.find((item) => item.id === chosen) ?? views[0];
  return { query, assigned: views, service, selectService: (id) => setPreference('counterServiceId', id) };
}
