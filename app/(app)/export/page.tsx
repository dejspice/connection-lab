"use client";

import { useState, useCallback } from "react";
import { db } from "@/lib/db";
import type { Entry } from "@/lib/types";

function escapeCsv(s: string): string {
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

const CSV_HEADERS = [
  "entryDate",
  "loneliness",
  "connection",
  "mood",
  "affection",
  "phoneFreeMinutes",
  "meaningfulTalkMinutes",
  "partnerInitiated",
  "youInitiated",
  "conflictHappened",
  "repairedWithin24h",
  "ritualsDone",
  "notes",
  "noteTrigger",
  "noteImpact",
  "noteRequest",
  "noteFreeform",
  "bidsObserved",
  "bidsTurnedTowardPct",
  "repairChecklist",
  "createdAt",
  "updatedAt",
];

export default function ExportPage() {
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<string | null>(null);

  const exportJson = useCallback(async () => {
    const entries = await db.entries.filter((e) => !e.deleted).toArray();
    const weeklyReviews = await db.weeklyReviews.toArray();
    const payload = { entries, weeklyReviews };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `connection-lab-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const exportCsv = useCallback(async () => {
    const entries = await db.entries.filter((e) => !e.deleted).toArray();
    const rows = entries.map((e) =>
      CSV_HEADERS.map((h) => {
        const v = (e as unknown as Record<string, unknown>)[h];
        if (h === "ritualsDone")
          return escapeCsv(Array.isArray(v) ? v.join(";") : "");
        if (h === "repairChecklist")
          return escapeCsv(v ? JSON.stringify(v) : "");
        return escapeCsv(String(v ?? ""));
      }).join(",")
    );
    const csv = [CSV_HEADERS.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `connection-lab-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImport = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      setImporting(true);
      setImportResult(null);
      try {
        const text = await file.text();
        const raw = JSON.parse(text);

        let data: Entry[];
        if (Array.isArray(raw)) {
          data = raw;
        } else if (raw.entries && Array.isArray(raw.entries)) {
          data = raw.entries;
          if (raw.weeklyReviews && Array.isArray(raw.weeklyReviews)) {
            for (const w of raw.weeklyReviews) {
              if (!w.id || !w.weekStartDate) continue;
              const existing = await db.weeklyReviews
                .where("weekStartDate")
                .equals(w.weekStartDate)
                .first();
              if (!existing) {
                await db.weeklyReviews.put({
                  ...w,
                  syncStatus: "pending",
                  lastSyncAt: null,
                });
              } else {
                const newer =
                  new Date(w.updatedAt || 0).getTime() >=
                  new Date(existing.updatedAt || 0).getTime();
                if (newer) {
                  await db.weeklyReviews.put({
                    ...w,
                    id: existing.id,
                    syncStatus: "pending",
                    lastSyncAt: null,
                  });
                }
              }
            }
          }
        } else {
          setImportResult("Invalid file: expected JSON array or {entries, weeklyReviews}.");
          return;
        }

        let merged = 0;
        let added = 0;
        for (const entry of data) {
          if (!entry.entryDate || !entry.id) continue;
          const existing = await db.entries
            .where("entryDate")
            .equals(entry.entryDate)
            .first();
          const toPut: Entry = {
            ...entry,
            noteTrigger: entry.noteTrigger ?? "",
            noteImpact: entry.noteImpact ?? "",
            noteRequest: entry.noteRequest ?? "",
            noteFreeform: entry.noteFreeform ?? "",
            bidsObserved: entry.bidsObserved ?? 0,
            bidsTurnedTowardPct: entry.bidsTurnedTowardPct ?? 0,
            repairChecklist: entry.repairChecklist ?? undefined,
            syncStatus: "pending" as const,
            lastSyncAt: null,
            deleted: false,
          };
          if (existing) {
            const newer =
              new Date(entry.updatedAt || 0).getTime() >=
              new Date(existing.updatedAt || 0).getTime();
            if (newer) {
              await db.entries.put({ ...toPut, id: existing.id });
              merged++;
            }
          } else {
            await db.entries.put(toPut);
            added++;
          }
        }
        setImportResult(`Imported: ${added} new, ${merged} updated.`);
      } catch (err) {
        setImportResult(
          err instanceof Error ? err.message : "Import failed."
        );
      } finally {
        setImporting(false);
      }
    };
    input.click();
  }, []);

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
      <h2 className="text-lg font-semibold text-foreground">Export</h2>
      <p className="text-xs text-foreground/60">
        Includes all entries and weekly reviews. New fields are preserved.
      </p>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={exportJson}
          className="w-full py-3 rounded-lg border border-border bg-background text-foreground font-medium hover:bg-foreground/10"
        >
          Export JSON
        </button>
        <button
          type="button"
          onClick={exportCsv}
          className="w-full py-3 rounded-lg border border-border bg-background text-foreground font-medium hover:bg-foreground/10"
        >
          Export CSV (entries only)
        </button>
      </div>

      <h2 className="text-lg font-semibold text-foreground pt-4">Import</h2>
      <p className="text-sm text-foreground/70">
        Import JSON. Entries are merged by date; newer updated_at wins.
      </p>
      <button
        type="button"
        onClick={handleImport}
        disabled={importing}
        className="w-full py-3 rounded-lg bg-foreground/10 text-foreground font-medium hover:bg-foreground/20 disabled:opacity-50"
      >
        {importing ? "Importing…" : "Import JSON"}
      </button>
      {importResult && (
        <p className="text-sm text-foreground/80">{importResult}</p>
      )}
    </div>
  );
}
