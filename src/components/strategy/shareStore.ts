import { create } from 'zustand';

export type ShareTab = 'import' | 'share' | 'ai';

interface ShareState {
  open: boolean;
  tab: ShareTab;
  /** Import text: prefilled when a "#strategy=" link was opened. */
  text: string;
  fromLink: boolean;
  show: (tab?: ShareTab, text?: string, fromLink?: boolean) => void;
  setTab: (tab: ShareTab) => void;
  setText: (text: string) => void;
  close: () => void;
}

/** The Import / share window (not persisted). */
export const useStrategyShare = create<ShareState>((set) => ({
  open: false,
  tab: 'import',
  text: '',
  fromLink: false,
  show: (tab = 'import', text, fromLink = false) => set((s) => ({ open: true, tab, text: text ?? s.text, fromLink })),
  setTab: (tab) => set({ tab }),
  setText: (text) => set({ text, fromLink: false }),
  close: () => set({ open: false, fromLink: false }),
}));
