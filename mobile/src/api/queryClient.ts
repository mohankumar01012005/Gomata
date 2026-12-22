import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Rural networks are flaky: retry a little, then rely on local SQLite data.
      retry: 2,
      staleTime: 60_000,
      networkMode: 'offlineFirst',
    },
    mutations: { retry: 0, networkMode: 'offlineFirst' },
  },
});
