import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import { showToast } from '@/components/Toast';
import { DEFAULT_LANGUAGE, resources, type LanguageCode } from '@/i18n';
import Speech from '@/specs/NativeSpeech';

/** The keys of a text group, such as "help" with all its texts. */
type Group = keyof (typeof resources)['en']['translation'];

/**
 * Which voice fits a text. A text that is not translated yet is still English, and a Telugu voice
 * reading English words is hard to follow.
 */
export function voiceFor(language: LanguageCode, group: Group, key: string): string {
  const own = (resources[language].translation[group] as Record<string, unknown>)[key];
  const english = (resources[DEFAULT_LANGUAGE].translation[group] as Record<string, unknown>)[key];
  return `${own === english ? DEFAULT_LANGUAGE : language}-IN`;
}

/** Reads one text aloud. Stops when the farmer taps again, leaves the page or leaves the app. */
export function useSpeech() {
  const { t } = useTranslation();
  const [speaking, setSpeaking] = useState(false);
  /** Counts up with every start and stop, so an old text that ends does not touch the new one. */
  const turn = useRef(0);

  const stop = useCallback(() => {
    turn.current += 1;
    Speech?.stop();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    async (text: string, voice: string) => {
      if (!Speech) {
        showToast({ message: t('help.noVoice'), tone: 'danger' });
        return;
      }
      const mine = ++turn.current;
      setSpeaking(true);
      try {
        await Speech.speak(text, voice);
      } catch {
        if (mine === turn.current) showToast({ message: t('help.noVoice'), tone: 'danger' });
      }
      if (mine === turn.current) setSpeaking(false);
    },
    [t],
  );

  useEffect(() => {
    const app = AppState.addEventListener('change', s => {
      if (s !== 'active') stop();
    });
    return () => {
      app.remove();
      turn.current += 1;
      Speech?.stop();
    };
  }, [stop]);

  return { speaking, speak, stop };
}
