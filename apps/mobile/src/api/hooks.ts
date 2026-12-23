import { ApiError, call } from '@quantum-access/api-client';
import { useInfiniteQuery, useQuery, type InfiniteData, type UseInfiniteQueryResult, type UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';
import { STATUS_REFRESH_MS } from '@/config';
import type { ScanRecord, ServiceView } from '@/types';
import { qa } from './client';
import { toScanRecord, toServiceView } from './mappers';
import { noteServerTime, serverNow } from './serverClock';
import { campusDate, DAY } from '@/utils/time';

/** How far back a scan list looks when the screen sets no start date. */
const DEFAULT_DAYS = 30;

export const keys = {
  services: ['me', 'services'] as const,
  scans: (filter: ScanFilter) => ['me', 'scans', filter] as const,
  allScans: ['me', 'scans'] as const,
};

/** Assigned services with today's sessions and usage, as the server computes them. */
export function useMyServices(): UseQueryResult<ServiceView[], ApiError> {
  return useQuery<ServiceView[], ApiError>({
    queryKey: keys.services,
    queryFn: async () => {
      const { data } = await call(() => qa.api.GET('/api/v1/me/services'));
      noteServerTime(data.serverTime);
      const now = serverNow();
      return (data.services ?? []).map((service) => toServiceView(service, now));
    },
    refetchInterval: STATUS_REFRESH_MS,
  });
}

export interface ScanFilter {
  /** Campus dates, inclusive. */
  from?: string;
  to?: string;
  serviceId?: string;
  decision?: 'GRANTED' | 'DENIED';
  /** Staff: student name or ID. */
  q?: string;
  limit?: number;
}

interface ScanPage {
  items: ScanRecord[];
  next?: string;
}

/** Own scan history, newest first, loaded a page at a time. */
export function useMyScans(filter: ScanFilter, enabled = true): UseInfiniteQueryResult<InfiniteData<ScanPage, string | undefined>, ApiError> & { scans: ScanRecord[] } {
  const result = useInfiniteQuery<ScanPage, ApiError, InfiniteData<ScanPage, string | undefined>, ReturnType<typeof keys.scans>, string | undefined>({
    queryKey: keys.scans(filter),
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }): Promise<ScanPage> => {
      // Both ends, always: the server reads a lone start date as that one day, and no dates as today.
      const now = serverNow();
      const from = filter.from ?? campusDate(now - (DEFAULT_DAYS - 1) * DAY);
      const to = filter.to ?? campusDate(now);
      const { data } = await call(() =>
        qa.api.GET('/api/v1/me/scans', {
          params: { query: { from, to, serviceId: filter.serviceId, decision: filter.decision, q: filter.q || undefined, cursor: pageParam, limit: filter.limit ?? 30 } },
        }),
      );
      return { items: (data.items ?? []).map(toScanRecord), next: data.nextCursor ?? undefined };
    },
    getNextPageParam: (last) => last.next,
    refetchInterval: STATUS_REFRESH_MS,
  });
  const scans = useMemo(() => result.data?.pages.flatMap((page) => page.items) ?? [], [result.data]);
  return Object.assign(result, { scans });
}

export type ResourceStatus = 'loading' | 'ready' | 'offline' | 'error';

/** What a screen needs to know about one query: skeleton, content, offline notice or error. */
export interface Resource {
  status: ResourceStatus;
  /** When the shown data was loaded. */
  savedAt?: number;
  refreshing: boolean;
  noConnection: boolean;
  message?: string;
  reload: () => void;
}

interface QueryLike {
  data: unknown;
  error: ApiError | null;
  isPending: boolean;
  isFetching: boolean;
  dataUpdatedAt: number;
  refetch: () => unknown;
}

export function useResource(query: QueryLike): Resource {
  const { data, error, isPending, isFetching, dataUpdatedAt, refetch } = query;
  const noConnection = error instanceof ApiError ? error.status === 0 : error !== null && error !== undefined;
  let status: ResourceStatus = 'ready';
  if (isPending && !error) status = 'loading';
  else if (error && data === undefined) status = 'error';
  // Loaded before, failing now: keep the data on screen and say how old it is.
  else if (error && noConnection) status = 'offline';
  return {
    status,
    savedAt: dataUpdatedAt || undefined,
    refreshing: isFetching && !isPending,
    noConnection,
    message: error?.message,
    reload: () => void refetch(),
  };
}
