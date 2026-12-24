/**
 * Mandi lives on the server, because it shows other people's animals. The last answer is kept
 * on the phone, so the lists still open without internet.
 */
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { apiErrorCode } from '@/api/client';
import {
  fetchChats,
  fetchListing,
  fetchListings,
  fetchMessages,
  fetchMine,
  type BrowseFilters,
} from '@/api/mandi';
import { queryClient } from '@/api/queryClient';
import { kvGet, kvSet } from '@/db/kv';
import { getAppState, useAppStore } from '@/store/appStore';
import { useConnection } from '@/store/connection';

export const NO_FILTERS: BrowseFilters = {
  species: null,
  breeds: [],
  maxPrice: null,
  minMilk: null,
  pregnant: 'any',
  verified: false,
  myDistrict: false,
  search: '',
  sort: 'near',
};
/** How many filters inside the filter sheet are on. */
export const filterCount = (f: BrowseFilters): number =>
  [f.breeds.length, f.maxPrice, f.minMilk, f.pregnant !== 'any', f.myDistrict].filter(Boolean)
    .length;

const CHATS_EVERY_MS = 60_000;
const MESSAGES_EVERY_MS = 5_000;

const who = () => {
  const { user, farm } = getAppState();
  return `${user?.id}.${farm?.id}`;
};

/** Asks the server; without internet gives the last answer, marked as old. */
export async function remembered<T extends object>(
  name: string,
  load: () => Promise<T>,
): Promise<T & { old?: boolean }> {
  const key = `mandi.${name}.${who()}`;
  try {
    const fresh = await load();
    if (!useConnection.getState().online) useConnection.setState({ online: true });
    await kvSet(key, JSON.stringify(fresh));
    return fresh;
  } catch (err) {
    if (apiErrorCode(err) !== 'network') throw err;
    useConnection.setState({ online: false });
    const saved = await kvGet(key);
    if (!saved) throw err;
    return { ...(JSON.parse(saved) as T), old: true };
  }
}

/** Part of every key, so another account on this phone never sees these. */
const useMe = () => useAppStore(s => `${s.user?.id}.${s.farm?.id}`);
/** Not in the development mode without a server: its login is not a real one. */
const useLoggedIn = () => useAppStore(s => !!s.token && s.token !== 'dev-offline');
const isPlain = (f: BrowseFilters) => JSON.stringify(f) === JSON.stringify(NO_FILTERS);

export function useListings(filters: BrowseFilters) {
  return useInfiniteQuery({
    queryKey: ['mandi', 'browse', useMe(), filters],
    queryFn: ({ pageParam }) =>
      pageParam === 0 && isPlain(filters)
        ? remembered('browse', () => fetchListings(filters, 0))
        : fetchListings(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: last => last.next,
    placeholderData: keepPreviousData,
    enabled: useLoggedIn(),
    retry: 1,
  });
}
export const useListing = (id: string | undefined) =>
  useQuery({
    queryKey: ['mandi', 'listing', useMe(), id],
    queryFn: () => remembered(`listing.${id}`, () => fetchListing(id!)),
    enabled: useLoggedIn() && !!id,
    staleTime: 0,
    // "Not found" is an answer, not a problem to try again.
    retry: (n, err) => n < 1 && apiErrorCode(err) !== 'not_found',
  });
export const useMyListings = () =>
  useQuery({
    queryKey: ['mandi', 'mine', useMe()],
    queryFn: () => remembered('mine', fetchMine),
    enabled: useLoggedIn(),
    staleTime: 0,
    retry: 1,
  });
export const useChats = () =>
  useQuery({
    queryKey: ['mandi', 'chats', useMe()],
    queryFn: () => remembered('chats', fetchChats),
    enabled: useLoggedIn(),
    refetchInterval: CHATS_EVERY_MS,
    staleTime: 0,
    retry: 1,
  });
export const useMessages = (chatId: string | undefined) =>
  useQuery({
    queryKey: ['mandi', 'messages', useMe(), chatId],
    queryFn: () => remembered(`chat.${chatId}`, () => fetchMessages(chatId!)),
    enabled: useLoggedIn() && !!chatId,
    refetchInterval: MESSAGES_EVERY_MS,
    staleTime: 0,
    retry: 1,
  });

/** New messages and records waiting for us. */
export const useWaiting = (): number => {
  const { data } = useChats();
  return data ? data.chats.reduce((n, c) => n + c.unread, 0) + data.offers.length : 0;
};

export const refreshMandi = (): Promise<void> =>
  queryClient.invalidateQueries({ queryKey: ['mandi'] });
export const refreshChats = (): Promise<void> =>
  queryClient.invalidateQueries({ queryKey: ['mandi', 'chats'] });
