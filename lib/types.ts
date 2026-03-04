export type SyncStatus = "synced" | "pending" | "error";

export interface RepairChecklist {
  feelings: boolean;
  realities: boolean;
  triggers: boolean;
  responsibility: boolean;
  plan: boolean;
}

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
  noteTrigger?: string;
  noteImpact?: string;
  noteRequest?: string;
  noteFreeform?: string;
  bidsObserved?: number;
  bidsTurnedTowardPct?: number;
  repairChecklist?: RepairChecklist;
}

export interface WeeklyReview {
  id: string;
  weekStartDate: string; // YYYY-MM-DD (Monday of that week)
  appreciations: string[];
  winsSummary: string;
  incidentTrigger: string;
  incidentImpact: string;
  incidentRequest: string;
  nextWeekNeed: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
  lastSyncAt: string | null;
}

export const DEFAULT_RITUALS = [
  "parting_checkin",
  "reunion_kiss",
  "stress_conversation",
  "appreciation",
  "physical_affection",
  "weekly_date",
  "state_of_union",
] as const;

export type RitualKey = (typeof DEFAULT_RITUALS)[number];

export const RITUAL_LABELS: Record<string, string> = {
  parting_checkin: "Parting check-in",
  reunion_kiss: "Reunion / 6-second kiss",
  stress_conversation: "Stress-reducing conversation",
  appreciation: "Appreciation",
  physical_affection: "Physical affection",
  weekly_date: "Weekly date",
  state_of_union: "State of the Union",
  phone_free_20: "Phone-free 20 min",
  tea_talk: "Tea talk",
  walk_20: "Walk 20 min",
  date_night: "Date night",
  couch_checkin: "Couch check-in",
};

export const EMPTY_REPAIR_CHECKLIST: RepairChecklist = {
  feelings: false,
  realities: false,
  triggers: false,
  responsibility: false,
  plan: false,
};

export function createEmptyEntry(
  entryDate: string
): Omit<Entry, "id" | "createdAt" | "updatedAt" | "syncStatus" | "lastSyncAt"> {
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
    noteTrigger: "",
    noteImpact: "",
    noteRequest: "",
    noteFreeform: "",
    bidsObserved: 0,
    bidsTurnedTowardPct: 0,
    repairChecklist: { ...EMPTY_REPAIR_CHECKLIST },
  };
}

export const SLIDER_RUBRICS: Record<
  string,
  {
    label: string;
    inverse: boolean;
    tip: string;
    ranges: { range: string; description: string }[];
  }
> = {
  loneliness: {
    label: "Loneliness",
    inverse: true,
    tip: "10 = highly lonely · 1 = secure and connected",
    ranges: [
      { range: "1–3", description: "Feeling secure, connected, at ease in the relationship" },
      { range: "4–6", description: "Some distance or mild loneliness; could use more closeness" },
      { range: "7–8", description: "Noticeably lonely; longing for connection that isn't there" },
      { range: "9–10", description: "Deeply isolated; strong ache for closeness or being seen" },
    ],
  },
  connection: {
    label: "Connection",
    inverse: false,
    tip: "10 = deeply connected · 1 = disconnected",
    ranges: [
      { range: "1–3", description: "Disconnected — felt like roommates or strangers" },
      { range: "4–6", description: "Some moments of connection, but inconsistent" },
      { range: "7–8", description: "Felt close, engaged, and present together" },
      { range: "9–10", description: "Deeply attuned; strong sense of 'us' throughout the day" },
    ],
  },
  mood: {
    label: "Mood",
    inverse: false,
    tip: "10 = joyful · 1 = very low",
    ranges: [
      { range: "1–3", description: "Low, heavy, or struggling emotionally" },
      { range: "4–6", description: "Mixed or neutral; some ups and downs" },
      { range: "7–8", description: "Good, hopeful, relatively light" },
      { range: "9–10", description: "Joyful, content, fully at ease" },
    ],
  },
  affection: {
    label: "Affection",
    inverse: false,
    tip: "10 = abundant warmth · 1 = little closeness",
    ranges: [
      { range: "1–3", description: "Little to no warmth or physical closeness" },
      { range: "4–6", description: "Some warmth — occasional gestures or brief touch" },
      { range: "7–8", description: "Regular warmth and comfortable closeness" },
      { range: "9–10", description: "Abundant affection; deep physical and emotional comfort" },
    ],
  },
};

export const ABSOLUTE_TERMS_REGEX = /\b(always|never|every\s+time|constantly)\b/i;
