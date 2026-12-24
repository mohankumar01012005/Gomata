import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/** The voice that is already on the phone (SpeechModule.kt). Works without internet. */
export interface Spec extends TurboModule {
  /** Ends when the text was read or stopped. Fails with `no_voice` when the language is missing. */
  speak(text: string, language: string): Promise<void>;
  stop(): void;
  /** Opens the speech window of the phone. null when the farmer closed it. */
  dictate(language: string, prompt: string): Promise<string | null>;
}

/** null where it does not exist: iOS and tests. */
export default TurboModuleRegistry.get<Spec>('Speech');
