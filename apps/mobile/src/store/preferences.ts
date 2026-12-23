import { create } from 'zustand';

export type ThemeChoice = 'system' | 'light' | 'dark';

interface Preferences {
  theme: ThemeChoice;
  brightenQr: boolean;
  /** Staff: leave a granted result without a tap. */
  autoReturn: boolean;
  vibrate: boolean;
  /** Staff: the counter being worked, when assigned to several services. */
  counterServiceId: string | null;
}

interface PreferencesState extends Preferences {
  set: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
}

/** Display choices for this run of the app. Nothing here is sent anywhere or written to disk. */
export const usePreferences = create<PreferencesState>()((set) => ({
  theme: 'system',
  brightenQr: true,
  autoReturn: false,
  vibrate: true,
  counterServiceId: null,
  set: (key, value) => set({ [key]: value } as Partial<Preferences>),
}));
