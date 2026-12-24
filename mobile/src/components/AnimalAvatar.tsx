import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Species } from '@/repositories/types';
import { colors, radius } from '@/theme';
import { Photo } from './Photo';
import { SpeciesIcon } from './SpeciesIcon';

/** Animal photo, or the species icon when there is no photo. */
export const AnimalAvatar = memo(function AnimalAvatarView({
  species,
  photo,
  size = 64,
}: {
  species: Species;
  photo?: string | null;
  size?: number;
}) {
  const box = { width: size, height: size };
  return (
    <View style={[styles.box, box]}>
      {photo ? (
        <Photo uri={photo} style={box} />
      ) : (
        <SpeciesIcon species={species} size={size * 0.72} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
