import { storedName } from '@/i18n/names';
import type { AnimalStatus, BreedingType, HealthType, Species } from '@/repositories/types';
import { api } from './client';

export type ListingType = 'general' | 'verified';
export type ListingStatus = 'active' | 'sold' | 'removed';

/** One animal in the list. The server works all of it out from the seller's records. */
export interface ListingCardData {
  id: string;
  species: Species;
  breed: string | null;
  price: number;
  /** Village */
  location: string | null;
  district: string | null;
  /** 'verified' only while the tick is really there. */
  listing_type: ListingType;
  status: ListingStatus;
  pregnant: boolean;
  milk_per_day: number | null;
  photo: string | null;
  near: 'village' | 'district' | null;
  mine: boolean;
  created_at: string;
}
export interface Listing extends ListingCardData {
  photos: string[];
  video: string | null;
  description: string | null;
  age_months: number | null;
  calvings: number | null;
  last_calving: string | null;
  seller_name: string;
  seller_phone: string | null;
  /** The records behind the tick. */
  proof: {
    average: number;
    /** Litres on each of the last 30 days, oldest first. */
    daily: number[];
    tracked_since: string | null;
    vaccinations: string[];
  } | null;
}
export interface ListingDetail extends Listing {
  chat_id: string | null;
  reported: boolean;
}
export interface MyListing extends Listing {
  animal_id: string | null;
  asked_type: ListingType;
  tick_lost: 'tracking' | 'records' | 'reports' | null;
  hidden: boolean;
  transfer: 'offered' | 'accepted' | 'declined' | null;
}

export type Sort = 'near' | 'new' | 'cheap' | 'costly';
export interface BrowseFilters {
  species: Species | null;
  breeds: string[];
  maxPrice: number | null;
  minMilk: number | null;
  pregnant: 'any' | 'yes' | 'no';
  verified: boolean;
  myDistrict: boolean;
  search: string;
  sort: Sort;
}
export interface BrowsePage {
  listings: ListingCardData[];
  total: number;
  next: number | null;
}

export interface NewListing {
  animal_id: string;
  listing_type: ListingType;
  price: number;
  location: string;
  district: string | null;
  description: string | null;
  phone: string | null;
  milk_per_day: number | null;
  photos: string[];
  video: string | null;
}

export interface Chat {
  id: string;
  as: 'buyer' | 'seller';
  person_name: string;
  listing: ListingCardData;
  last: string | null;
  unread: number;
}
/** A seller wants to hand us the record of the animal we bought. */
export interface Offer {
  id: string;
  price: number;
  seller_name: string;
  listing: ListingCardData;
}
export interface ChatList {
  chats: Chat[];
  offers: Offer[];
}
export interface Message {
  id: string;
  mine: boolean;
  text: string;
  created_at: string;
}

export interface AnimalRecord {
  transfer_id: string;
  price: number;
  sold_on: string;
  animal: {
    species: Species;
    name: string | null;
    breed: string | null;
    tag_no: string | null;
    birth_date: string | null;
    photo_url: string | null;
    status: AnimalStatus;
  };
  breeding: {
    id: string;
    type: BreedingType;
    date: string;
    bull_or_semen: string | null;
    result: string | null;
    expected_date: string | null;
  }[];
  health: {
    id: string;
    type: HealthType;
    name: string;
    date: string;
    next_due_date: string | null;
    withdrawal_until: string | null;
  }[];
}

export const REPORT_REASONS = ['wrongDetails', 'notReal', 'askedMoney', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Only what is really chosen goes into the address. */
export function browseParams(f: BrowseFilters, offset: number): Record<string, string> {
  return {
    sort: f.sort,
    offset: String(offset),
    ...(f.species && { species: f.species }),
    ...(f.breeds.length && { breeds: f.breeds.join(',') }),
    ...(f.maxPrice && { max_price: String(f.maxPrice) }),
    ...(f.minMilk && { min_milk: String(f.minMilk) }),
    ...(f.pregnant !== 'any' && { pregnant: String(f.pregnant === 'yes') }),
    ...(f.verified && { verified: 'true' }),
    ...(f.myDistrict && { my_district: 'true' }),
    ...(f.search.trim() && { q: storedName(f.search.trim()) }),
  };
}

export const fetchListings = async (f: BrowseFilters, offset: number): Promise<BrowsePage> =>
  (await api.get('/mandi/listings', { params: browseParams(f, offset) })).data;
export const fetchListing = async (id: string): Promise<ListingDetail> =>
  (await api.get(`/mandi/listings/${id}`)).data.listing;
export const fetchMine = async (): Promise<{ listings: MyListing[] }> =>
  (await api.get('/mandi/mine')).data;

export const saveListing = async (id: string, listing: NewListing): Promise<void> => {
  await api.put(`/mandi/listings/${id}`, listing);
};
export const setListingStatus = async (id: string, status: 'active' | 'removed'): Promise<void> => {
  await api.post(`/mandi/listings/${id}/status`, { status });
};
/** With a chat, the buyer in it may take over the animal's record. */
export const sellListing = async (
  id: string,
  sale: { price: number; chat_id: string | null },
): Promise<void> => {
  await api.post(`/mandi/listings/${id}/sold`, sale);
};
export const reportListing = async (id: string, reason: ReportReason): Promise<void> => {
  await api.post(`/mandi/listings/${id}/report`, { reason });
};

export const fetchChats = async (): Promise<ChatList> => (await api.get('/mandi/chats')).data;
/** Newest first. Also marks the chat as read. */
export const fetchMessages = async (chatId: string): Promise<{ messages: Message[] }> =>
  (await api.get(`/mandi/chats/${chatId}`)).data;
/** The first message about a listing opens the chat. Returns the chat. */
export const sendMessage = async (
  to: { chatId: string } | { listingId: string },
  message: { id: string; text: string },
): Promise<string> =>
  (
    await api.post(
      'chatId' in to
        ? `/mandi/chats/${to.chatId}/messages`
        : `/mandi/listings/${to.listingId}/messages`,
      message,
    )
  ).data.chat_id;

export const acceptRecord = async (transferId: string): Promise<AnimalRecord> =>
  (await api.post(`/mandi/transfers/${transferId}/accept`)).data.record;
export const declineRecord = async (transferId: string): Promise<void> => {
  await api.post(`/mandi/transfers/${transferId}/decline`);
};
