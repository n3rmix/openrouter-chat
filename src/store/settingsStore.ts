import { create } from 'zustand';
import { loadSession, saveSession } from '../utils/storage';

export type Theme = 'light' | 'dark';

interface PersistedSettings {
  theme: Theme;
  modelId: string | null;
  pinned: string[];
  temperature: number;
  topP: number;
  maxTokens: number | null;
  budget: number | null;
}

export interface SettingsState extends PersistedSettings {
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setModel: (modelId: string) => void;
  togglePinned: (modelId: string) => void;
  setTemperature: (value: number) => void;
  setTopP: (value: number) => void;
  setMaxTokens: (value: number | null) => void;
  setBudget: (value: number | null) => void;
  reset: () => void;
}

const STORAGE_KEY = 'orchat.settings';
const MAX_PINNED = 3;

function defaultTheme(): Theme {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function initial(): PersistedSettings {
  const stored = loadSession<Partial<PersistedSettings>>(STORAGE_KEY, {});
  return {
    theme: stored.theme === 'light' || stored.theme === 'dark' ? stored.theme : defaultTheme(),
    modelId: typeof stored.modelId === 'string' ? stored.modelId : null,
    pinned: Array.isArray(stored.pinned) ? stored.pinned.filter((id) => typeof id === 'string').slice(0, MAX_PINNED) : [],
    temperature: typeof stored.temperature === 'number' ? stored.temperature : 1,
    topP: typeof stored.topP === 'number' ? stored.topP : 1,
    maxTokens: typeof stored.maxTokens === 'number' ? stored.maxTokens : null,
    budget: typeof stored.budget === 'number' ? stored.budget : null,
  };
}

function persist(state: SettingsState): void {
  saveSession(STORAGE_KEY, {
    theme: state.theme,
    modelId: state.modelId,
    pinned: state.pinned,
    temperature: state.temperature,
    topP: state.topP,
    maxTokens: state.maxTokens,
    budget: state.budget,
  } satisfies PersistedSettings);
}

const defaults = initial();

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...defaults,
  setTheme: (theme) => {
    set({ theme });
    persist(get());
  },
  toggleTheme: () => {
    set({ theme: get().theme === 'dark' ? 'light' : 'dark' });
    persist(get());
  },
  setModel: (modelId) => {
    set({ modelId });
    persist(get());
  },
  togglePinned: (modelId) => {
    const pinned = get().pinned;
    const next = pinned.includes(modelId)
      ? pinned.filter((id) => id !== modelId)
      : [...pinned, modelId].slice(0, MAX_PINNED);
    set({ pinned: next });
    persist(get());
  },
  setTemperature: (value) => {
    set({ temperature: value });
    persist(get());
  },
  setTopP: (value) => {
    set({ topP: value });
    persist(get());
  },
  setMaxTokens: (value) => {
    set({ maxTokens: value });
    persist(get());
  },
  setBudget: (value) => {
    set({ budget: value });
    persist(get());
  },
  reset: () => {
    set({
      theme: defaultTheme(),
      modelId: null,
      pinned: [],
      temperature: 1,
      topP: 1,
      maxTokens: null,
      budget: null,
    });
    persist(get());
  },
}));

/** Apply the theme class to <html>. Called once from App. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}
