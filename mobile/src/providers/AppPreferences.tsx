import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, darkColors, colorBlindColors, colorBlindDarkColors } from '../theme/colors';
import { createTypography } from '../theme/typography';
import { translate, type Language } from '../i18n/messages';

type Preferences = { appearance: 'light' | 'dark'; colorBlind: boolean; language: Language; reminders: boolean };
const defaults: Preferences = { appearance: 'light', colorBlind: false, language: 'en', reminders: false };
const storageKey = 'chronos.preferences.v1';
const themes = {
  light: { colors, typography: createTypography(colors) },
  dark: { colors: darkColors, typography: createTypography(darkColors) },
  lightColorBlind: { colors: colorBlindColors, typography: createTypography(colorBlindColors) },
  darkColorBlind: { colors: colorBlindDarkColors, typography: createTypography(colorBlindDarkColors) },
};

function themeName({ appearance, colorBlind }: Pick<Preferences, 'appearance' | 'colorBlind'>) {
  return colorBlind ? (appearance === 'dark' ? 'darkColorBlind' : 'lightColorBlind') : appearance;
}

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
      const [saved] = await Promise.allSettled([AsyncStorage.getItem(storageKey)]);
      if (!active) return;
      if (saved.status === 'fulfilled' && saved.value) {
        try {
          const data: Partial<Preferences> | null = JSON.parse(saved.value);
          latest.current = {
            appearance: data?.appearance === 'dark' ? 'dark' : 'light',
            colorBlind: data?.colorBlind === true,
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
  return themes[themeName(usePreferences().preferences)];
}

export function themedStyles<T>(create: (colors: typeof themes.light.colors, typography: typeof themes.light.typography) => T) {
  const light = create(themes.light.colors, themes.light.typography);
  const dark = create(themes.dark.colors, themes.dark.typography);
  const lightColorBlind = create(themes.lightColorBlind.colors, themes.lightColorBlind.typography);
  const darkColorBlind = create(themes.darkColorBlind.colors, themes.darkColorBlind.typography);
  const styles = { light, dark, lightColorBlind, darkColorBlind };
  return function useStyles() {
    return styles[themeName(usePreferences().preferences)];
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
