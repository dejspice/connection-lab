export type SyncStatus = "synced" | "pending" | "error";

export interface Entry {
  id: string;
  entryDate: string; // YYYY-MM-DD
  loneliness: number;
  connection: number;
  mood: number;
  affection: number;
  phoneFreeMinutes: number;
  meaningfulTalkMinutes: number;
  partnerInitiated: boolean;
  youInitiated: boolean;
  conflictHappened: boolean;
  repairedWithin24h: boolean;
  ritualsDone: string[];
  notes: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  syncStatus: SyncStatus;
  lastSyncAt: string | null; // ISO
  deleted?: boolean; // tombstone for offline delete
}

export const DEFAULT_RITUALS = [
  "phone_free_20",
  "tea_talk",
  "walk_20",
  "date_night",
  "couch_checkin",
] as const;

export type RitualKey = (typeof DEFAULT_RITUALS)[number];

export function createEmptyEntry(entryDate: string): Omit<Entry, "id" | "createdAt" | "updatedAt" | "syncStatus" | "lastSyncAt"> {
  return {
    entryDate,
    loneliness: 5,
    connection: 5,
    mood: 5,
    affection: 5,
    phoneFreeMinutes: 0,
    meaningfulTalkMinutes: 0,
    partnerInitiated: false,
    youInitiated: false,
    conflictHappened: false,
    repairedWithin24h: false,
    ritualsDone: [],
    notes: "",
  };
}
