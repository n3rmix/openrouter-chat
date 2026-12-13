import { create } from 'zustand';
import { getModels } from '../api/openrouter';
import type { Model } from '../api/types';
import { errorText } from '../utils/errors';
import { getKey } from './keyVault';

export type ModelsStatus = 'idle' | 'loading' | 'ready' | 'error';

interface ModelsState {
  models: Model[];
  status: ModelsStatus;
  error: string | null;
  source: 'user' | 'public' | null;
  load: (options?: { force?: boolean }) => Promise<void>;
  reset: () => void;
}

export const useModelsStore = create<ModelsState>((set, get) => ({
  models: [],
  status: 'idle',
  error: null,
  source: null,
  load: async (options = {}) => {
    const current = get().status;
    if (!options.force && (current === 'loading' || current === 'ready')) return;
    set({ status: 'loading', error: null });
    try {
      const result = await getModels(getKey());
      const sorted = [...result.models].sort((a, b) => a.name.localeCompare(b.name));
      set({ models: sorted, status: 'ready', source: result.source });
    } catch (error) {
      set({ status: 'error', error: errorText(error) });
    }
  },
  reset: () => set({ models: [], status: 'idle', error: null, source: null }),
}));

export function findModel(models: Model[], id: string | null): Model | undefined {
  if (!id) return undefined;
  return models.find((model) => model.id === id);
}

export function modelLabel(models: Model[], id: string | null): string {
  return findModel(models, id)?.name ?? id ?? 'No model';
}
