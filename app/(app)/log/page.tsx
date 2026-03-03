"use client";

import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { db } from "@/lib/db";
import { useAppStore } from "@/lib/store";
import type { Entry } from "@/lib/types";
import { createEmptyEntry } from "@/lib/types";
import { v4 as uuidv4 } from "uuid";

const SLIDER_MAX = 10;
const NOTES_MAX = 500;

function formatDateForInput(d: Date) {
  return d.toISOString().slice(0, 10);
}

function parseDateParam(s: string | null): string | null {
  if (!s) return null;
  const match = /^\d{4}-\d{2}-\d{2}$/.exec(s);
  return match ? s : null;
}

function LogPageContent() {
  const searchParams = useSearchParams();
  const dateParam = useMemo(() => parseDateParam(searchParams.get("date")), [searchParams]);
  const [date, setDate] = useState(() => dateParam || formatDateForInput(new Date()));
  const [entry, setEntry] = useState<Entry | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const rituals = useAppStore((s) => s.rituals);

  const loadEntry = useCallback(async (entryDate: string) => {
    const list = await db.entries
      .where("entryDate")
      .equals(entryDate)
      .filter((e) => !e.deleted)
      .toArray();
    const existing = list[0] ?? null;
    if (existing) {
      setEntry(existing);
    } else {
      const now = new Date().toISOString();
      const empty = createEmptyEntry(entryDate);
      setEntry({
        ...empty,
        id: uuidv4(),
        createdAt: now,
        updatedAt: now,
        syncStatus: "synced",
        lastSyncAt: null,
      });
    }
  }, []);

  useEffect(() => {
    if (dateParam) setDate(dateParam);
  }, [dateParam]);

  useEffect(() => {
    loadEntry(date);
  }, [date, loadEntry]);

  async function handleSave() {
    if (!entry) return;
    setSaving(true);
    setSaved(false);
    const now = new Date().toISOString();
    const toSave: Entry = {
      ...entry,
      updatedAt: now,
      syncStatus: "pending",
      lastSyncAt: null,
      notes: entry.notes.slice(0, NOTES_MAX),
    };
    await db.entries.put(toSave);
    setEntry(toSave);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!entry) {
    return (
      <div className="p-4 flex items-center justify-center min-h-[200px]">
        <p className="text-foreground/70">Loading…</p>
      </div>
    );
  }

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <div>
        <label htmlFor="entry-date" className="block text-sm font-medium text-foreground mb-1">
          Date
        </label>
        <input
          id="entry-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
        />
      </div>

      {[
        { key: "loneliness", label: "Loneliness", value: entry.loneliness },
        { key: "connection", label: "Connection", value: entry.connection },
        { key: "mood", label: "Mood", value: entry.mood },
        { key: "affection", label: "Affection", value: entry.affection },
      ].map(({ key, label, value }) => (
        <div key={key}>
          <div className="flex justify-between text-sm">
            <span className="text-foreground">{label}</span>
            <span className="text-foreground/70">{value}</span>
          </div>
          <input
            type="range"
            min={1}
            max={SLIDER_MAX}
            value={value}
            onChange={(e) =>
              setEntry((prev) => prev && { ...prev, [key]: Number(e.target.value) })
            }
            className="w-full h-10 accent-blue-600"
          />
        </div>
      ))}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">
            Phone-free (min)
          </label>
          <input
            type="number"
            min={0}
            max={240}
            value={entry.phoneFreeMinutes}
            onChange={(e) =>
              setEntry((prev) =>
                prev && { ...prev, phoneFreeMinutes: Math.min(240, Math.max(0, Number(e.target.value) || 0)) }
              )
            }
            className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-foreground mb-1">
            Meaningful talk (min)
          </label>
          <input
            type="number"
            min={0}
            max={240}
            value={entry.meaningfulTalkMinutes}
            onChange={(e) =>
              setEntry((prev) =>
                prev && {
                  ...prev,
                  meaningfulTalkMinutes: Math.min(240, Math.max(0, Number(e.target.value) || 0)),
                }
              )
            }
            className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={entry.partnerInitiated}
            onChange={(e) =>
              setEntry((prev) => prev && { ...prev, partnerInitiated: e.target.checked })
            }
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">Partner initiated</span>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={entry.youInitiated}
            onChange={(e) =>
              setEntry((prev) => prev && { ...prev, youInitiated: e.target.checked })
            }
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">You initiated</span>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={entry.conflictHappened}
            onChange={(e) =>
              setEntry((prev) => prev && { ...prev, conflictHappened: e.target.checked })
            }
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">Conflict</span>
        </label>
        {entry.conflictHappened && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={entry.repairedWithin24h}
              onChange={(e) =>
                setEntry((prev) => prev && { ...prev, repairedWithin24h: e.target.checked })
              }
              className="rounded border-border"
            />
            <span className="text-sm text-foreground">Repaired within 24h</span>
          </label>
        )}
      </div>

      <div>
        <span className="block text-sm font-medium text-foreground mb-1">Rituals</span>
        <div className="flex flex-wrap gap-2">
          {rituals.map((r) => {
            const selected = entry.ritualsDone.includes(r);
            return (
              <button
                key={r}
                type="button"
                onClick={() =>
                  setEntry((prev) =>
                    prev
                      ? {
                          ...prev,
                          ritualsDone: selected
                            ? prev.ritualsDone.filter((x) => x !== r)
                            : [...prev.ritualsDone, r],
                        }
                      : prev
                  )
                }
                className={`px-3 py-1.5 rounded-full text-sm ${
                  selected
                    ? "bg-blue-600 text-white"
                    : "bg-foreground/10 text-foreground"
                }`}
              >
                {r.replace(/_/g, " ")}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex justify-between text-sm mb-1">
          <label htmlFor="notes" className="text-foreground">Notes</label>
          <span className="text-foreground/70">{entry.notes.length}/{NOTES_MAX}</span>
        </div>
        <textarea
          id="notes"
          value={entry.notes}
          onChange={(e) =>
            setEntry((prev) =>
              prev && { ...prev, notes: e.target.value.slice(0, NOTES_MAX) }
            )
          }
          rows={3}
          className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground resize-none"
          placeholder="Optional notes…"
        />
      </div>

      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="w-full py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : saved ? "Saved" : "Save"}
      </button>
    </div>
  );
}

export default function LogPage() {
  return (
    <Suspense fallback={<div className="p-4 flex items-center justify-center min-h-[200px]"><p className="text-foreground/70">Loading…</p></div>}>
      <LogPageContent />
    </Suspense>
  );
}
