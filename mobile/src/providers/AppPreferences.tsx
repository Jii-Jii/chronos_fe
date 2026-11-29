import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, darkColors } from '../theme/colors';
import { createTypography } from '../theme/typography';
import { translate, type Language } from '../i18n/messages';
import { authService } from '../services/authService';

type Preferences = { appearance: 'light' | 'dark'; language: Language; reminders: boolean };
const defaults: Preferences = { appearance: 'light', language: 'en', reminders: false };
const storageKey = 'chronos.preferences.v1';
const themes = {
  light: { colors, typography: createTypography(colors) },
  dark: { colors: darkColors, typography: createTypography(darkColors) },
};

type PreferencesContextValue = {
  preferences: Preferences;
  setPreferences: (patch: Partial<Preferences>) => void;
  storageError: boolean;
};
const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function AppPreferences({ children }: { children: ReactNode }) {
  const [preferences, setState] = useState(defaults);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const latest = useRef(defaults);
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    async function restore() {
      const [saved] = await Promise.allSettled([AsyncStorage.getItem(storageKey), authService.restoreProfile()]);
      if (!active) return;
      if (saved.status === 'fulfilled' && saved.value) {
        try {
          const data: Partial<Preferences> | null = JSON.parse(saved.value);
          latest.current = {
            appearance: data?.appearance === 'dark' ? 'dark' : 'light',
            language: data?.language === 'th' ? 'th' : 'en',
            reminders: data?.reminders === true,
          };
          setState(latest.current);
        } catch {
          setStorageError(true);
        }
      } else if (saved.status === 'rejected') {
        setStorageError(true);
      }
      setReady(true);
    }
    void restore();
    return () => { active = false; };
  }, []);

  function setPreferences(patch: Partial<Preferences>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setState(next);
    writes.current = writes.current.then(async () => {
      try {
        await AsyncStorage.setItem(storageKey, JSON.stringify(next));
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    });
  }

  if (!ready) return null;
  return <PreferencesContext.Provider value={{ preferences, setPreferences, storageError }}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const value = useContext(PreferencesContext);
  if (!value) throw new Error('AppPreferences provider is missing.');
  return value;
}

export function useTheme() {
  return themes[usePreferences().preferences.appearance];
}

export function themedStyles<T>(create: (colors: typeof themes.light.colors, typography: typeof themes.light.typography) => T) {
  const light = create(themes.light.colors, themes.light.typography);
  const dark = create(themes.dark.colors, themes.dark.typography);
  return function useStyles() {
    return usePreferences().preferences.appearance === 'dark' ? dark : light;
  };
}

export function useTranslation() {
  const { preferences: { language } } = usePreferences();
  return {
    language,
    locale: language === 'th' ? 'th-TH-u-ca-gregory' : 'en',
    t: (message: string, values?: Record<string, string | number>) => translate(language, message, values),
  };
}
