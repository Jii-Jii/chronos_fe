import { useCallback, useEffect, useRef, useState } from 'react';
import type { Language } from '../i18n/messages';

type SpeechPackage = typeof import('expo-speech-recognition');

// The native module is missing in Expo Go (it needs a development build), and loading it there throws.
// Load it once here so the rest of the app keeps working without it.
let speech: SpeechPackage | null = null;
try {
  speech = require('expo-speech-recognition') as SpeechPackage;
} catch {
  speech = null;
}

function errorText(code: string) {
  switch (code) {
    case 'not-allowed':
      return 'Allow the microphone and speech recognition for Chronos in Settings to talk to Chronos AI.';
    case 'no-speech':
    case 'speech-timeout':
      return 'I didn’t catch that. Tap the mic and try again.';
    case 'network':
      return 'Speech recognition needs a connection. Try again.';
    case 'language-not-supported':
    case 'service-not-allowed':
      return 'Speech recognition isn’t available on this device.';
    case 'busy':
      return 'The microphone is busy. Try again in a moment.';
    default:
      return 'I couldn’t hear you. Try again.';
  }
}

/**
 * On-device speech to text. `start` listens until the user stops talking or calls `stop`,
 * then hands the final words to `onHeard`. `cancel` stops without sending.
 */
export function useSpeechToText(language: Language, onHeard: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState('');
  const heard = useRef('');
  const send = useRef(false);
  const failed = useRef(false);
  const onHeardRef = useRef(onHeard);
  onHeardRef.current = onHeard;

  useEffect(() => {
    if (!speech) return;
    const module = speech.ExpoSpeechRecognitionModule;
    const subscriptions = [
      module.addListener('start', () => setListening(true)),
      module.addListener('result', event => {
        const text = event.results[0]?.transcript ?? '';
        heard.current = text;
        setTranscript(text);
      }),
      module.addListener('nomatch', () => {
        failed.current = true;
        setError(errorText('no-speech'));
      }),
      module.addListener('error', event => {
        if (event.error === 'aborted') return;
        failed.current = true;
        setError(errorText(event.error));
      }),
      module.addListener('end', () => {
        setListening(false);
        const text = heard.current.trim();
        if (send.current && text) onHeardRef.current(text);
        else if (send.current && !failed.current) setError(errorText('no-speech'));
        send.current = false;
      }),
    ];
    return () => {
      subscriptions.forEach(subscription => subscription.remove());
      if (send.current) module.abort();
    };
  }, []);

  const start = useCallback(async () => {
    setError('');
    setTranscript('');
    heard.current = '';
    failed.current = false;
    if (!speech) {
      setError('Talking to Chronos AI needs the full app build. It doesn’t work in Expo Go.');
      return;
    }
    const module = speech.ExpoSpeechRecognitionModule;
    if (!module.isRecognitionAvailable()) {
      setError(errorText('service-not-allowed'));
      return;
    }
    const permission = await module.requestPermissionsAsync().catch(() => null);
    if (!permission?.granted) {
      setError(errorText('not-allowed'));
      return;
    }
    send.current = true;
    setListening(true);
    module.start({ lang: language === 'th' ? 'th-TH' : 'en-US', interimResults: true, continuous: false, addsPunctuation: true });
  }, [language]);

  const stop = useCallback(() => speech?.ExpoSpeechRecognitionModule.stop(), []);

  const cancel = useCallback(() => {
    send.current = false;
    setListening(false);
    speech?.ExpoSpeechRecognitionModule.abort();
  }, []);

  return { listening, transcript, error, clearError: () => setError(''), start, stop, cancel };
}
