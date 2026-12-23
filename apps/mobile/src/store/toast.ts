import { create } from 'zustand';

interface ToastState {
  message: string | null;
  /** Changes with every toast, so the same text twice still restarts the timer. */
  id: number;
  show: (message: string) => void;
  hide: () => void;
}

export const useToastStore = create<ToastState>()((set) => ({
  message: null,
  id: 0,
  show: (message) => set((state) => ({ message, id: state.id + 1 })),
  hide: () => set({ message: null }),
}));

export const showToast = (message: string) => useToastStore.getState().show(message);
