import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import Speech from '@/specs/NativeSpeech';

/** "te" -> "te-IN": the Indian voice of the language of the app. */
export const voiceOf = (language: string): string => `${language}-IN`;

/** Reads one text aloud. Stops when the farmer taps again, leaves the page or leaves the app. */
export function useSpeech() {
  const { t, i18n } = useTranslation();
  const [speaking, setSpeaking] = useState(false);
  /** Counts up with every start and stop, so an old text that ends does not touch the new one. */
  const turn = useRef(0);
  const busy = useRef(false);

  const set = useCallback((on: boolean) => {
    busy.current = on;
    setSpeaking(on);
  }, []);

  /** Only stops our own text: another button on the page may be reading. */
  const stop = useCallback(() => {
    turn.current += 1;
    if (!busy.current) return;
    Speech?.stop();
    set(false);
  }, [set]);

  const speak = useCallback(
    async (text: string) => {
      if (!Speech) {
        showToast({ message: t('help.noVoice'), tone: 'danger' });
        return;
      }
      const mine = ++turn.current;
      set(true);
      try {
        await Speech.speak(text, voiceOf(i18n.language));
      } catch {
        if (mine === turn.current) showToast({ message: t('help.noVoice'), tone: 'danger' });
      }
      if (mine === turn.current) set(false);
    },
    [t, i18n, set],
  );

  useEffect(() => {
    const app = AppState.addEventListener('change', s => {
      if (s !== 'active') stop();
    });
    return () => {
      app.remove();
      stop();
    };
  }, [stop]);

  return { speaking, speak, stop };
}

/** Writes down what the farmer says. null when nothing was said. */
export function useDictation() {
  const { t, i18n } = useTranslation();
  return useCallback(
    async (prompt: string): Promise<string | null> => {
      try {
        if (!Speech) throw new Error('no_dictation');
        Speech.stop();
        return (await Speech.dictate(voiceOf(i18n.language), prompt))?.trim() || null;
      } catch {
        showToast({ message: t('common.speakNone'), tone: 'danger' });
        return null;
      }
    },
    [t, i18n],
  );
}
