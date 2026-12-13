import { create } from 'zustand';
import { newId } from '../utils/storage';

export type ToastKind = 'info' | 'success' | 'error';

export interface Toast {
  id: string;
  kind: ToastKind;
  title?: string;
  message: string;
}

interface ToastState {
  toasts: Toast[];
  push: (toast: Omit<Toast, 'id'>) => void;
  dismiss: (id: string) => void;
  clear: () => void;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (toast) => {
    const id = newId('toast');
    set({ toasts: [...get().toasts, { ...toast, id }].slice(-4) });
    const timer = setTimeout(() => {
      set({ toasts: get().toasts.filter((item) => item.id !== id) });
      timers.delete(id);
    }, toast.kind === 'error' ? 8000 : 4000);
    timers.set(id, timer);
  },
  dismiss: (id) => {
    const timer = timers.get(id);
    if (timer) clearTimeout(timer);
    timers.delete(id);
    set({ toasts: get().toasts.filter((item) => item.id !== id) });
  },
  clear: () => {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    set({ toasts: [] });
  },
}));

export function toast(kind: ToastKind, message: string, title?: string): void {
  useToastStore.getState().push({ kind, message, title });
}
