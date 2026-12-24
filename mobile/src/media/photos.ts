/**
 * Photos and videos. A new one is a file on this phone (file://...). Sync uploads it and the row
 * then holds "media:<farm>/<id>.jpg", which works on every phone of the family.
 */
import { v5 as uuidv5 } from 'uuid';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { config } from '@/config';
import { getAppState } from '@/store/appStore';
import { kvStorage } from '@/store/kvStorage';

const PREFIX = 'media:';
const NAMES = '9c0f2f0e-6a51-4a0c-8f43-1d7f6c2b5e90';
const TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
} as const;
type Ext = keyof typeof TYPES;
const UPLOAD_TIMEOUT_MS = 120_000;
/** A minute of video on slow village internet. */
const VIDEO_TIMEOUT_MS = 15 * 60_000;
/** The server takes no bigger ones. */
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
type OnProgress = (part: number) => void;

/** Uploaded photos that are still on this phone, so they also show without internet. */
export const usePhotoFiles = create<{ files: Record<string, string> }>()(
  persist(() => ({ files: {} }), {
    name: 'photo-files',
    storage: createJSONStorage(() => kvStorage),
    skipHydration: true,
  }),
);

export const isUploaded = (uri: string): boolean => uri.startsWith(PREFIX);
export const localFile = (uri: string): string | undefined => usePhotoFiles.getState().files[uri];

const urlOf = (key: string) => `${config.apiBaseUrl}/media/${key}`;

/** What <Image> needs for a photo on the server. */
export const remoteSource = (uri: string) => ({
  uri: urlOf(uri.slice(PREFIX.length)),
  headers: { Authorization: `Bearer ${getAppState().token ?? ''}` },
});

/** The file is gone from this phone (Android clears old temporary files). */
export class PhotoGone extends Error {}

function send(key: string, ext: Ext, uri: string, onProgress?: OnProgress): Promise<number> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', urlOf(key));
    xhr.timeout = ext === 'mp4' ? VIDEO_TIMEOUT_MS : UPLOAD_TIMEOUT_MS;
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = e => {
        if (e.lengthComputable && e.total) onProgress(e.loaded / e.total);
      };
    }
    xhr.setRequestHeader('Content-Type', TYPES[ext]);
    xhr.setRequestHeader('Authorization', `Bearer ${getAppState().token ?? ''}`);
    xhr.onload = () => resolve(xhr.status);
    xhr.ontimeout = () => reject(new Error('upload_timeout'));
    xhr.onerror = () =>
      reject(
        /retrieve file/i.test(xhr.responseText) ? new PhotoGone(uri) : new Error('upload_failed'),
      );
    // React Native streams the file itself; it is never loaded into JavaScript.
    xhr.send({ uri } as unknown as string);
  });
}

/** Uploads one file and returns the value to store in the row. */
export async function uploadPhoto(
  farmId: string,
  uri: string,
  { video, onProgress }: { video?: boolean; onProgress?: OnProgress } = {},
): Promise<string> {
  const guess = /\.(\w+)$/.exec(uri)?.[1]?.toLowerCase();
  const first: Ext = guess && guess in TYPES ? (guess as Ext) : 'jpg';
  // Same file, same name: sending it again after a lost answer makes no second copy.
  const id = uuidv5(uri, NAMES);
  for (const ext of video ? (['mp4'] as const) : new Set<Ext>([first, 'jpg', 'png', 'webp'])) {
    const key = `${farmId}/${id}.${ext}`;
    const status = await send(key, ext, uri, onProgress);
    if (status === 415) continue; // the file is not what its name says
    if (status !== 201) throw new Error(`upload_${status}`);
    const stored = PREFIX + key;
    usePhotoFiles.setState(s => ({ files: { ...s.files, [stored]: uri } }));
    return stored;
  }
  throw new Error('upload_415');
}
