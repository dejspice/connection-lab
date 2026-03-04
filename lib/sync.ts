import { db } from "./db";
import { createClient } from "./supabase/client";
import type { Entry, RepairChecklist, WeeklyReview } from "./types";

const CLOUD_TABLE = "entries";
const WEEKLY_TABLE = "weekly_reviews";

function entryToRow(e: Entry) {
  return {
    id: e.id,
    user_id: undefined as string | undefined,
    entry_date: e.entryDate,
    loneliness: e.loneliness,
    connection: e.connection,
    mood: e.mood,
    affection: e.affection,
    phone_free_minutes: e.phoneFreeMinutes,
    meaningful_talk_minutes: e.meaningfulTalkMinutes,
    partner_initiated: e.partnerInitiated,
    you_initiated: e.youInitiated,
    conflict_happened: e.conflictHappened,
    repaired_within_24h: e.repairedWithin24h,
    rituals_done: e.ritualsDone,
    notes: e.notes,
    note_trigger: e.noteTrigger || "",
    note_impact: e.noteImpact || "",
    note_request: e.noteRequest || "",
    note_freeform: e.noteFreeform || "",
    bids_observed: e.bidsObserved ?? 0,
    bids_turned_toward_pct: e.bidsTurnedTowardPct ?? 0,
    repair_checklist: e.repairChecklist || null,
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}

function rowToEntry(row: Record<string, unknown>): Entry {
  return {
    id: row.id as string,
    entryDate: row.entry_date as string,
    loneliness: row.loneliness as number,
    connection: row.connection as number,
    mood: row.mood as number,
    affection: row.affection as number,
    phoneFreeMinutes: row.phone_free_minutes as number,
    meaningfulTalkMinutes: row.meaningful_talk_minutes as number,
    partnerInitiated: row.partner_initiated as boolean,
    youInitiated: row.you_initiated as boolean,
    conflictHappened: row.conflict_happened as boolean,
    repairedWithin24h: row.repaired_within_24h as boolean,
    ritualsDone: (row.rituals_done as string[]) || [],
    notes: (row.notes as string) || "",
    noteTrigger: (row.note_trigger as string) || "",
    noteImpact: (row.note_impact as string) || "",
    noteRequest: (row.note_request as string) || "",
    noteFreeform: (row.note_freeform as string) || "",
    bidsObserved: (row.bids_observed as number) ?? 0,
    bidsTurnedTowardPct: (row.bids_turned_toward_pct as number) ?? 0,
    repairChecklist: (row.repair_checklist as RepairChecklist) || undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    syncStatus: "synced",
    lastSyncAt: new Date().toISOString(),
  };
}

function weeklyToRow(w: WeeklyReview) {
  return {
    id: w.id,
    user_id: undefined as string | undefined,
    week_start_date: w.weekStartDate,
    appreciations: w.appreciations,
    wins_summary: w.winsSummary,
    incident_trigger: w.incidentTrigger,
    incident_impact: w.incidentImpact,
    incident_request: w.incidentRequest,
    next_week_need: w.nextWeekNeed,
    created_at: w.createdAt,
    updated_at: w.updatedAt,
  };
}

function rowToWeekly(row: Record<string, unknown>): WeeklyReview {
  return {
    id: row.id as string,
    weekStartDate: row.week_start_date as string,
    appreciations: (row.appreciations as string[]) || [],
    winsSummary: (row.wins_summary as string) || "",
    incidentTrigger: (row.incident_trigger as string) || "",
    incidentImpact: (row.incident_impact as string) || "",
    incidentRequest: (row.incident_request as string) || "",
    nextWeekNeed: (row.next_week_need as string) || "",
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    syncStatus: "synced",
    lastSyncAt: new Date().toISOString(),
  };
}

export type SyncState = "offline" | "syncing" | "synced" | "error";

async function isOnline(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  return navigator.onLine;
}

export async function getSyncState(): Promise<SyncState> {
  if (!(await isOnline())) return "offline";
  return "synced";
}

export async function pullAndMerge(userId: string): Promise<void> {
  const supabase = createClient();

  const { data: rows, error } = await supabase
    .from(CLOUD_TABLE)
    .select("*")
    .eq("user_id", userId)
    .order("entry_date", { ascending: false });

  if (error) throw error;
  if (rows && rows.length > 0) {
    const cloudEntries = rows.map((row) =>
      rowToEntry(row as Record<string, unknown>)
    );
    for (const cloud of cloudEntries) {
      const local = await db.entries.get(cloud.id);
      if (!local) {
        await db.entries.put(cloud);
        continue;
      }
      if (local.deleted) continue;
      const cloudTime = new Date(cloud.updatedAt).getTime();
      const localTime = new Date(local.updatedAt).getTime();
      if (cloudTime >= localTime) {
        await db.entries.put(cloud);
      }
    }
  }

  const { data: weeklyRows, error: weeklyError } = await supabase
    .from(WEEKLY_TABLE)
    .select("*")
    .eq("user_id", userId)
    .order("week_start_date", { ascending: false });

  if (!weeklyError && weeklyRows && weeklyRows.length > 0) {
    const cloudWeeklies = weeklyRows.map((row) =>
      rowToWeekly(row as Record<string, unknown>)
    );
    for (const cloud of cloudWeeklies) {
      const local = await db.weeklyReviews.get(cloud.id);
      if (!local) {
        await db.weeklyReviews.put(cloud);
        continue;
      }
      const cloudTime = new Date(cloud.updatedAt).getTime();
      const localTime = new Date(local.updatedAt).getTime();
      if (cloudTime >= localTime) {
        await db.weeklyReviews.put(cloud);
      }
    }
  }
}

export async function pushPending(userId: string): Promise<{ pushed: number; errors: number }> {
  const allPending = await db.entries.where("syncStatus").equals("pending").toArray();
  const pending = allPending.filter((e) => !e.deleted);
  const allEntries = await db.entries.toArray();
  const toDelete = allEntries.filter((e) => e.deleted === true);

  const supabase = createClient();
  let pushed = 0;
  let errors = 0;
  const now = new Date().toISOString();

  for (const e of pending) {
    const row = entryToRow(e);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- omit user_id so we set it explicitly
    const { id, user_id: _uid, ...rest } = row;
    const { error } = await supabase.from(CLOUD_TABLE).upsert(
      {
        id,
        user_id: userId,
        ...rest,
        updated_at: e.updatedAt,
      },
      { onConflict: "user_id,entry_date" }
    );
    if (error) {
      errors++;
      await db.entries.update(e.id, { syncStatus: "error" as const });
      continue;
    }
    await db.entries.update(e.id, {
      syncStatus: "synced" as const,
      lastSyncAt: now,
    });
    pushed++;
  }

  for (const e of toDelete) {
    const { error } = await supabase
      .from(CLOUD_TABLE)
      .delete()
      .eq("id", e.id)
      .eq("user_id", userId);
    if (!error) await db.entries.delete(e.id);
    else errors++;
  }

  const pendingWeeklies = await db.weeklyReviews
    .where("syncStatus")
    .equals("pending")
    .toArray();

  for (const w of pendingWeeklies) {
    const row = weeklyToRow(w);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, user_id: _uid, ...rest } = row;
    const { error } = await supabase.from(WEEKLY_TABLE).upsert(
      {
        id,
        user_id: userId,
        ...rest,
        updated_at: w.updatedAt,
      },
      { onConflict: "user_id,week_start_date" }
    );
    if (error) {
      errors++;
      await db.weeklyReviews.update(w.id, { syncStatus: "error" as const });
      continue;
    }
    await db.weeklyReviews.update(w.id, {
      syncStatus: "synced" as const,
      lastSyncAt: now,
    });
    pushed++;
  }

  return { pushed, errors };
}

export async function runSync(userId: string): Promise<SyncState> {
  if (!(await isOnline())) return "offline";
  try {
    await pullAndMerge(userId);
    const { errors } = await pushPending(userId);
    return errors > 0 ? "error" : "synced";
  } catch {
    return "error";
  }
}
