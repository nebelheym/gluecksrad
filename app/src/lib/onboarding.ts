import { create } from 'zustand';

/** Set once the first-visit wizard was finished or skipped; nothing else is stored about it. */
export const ONBOARDED_KEY = 'startklar_onboarded';

export function isOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) !== null;
  } catch {
    return true; // storage unavailable: never nag
  }
}

export function markOnboarded() {
  try {
    localStorage.setItem(ONBOARDED_KEY, '1');
  } catch {
    // storage unavailable: the wizard may show again next visit
  }
}

/** Whether the "?" tour is open (opened from the header, the wizard or the footer). */
export const useTour = create<{ open: boolean; setOpen: (o: boolean) => void }>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
