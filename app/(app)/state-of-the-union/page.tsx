"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { db } from "@/lib/db";
import type { Entry, WeeklyReview } from "@/lib/types";
import { v4 as uuidv4 } from "uuid";

function getMonday(d: Date): Date {
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(d);
  monday.setDate(diff);
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function computeAvg(entries: Entry[], field: keyof Entry): number {
  if (entries.length === 0) return 0;
  const sum = entries.reduce(
    (s, e) => s + Number((e as unknown as Record<string, unknown>)[field] ?? 0),
    0
  );
  return Math.round((sum / entries.length) * 10) / 10;
}

export default function StateOfTheUnionPage() {
  const [weekStart, setWeekStart] = useState(() =>
    formatDate(getMonday(new Date()))
  );
  const [review, setReview] = useState<WeeklyReview | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [weekEntries, setWeekEntries] = useState<Entry[]>([]);
  const [priorWeekEntries, setPriorWeekEntries] = useState<Entry[]>([]);

  const loadReview = useCallback(async (ws: string) => {
    const list = await db.weeklyReviews
      .where("weekStartDate")
      .equals(ws)
      .toArray();
    const existing = list[0] ?? null;
    if (existing) {
      setReview(existing);
    } else {
      const now = new Date().toISOString();
      setReview({
        id: uuidv4(),
        weekStartDate: ws,
        appreciations: ["", "", "", "", ""],
        winsSummary: "",
        incidentTrigger: "",
        incidentImpact: "",
        incidentRequest: "",
        nextWeekNeed: "",
        createdAt: now,
        updatedAt: now,
        syncStatus: "pending",
        lastSyncAt: null,
      });
    }
  }, []);

  const loadEntries = useCallback(async (ws: string) => {
    const weekEnd = new Date(ws);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const endStr = formatDate(weekEnd);

    const priorStart = new Date(ws);
    priorStart.setDate(priorStart.getDate() - 7);
    const priorStartStr = formatDate(priorStart);

    const all = await db.entries
      .where("entryDate")
      .aboveOrEqual(priorStartStr)
      .filter((e) => !e.deleted)
      .toArray();

    setWeekEntries(
      all.filter((e) => e.entryDate >= ws && e.entryDate <= endStr)
    );
    setPriorWeekEntries(
      all.filter((e) => e.entryDate >= priorStartStr && e.entryDate < ws)
    );
  }, []);

  useEffect(() => {
    loadReview(weekStart);
    loadEntries(weekStart);
  }, [weekStart, loadReview, loadEntries]);

  const wins = useMemo(() => {
    if (weekEntries.length === 0 && priorWeekEntries.length === 0)
      return "No data yet for this week.";

    const parts: string[] = [];
    const connThis = computeAvg(weekEntries, "connection");
    const connPrior = computeAvg(priorWeekEntries, "connection");
    if (connThis > connPrior && priorWeekEntries.length > 0) {
      parts.push(
        `Connection improved (${connPrior} → ${connThis})`
      );
    }

    const loneThis = computeAvg(weekEntries, "loneliness");
    const lonePrior = computeAvg(priorWeekEntries, "loneliness");
    if (loneThis < lonePrior && priorWeekEntries.length > 0) {
      parts.push(
        `Loneliness decreased (${lonePrior} → ${loneThis})`
      );
    }

    const phoneFree = weekEntries.filter(
      (e) => e.phoneFreeMinutes >= 20
    ).length;
    if (phoneFree > 0) {
      parts.push(
        `${phoneFree} day${phoneFree > 1 ? "s" : ""} with 20+ phone-free minutes`
      );
    }

    const bidsHigh = weekEntries.filter(
      (e) => (e.bidsTurnedTowardPct ?? 0) >= 75
    ).length;
    if (bidsHigh > 0) {
      parts.push(
        `${bidsHigh} day${bidsHigh > 1 ? "s" : ""} with ≥75% turning toward`
      );
    }

    return parts.length > 0
      ? parts.join(". ") + "."
      : "Keep logging — wins will appear as trends develop.";
  }, [weekEntries, priorWeekEntries]);

  useEffect(() => {
    if (review && !review.winsSummary && wins !== review.winsSummary) {
      setReview((prev) => (prev ? { ...prev, winsSummary: wins } : prev));
    }
  }, [wins, review]);

  function changeWeek(delta: number) {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + delta * 7);
    setWeekStart(formatDate(d));
  }

  async function handleSave() {
    if (!review) return;
    setSaving(true);
    setSaved(false);
    const now = new Date().toISOString();
    const toSave: WeeklyReview = {
      ...review,
      updatedAt: now,
      syncStatus: "pending",
      lastSyncAt: null,
    };
    await db.weeklyReviews.put(toSave);
    setReview(toSave);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!review) {
    return (
      <div className="p-4 flex items-center justify-center min-h-[200px]">
        <p className="text-foreground/70">Loading…</p>
      </div>
    );
  }

  const weekEndDate = new Date(weekStart);
  weekEndDate.setDate(weekEndDate.getDate() + 6);

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6 pb-28">
      {/* Week selector */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => changeWeek(-1)}
          className="px-3 py-2 rounded-lg bg-foreground/10 text-foreground text-sm"
        >
          ← Prev
        </button>
        <div className="text-center">
          <h2 className="text-base font-semibold text-foreground">
            State of the Union
          </h2>
          <p className="text-xs text-foreground/60">
            {weekStart} — {formatDate(weekEndDate)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => changeWeek(1)}
          className="px-3 py-2 rounded-lg bg-foreground/10 text-foreground text-sm"
        >
          Next →
        </button>
      </div>

      <p className="text-xs text-foreground/60 bg-foreground/5 rounded-lg px-3 py-2">
        A private weekly check-in to reflect on us — what went right,
        what needs attention, and how we can support each other.
      </p>

      {/* 1. Appreciations */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          1. Appreciations
        </h3>
        <p className="text-xs text-foreground/60">
          Five things you noticed and valued this week. Small things count.
        </p>
        {review.appreciations.map((a, i) => (
          <input
            key={i}
            type="text"
            value={a}
            onChange={(e) => {
              const next = [...review.appreciations];
              next[i] = e.target.value;
              setReview((prev) =>
                prev ? { ...prev, appreciations: next } : prev
              );
            }}
            placeholder={`Appreciation ${i + 1}`}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm"
          />
        ))}
      </section>

      {/* 2. What went right */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          2. What went right
        </h3>
        <div className="p-3 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800">
          <p className="text-sm text-green-800 dark:text-green-300">
            {review.winsSummary || wins}
          </p>
        </div>
        <textarea
          value={review.winsSummary}
          onChange={(e) =>
            setReview((prev) =>
              prev ? { ...prev, winsSummary: e.target.value } : prev
            )
          }
          rows={2}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
          placeholder="Add your own observations…"
        />
      </section>

      {/* 3. One incident to process */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          3. One incident to process
        </h3>
        <p className="text-xs text-foreground/60">
          If something happened that needs attention, describe it without
          blame — using the Trigger → Impact → Request format.
        </p>
        <div>
          <label className="block text-xs text-foreground/70 mb-0.5">
            Trigger (facts)
          </label>
          <textarea
            value={review.incidentTrigger}
            onChange={(e) =>
              setReview((prev) =>
                prev
                  ? { ...prev, incidentTrigger: e.target.value.slice(0, 300) }
                  : prev
              )
            }
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
            placeholder="What happened? (one factual moment)"
          />
        </div>
        <div>
          <label className="block text-xs text-foreground/70 mb-0.5">
            Impact (I felt…)
          </label>
          <textarea
            value={review.incidentImpact}
            onChange={(e) =>
              setReview((prev) =>
                prev
                  ? { ...prev, incidentImpact: e.target.value.slice(0, 300) }
                  : prev
              )
            }
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
            placeholder="How did it land?"
          />
        </div>
        <div>
          <label className="block text-xs text-foreground/70 mb-0.5">
            Request (positive need)
          </label>
          <textarea
            value={review.incidentRequest}
            onChange={(e) =>
              setReview((prev) =>
                prev
                  ? { ...prev, incidentRequest: e.target.value.slice(0, 300) }
                  : prev
              )
            }
            rows={2}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
            placeholder="What would help?"
          />
        </div>
      </section>

      {/* 4. Need for next week */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          4. Need for next week
        </h3>
        <p className="text-xs text-foreground/60">
          An attachment-style request: &ldquo;What can I do to help you feel
          loved / safe / connected?&rdquo;
        </p>
        <textarea
          value={review.nextWeekNeed}
          onChange={(e) =>
            setReview((prev) =>
              prev
                ? { ...prev, nextWeekNeed: e.target.value.slice(0, 500) }
                : prev
            )
          }
          rows={3}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
          placeholder="What would help us feel closer next week?"
        />
      </section>

      {/* Save */}
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="w-full py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : saved ? "Saved" : "Save weekly review"}
      </button>

      {/* Previous reviews */}
      <PreviousReviews currentWeek={weekStart} />
    </div>
  );
}

function PreviousReviews({ currentWeek }: { currentWeek: string }) {
  const [reviews, setReviews] = useState<WeeklyReview[]>([]);
  const [showPrevious, setShowPrevious] = useState(false);

  useEffect(() => {
    if (!showPrevious) return;
    db.weeklyReviews
      .orderBy("weekStartDate")
      .reverse()
      .filter((r) => r.weekStartDate !== currentWeek)
      .limit(10)
      .toArray()
      .then(setReviews);
  }, [showPrevious, currentWeek]);

  if (!showPrevious) {
    return (
      <button
        type="button"
        onClick={() => setShowPrevious(true)}
        className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
      >
        Show previous reviews
      </button>
    );
  }

  if (reviews.length === 0) {
    return (
      <p className="text-xs text-foreground/60">No previous reviews yet.</p>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold text-foreground">
        Previous reviews
      </h3>
      {reviews.map((r) => (
        <div
          key={r.id}
          className="p-3 rounded-lg border border-border bg-foreground/5 space-y-1"
        >
          <p className="text-sm font-medium text-foreground">
            Week of {r.weekStartDate}
          </p>
          {r.appreciations.filter(Boolean).length > 0 && (
            <div>
              <p className="text-xs text-foreground/60">Appreciations:</p>
              <ul className="text-xs text-foreground/80 list-disc list-inside">
                {r.appreciations.filter(Boolean).map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          )}
          {r.nextWeekNeed && (
            <p className="text-xs text-foreground/70">
              <span className="text-foreground/50">Need:</span>{" "}
              {r.nextWeekNeed}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
