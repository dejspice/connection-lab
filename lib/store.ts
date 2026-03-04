import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_RITUALS } from "./types";

type SyncStatus = "offline" | "syncing" | "synced" | "error";

interface AppState {
  syncStatus: SyncStatus;
  setSyncStatus: (s: SyncStatus) => void;
  rituals: string[];
  setRituals: (r: string[]) => void;
  passcodeEnabled: boolean;
  passcodeHash: string | null;
  setPasscode: (enabled: boolean, hash: string | null) => void;
  isUnlocked: boolean;
  setUnlocked: (u: boolean) => void;
  baselineStart: string | null;
  baselineEnd: string | null;
  setBaseline: (start: string, end: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      syncStatus: "offline",
      setSyncStatus: (syncStatus) => set({ syncStatus }),
      rituals: [...DEFAULT_RITUALS],
      setRituals: (rituals) => set({ rituals }),
      passcodeEnabled: false,
      passcodeHash: null,
      setPasscode: (passcodeEnabled, passcodeHash) =>
        set({ passcodeEnabled, passcodeHash }),
      isUnlocked: true,
      setUnlocked: (isUnlocked) => set({ isUnlocked }),
      baselineStart: null,
      baselineEnd: null,
      setBaseline: (baselineStart, baselineEnd) =>
        set({ baselineStart, baselineEnd }),
    }),
    { name: "connection-lab-settings" }
  )
);
