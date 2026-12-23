import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useMyScans, type ScanFilter } from '@/api/hooks';
import { campusDate, DAY } from '@/utils/time';
import { server } from './support/server';

/** The query string of the scan list request that a filter leads to. */
async function sentFor(filter: ScanFilter): Promise<URLSearchParams> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const real = server.fetch;
  const urls: string[] = [];
  server.fetch = async (input, init) => {
    urls.push(input instanceof Request ? input.url : String(input));
    return real(input, init);
  };
  try {
    const { unmount } = await renderHook(() => useMyScans(filter), { wrapper });
    await waitFor(() => expect(urls.some((url) => url.includes('/me/scans'))).toBe(true));
    await unmount();
  } finally {
    server.fetch = real;
    client.clear();
  }
  return new URL(urls.find((url) => url.includes('/me/scans'))!).searchParams;
}

describe('scan history dates', () => {
  it('asks for the whole period up to today, not only its first day', async () => {
    const from = campusDate(Date.now() - 6 * DAY);
    const sent = await sentFor({ from });
    expect(sent.get('from')).toBe(from);
    expect(sent.get('to')).toBe(campusDate(Date.now()));
  });

  it('looks back 30 days when a screen sets no dates', async () => {
    const sent = await sentFor({ limit: 4 });
    expect(sent.get('from')).toBe(campusDate(Date.now() - 29 * DAY));
    expect(sent.get('to')).toBe(campusDate(Date.now()));
  });
});
