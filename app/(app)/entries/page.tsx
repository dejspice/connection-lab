"use client";

import { useState, useEffect, useCallback } from "react";
import { db } from "@/lib/db";
import type { Entry } from "@/lib/types";
import Link from "next/link";

function groupByWeek(
  entries: Entry[]
): { weekStart: string; entries: Entry[] }[] {
  const map = new Map<string, Entry[]>();
  for (const e of entries) {
    const d = new Date(e.entryDate);
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    const key = start.toISOString().slice(0, 10);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(e);
  }
  return Array.from(map.entries())
    .map(([weekStart, entries]) => ({
      weekStart,
      entries: entries.sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    }))
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

function hasStructuredNotes(e: Entry): boolean {
  return !!(e.noteTrigger || e.noteImpact || e.noteRequest);
}

function NotePreview({ entry }: { entry: Entry }) {
  if (hasStructuredNotes(entry)) {
    return (
      <div className="text-sm text-foreground/70 mt-1 space-y-0.5">
        {entry.noteTrigger && (
          <p className="line-clamp-1">
            <span className="text-foreground/50">T:</span> {entry.noteTrigger}
          </p>
        )}
        {entry.noteImpact && (
          <p className="line-clamp-1">
            <span className="text-foreground/50">I:</span> {entry.noteImpact}
          </p>
        )}
        {entry.noteRequest && (
          <p className="line-clamp-1">
            <span className="text-foreground/50">R:</span> {entry.noteRequest}
          </p>
        )}
      </div>
    );
  }
  if (entry.notes) {
    return (
      <p className="text-sm text-foreground/80 mt-1 line-clamp-2">
        {entry.notes}
      </p>
    );
  }
  return null;
}

export default function EntriesPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    db.entries
      .orderBy("entryDate")
      .reverse()
      .filter((e) => !e.deleted)
      .toArray()
      .then(setEntries);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = search.trim()
    ? entries.filter((e) => {
        const q = search.toLowerCase().trim();
        return (
          e.notes.toLowerCase().includes(q) ||
          (e.noteTrigger ?? "").toLowerCase().includes(q) ||
          (e.noteImpact ?? "").toLowerCase().includes(q) ||
          (e.noteRequest ?? "").toLowerCase().includes(q) ||
          (e.noteFreeform ?? "").toLowerCase().includes(q)
        );
      })
    : entries;
  const groups = groupByWeek(filtered);

  async function handleDelete(e: React.MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm("Delete this entry?")) return;
    const entry = await db.entries.get(id);
    if (!entry) return;
    const online = typeof navigator !== "undefined" && navigator.onLine;
    if (online) {
      await db.entries.delete(id);
    } else {
      await db.entries.update(id, {
        deleted: true,
        syncStatus: "pending" as const,
      });
    }
    load();
  }

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Moments &amp; trendline
        </h2>
        <p className="text-xs text-foreground/60 mt-0.5">
          Each entry is a snapshot — look for patterns, not proof.
        </p>
      </div>

      <div>
        <label htmlFor="search" className="sr-only">
          Search notes
        </label>
        <input
          id="search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search notes…"
          className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
        />
      </div>

      <div className="space-y-6">
        {groups.map(({ weekStart, entries: weekEntries }) => (
          <section key={weekStart}>
            <h2 className="text-sm font-medium text-foreground/70 mb-2">
              Week of {weekStart}
            </h2>
            <ul className="space-y-2">
              {weekEntries.map((entry) => (
                <li key={entry.id}>
                  <Link
                    href={`/log?date=${entry.entryDate}`}
                    className="block p-3 rounded-lg border border-border bg-foreground/5 hover:bg-foreground/10"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground">
                          {entry.entryDate}
                        </p>
                        <p className="text-sm text-foreground/70">
                          C: {entry.connection} · L: {entry.loneliness} · M:{" "}
                          {entry.mood}
                        </p>
                        <NotePreview entry={entry} />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, entry.id)}
                        className="text-red-600 dark:text-red-400 text-sm px-2 py-1 rounded hover:bg-red-500/10 shrink-0"
                        aria-label="Delete entry"
                      >
                        Delete
                      </button>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {filtered.length === 0 && (
        <p className="text-center text-foreground/70 py-8">
          {search.trim()
            ? "No entries match your search."
            : "No entries yet."}
        </p>
      )}
    </div>
  );
}
