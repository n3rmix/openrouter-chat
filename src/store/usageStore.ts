import { create } from 'zustand';
import { getCredits, getKey, OpenRouterError } from '../api/openrouter';
import type { CreditsInfo, OpenRouterKeyInfo } from '../api/types';
import { errorText } from '../utils/errors';
import { getKey as readKey } from './keyVault';

interface UsageState {
  keyInfo: OpenRouterKeyInfo | null;
  keyError: string | null;
  credits: CreditsInfo | null;
  creditsUnavailable: boolean;
  creditsError: string | null;
  loading: boolean;
  lastUpdated: number | null;
  refresh: () => Promise<void>;
  reset: () => void;
}

export const useUsageStore = create<UsageState>((set) => ({
  keyInfo: null,
  keyError: null,
  credits: null,
  creditsUnavailable: false,
  creditsError: null,
  loading: false,
  lastUpdated: null,

  refresh: async () => {
    if (!readKeySafely()) return;
    set({ loading: true, keyError: null });
    const key = readKey();
    try {
      const info = await getKey(key);
      set({ keyInfo: info });
    } catch (error) {
      set({ keyError: errorText(error) });
    }

    try {
      const credits = await getCredits(key);
      set({ credits, creditsUnavailable: false, creditsError: null });
    } catch (error) {
      if (error instanceof OpenRouterError && (error.status === 403 || error.status === 401)) {
        set({
          credits: null,
          creditsUnavailable: true,
          creditsError:
            'Credit totals need a management key. Your key still shows usage and limits above.',
        });
      } else {
        set({ credits: null, creditsUnavailable: true, creditsError: errorText(error) });
      }
    }
    set({ loading: false, lastUpdated: Date.now() });
  },

  reset: () =>
    set({
      keyInfo: null,
      keyError: null,
      credits: null,
      creditsUnavailable: false,
      creditsError: null,
      loading: false,
      lastUpdated: null,
    }),
}));

function readKeySafely(): boolean {
  try {
    readKey();
    return true;
  } catch {
    return false;
  }
}
