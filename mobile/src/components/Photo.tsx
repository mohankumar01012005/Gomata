import { useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { isUploaded, remoteSource, usePhotoFiles } from '@/media/photos';

/** A photo of this farm: the file on this phone when there is one, otherwise from the server. */
export function Photo({ uri, style }: { uri: string; style: StyleProp<ImageStyle> }) {
  const file = usePhotoFiles(s => s.files[uri]);
  // Android may have cleaned up the file.
  const [gone, setGone] = useState<string | null>(null);
  const source = !isUploaded(uri)
    ? { uri }
    : file && gone !== file
    ? { uri: file }
    : remoteSource(uri);
  return (
    <Image
      source={source}
      style={style}
      resizeMethod="resize"
      onError={() => file && setGone(file)}
    />
  );
}
