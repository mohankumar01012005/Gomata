import { apiErrorCode } from '@/api/client';
import { saveListing, type NewListing } from '@/api/mandi';
import { isUploaded, PhotoGone, uploadPhoto } from '@/media/photos';
import { getAppState } from '@/store/appStore';
import { runSync } from '@/sync/run';

export interface Uploading {
  done: number;
  total: number;
  /** 0 to 1, over all files. */
  part: number;
}

/**
 * Posts a listing. First the farm's records go to the server, because it checks the animal
 * there; then the photos and the video; then the listing. Files that were sent before are not
 * sent again, so after a lost connection "Post" goes on where it stopped.
 */
export async function postListing(
  id: string,
  listing: NewListing,
  onProgress: (p: Uploading) => void,
): Promise<void> {
  if (!(await runSync())) throw new PostError('network');
  const farm = getAppState().farm;
  if (!farm) throw new PostError('no_farm');
  const files = [
    ...listing.photos.map(uri => ({ uri, video: false })),
    ...(listing.video ? [{ uri: listing.video, video: true }] : []),
  ];
  const todo = files.filter(f => !isUploaded(f.uri));
  const sent = new Map<string, string>();
  const tell = (part: number) =>
    onProgress({ done: sent.size, total: todo.length, part: (sent.size + part) / todo.length });
  try {
    for (const { uri, video } of todo) {
      const known = uploaded.get(`${farm.id}:${uri}`);
      if (!known) tell(0);
      const stored = known ?? (await uploadPhoto(farm.id, uri, { video, onProgress: tell }));
      uploaded.set(`${farm.id}:${uri}`, stored);
      sent.set(uri, stored);
      tell(0);
    }
    const final = (uri: string) => sent.get(uri) ?? uri;
    await saveListing(id, {
      ...listing,
      photos: listing.photos.map(final),
      video: listing.video && final(listing.video),
    });
  } catch (err) {
    throw toPostError(err);
  }
}

const uploaded = new Map<string, string>();

export class PostError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function toPostError(err: unknown): PostError {
  if (err instanceof PhotoGone) return new PostError('photo_gone');
  const upload = err instanceof Error && /^upload_(\w+)$/.exec(err.message)?.[1];
  if (upload) {
    if (upload === '413') return new PostError('too_large');
    return new PostError(upload === 'failed' || upload === 'timeout' ? 'network' : 'unknown');
  }
  return new PostError(apiErrorCode(err));
}
