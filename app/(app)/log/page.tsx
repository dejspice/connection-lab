"use client";

import { useState, useEffect, useCallback, useMemo, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { db } from "@/lib/db";
import { useAppStore } from "@/lib/store";
import type { Entry, RepairChecklist } from "@/lib/types";
import {
  createEmptyEntry,
  SLIDER_RUBRICS,
  RITUAL_LABELS,
  ABSOLUTE_TERMS_REGEX,
  EMPTY_REPAIR_CHECKLIST,
} from "@/lib/types";
import { v4 as uuidv4 } from "uuid";

const SLIDER_MAX = 10;
const FIELD_MAX = 180;
const FREEFORM_MAX = 500;
const BIDS_PCT_OPTIONS = [0, 25, 50, 75, 100];

function formatDateForInput(d: Date) {
  return d.toISOString().slice(0, 10);
}

function parseDateParam(s: string | null): string | null {
  if (!s) return null;
  const match = /^\d{4}-\d{2}-\d{2}$/.exec(s);
  return match ? s : null;
}

function hasAbsoluteTerms(text: string): boolean {
  return ABSOLUTE_TERMS_REGEX.test(text);
}

function checkedCount(cl: RepairChecklist): number {
  return [cl.feelings, cl.realities, cl.triggers, cl.responsibility, cl.plan].filter(Boolean).length;
}

function BottomSheet({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div className="absolute inset-0 bg-black/30" />
      <div
        className="absolute bottom-0 left-0 right-0 max-h-[70vh] bg-background rounded-t-2xl p-5 pb-8 overflow-y-auto safe-area-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-foreground/20 mx-auto mb-4" />
        {children}
      </div>
    </div>
  );
}

function LogPageContent() {
  const searchParams = useSearchParams();
  const dateParam = useMemo(
    () => parseDateParam(searchParams.get("date")),
    [searchParams]
  );
  const [date, setDate] = useState(
    () => dateParam || formatDateForInput(new Date())
  );
  const [entry, setEntry] = useState<Entry | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const rituals = useAppStore((s) => s.rituals);
  const [rubricKey, setRubricKey] = useState<string | null>(null);
  const [showRepairHelper, setShowRepairHelper] = useState(false);
  const [showBidsHelper, setShowBidsHelper] = useState(false);
  const [showFreeform, setShowFreeform] = useState(false);
  const [absoluteWarn, setAbsoluteWarn] = useState(false);

  const loadEntry = useCallback(async (entryDate: string) => {
    const list = await db.entries
      .where("entryDate")
      .equals(entryDate)
      .filter((e) => !e.deleted)
      .toArray();
    const existing = list[0] ?? null;
    if (existing) {
      setEntry({
        ...existing,
        noteTrigger: existing.noteTrigger ?? "",
        noteImpact: existing.noteImpact ?? "",
        noteRequest: existing.noteRequest ?? "",
        noteFreeform: existing.noteFreeform ?? "",
        bidsObserved: existing.bidsObserved ?? 0,
        bidsTurnedTowardPct: existing.bidsTurnedTowardPct ?? 0,
        repairChecklist: existing.repairChecklist ?? { ...EMPTY_REPAIR_CHECKLIST },
      });
      if (existing.noteFreeform) setShowFreeform(true);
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

  useEffect(() => {
    if (!entry) return;
    const fields = [entry.noteTrigger, entry.noteImpact, entry.noteRequest, entry.noteFreeform];
    setAbsoluteWarn(fields.some((f) => f && hasAbsoluteTerms(f)));
  }, [entry?.noteTrigger, entry?.noteImpact, entry?.noteRequest, entry?.noteFreeform, entry]);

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

  const repairChecklist = entry.repairChecklist ?? { ...EMPTY_REPAIR_CHECKLIST };
  const repairCount = checkedCount(repairChecklist);
  const showRepairNudge =
    entry.conflictHappened &&
    entry.repairedWithin24h &&
    repairCount < 2;

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6 pb-28">
      {/* Date */}
      <div>
        <label
          htmlFor="entry-date"
          className="block text-sm font-medium text-foreground mb-1"
        >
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

      {/* Primary emotion tip */}
      <p className="text-xs text-foreground/60 bg-foreground/5 rounded-lg px-3 py-2">
        Tip: Log your primary emotion (e.g. lonely, hurt, scared) rather than a secondary one (e.g. anger).
      </p>

      {/* Sliders with rubric info icons */}
      {(["loneliness", "connection", "mood", "affection"] as const).map((key) => {
        const rubric = SLIDER_RUBRICS[key];
        const value = entry[key] as number;
        return (
          <div key={key}>
            <div className="flex justify-between text-sm items-center">
              <span className="text-foreground flex items-center gap-1.5">
                {rubric.label}
                <button
                  type="button"
                  onClick={() => setRubricKey(key)}
                  className="w-5 h-5 rounded-full bg-foreground/10 text-foreground/60 text-xs flex items-center justify-center hover:bg-foreground/20"
                  aria-label={`What does ${value} mean for ${rubric.label}?`}
                >
                  ?
                </button>
              </span>
              <span className="text-foreground/70">{value}</span>
            </div>
            <p className="text-[11px] text-foreground/50 mb-1">{rubric.tip}</p>
            <input
              type="range"
              min={1}
              max={SLIDER_MAX}
              value={value}
              onChange={(e) =>
                setEntry(
                  (prev) =>
                    prev && { ...prev, [key]: Number(e.target.value) }
                )
              }
              className="w-full h-10 accent-blue-600"
            />
          </div>
        );
      })}

      {/* Minutes */}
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
              setEntry(
                (prev) =>
                  prev && {
                    ...prev,
                    phoneFreeMinutes: Math.min(
                      240,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  }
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
              setEntry(
                (prev) =>
                  prev && {
                    ...prev,
                    meaningfulTalkMinutes: Math.min(
                      240,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  }
              )
            }
            className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
          />
        </div>
      </div>

      {/* Bids & Turning Toward */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-foreground">
            Bids for Connection
          </span>
          <button
            type="button"
            onClick={() => setShowBidsHelper(true)}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            What are bids?
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={entry.partnerInitiated}
              onChange={(e) =>
                setEntry(
                  (prev) =>
                    prev && { ...prev, partnerInitiated: e.target.checked }
                )
              }
              className="rounded border-border"
            />
            <span className="text-sm text-foreground">Partner made a bid</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={entry.youInitiated}
              onChange={(e) =>
                setEntry(
                  (prev) =>
                    prev && { ...prev, youInitiated: e.target.checked }
                )
              }
              className="rounded border-border"
            />
            <span className="text-sm text-foreground">I made a bid</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-foreground/70 mb-1">
              Bids I noticed (estimate)
            </label>
            <input
              type="number"
              min={0}
              max={10}
              value={entry.bidsObserved ?? 0}
              onChange={(e) =>
                setEntry(
                  (prev) =>
                    prev && {
                      ...prev,
                      bidsObserved: Math.min(
                        10,
                        Math.max(0, Number(e.target.value) || 0)
                      ),
                    }
                )
              }
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-foreground/70 mb-1">
              Turned toward (%)
            </label>
            <div className="flex gap-1">
              {BIDS_PCT_OPTIONS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() =>
                    setEntry(
                      (prev) =>
                        prev && { ...prev, bidsTurnedTowardPct: pct }
                    )
                  }
                  className={`flex-1 py-2 rounded text-xs font-medium ${
                    (entry.bidsTurnedTowardPct ?? 0) === pct
                      ? "bg-blue-600 text-white"
                      : "bg-foreground/10 text-foreground"
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Conflict & Repair */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={entry.conflictHappened}
              onChange={(e) =>
                setEntry(
                  (prev) =>
                    prev && {
                      ...prev,
                      conflictHappened: e.target.checked,
                      repairedWithin24h: e.target.checked
                        ? prev.repairedWithin24h
                        : false,
                    }
                )
              }
              className="rounded border-border"
            />
            <span className="text-sm text-foreground">Conflict</span>
          </label>
          {entry.conflictHappened && (
            <>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={entry.repairedWithin24h}
                  onChange={(e) =>
                    setEntry(
                      (prev) =>
                        prev && {
                          ...prev,
                          repairedWithin24h: e.target.checked,
                        }
                    )
                  }
                  className="rounded border-border"
                />
                <span className="text-sm text-foreground">
                  Repaired within 24h
                </span>
              </label>
              <button
                type="button"
                onClick={() => setShowRepairHelper(true)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline ml-auto"
              >
                Repair helper
              </button>
            </>
          )}
        </div>

        {showRepairNudge && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2">
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Repair tends to stick better when you cover feelings +
              responsibility at minimum. Consider using the repair helper.
            </p>
          </div>
        )}
      </div>

      {/* Rituals */}
      <div>
        <span className="block text-sm font-medium text-foreground mb-1">
          Rituals of Connection
        </span>
        <div className="flex flex-wrap gap-2">
          {rituals.map((r) => {
            const selected = entry.ritualsDone.includes(r);
            const label = RITUAL_LABELS[r] || r.replace(/_/g, " ");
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
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Structured Notes: Trigger → Impact → Request */}
      <div className="space-y-4">
        <h3 className="text-sm font-medium text-foreground">
          Reflection (optional)
        </h3>

        {absoluteWarn && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2">
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Try a single factual moment, not a pattern claim.
              &ldquo;Always&rdquo; and &ldquo;never&rdquo; can drift into
              scorekeeping.
            </p>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-foreground mb-0.5">
            Trigger <span className="text-foreground/50">(facts only)</span>
          </label>
          <p className="text-[11px] text-foreground/50 mb-1">
            e.g. &ldquo;After dinner, we sat on our phones for 30 minutes.&rdquo;
          </p>
          <textarea
            value={entry.noteTrigger ?? ""}
            onChange={(e) =>
              setEntry(
                (prev) =>
                  prev && {
                    ...prev,
                    noteTrigger: e.target.value.slice(0, FIELD_MAX),
                  }
              )
            }
            rows={2}
            maxLength={FIELD_MAX}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
            placeholder="What happened? (one factual moment)"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-0.5">
            Impact{" "}
            <span className="text-foreground/50">(I felt… primary emotion)</span>
          </label>
          <p className="text-[11px] text-foreground/50 mb-1">
            e.g. &ldquo;I felt lonely and a bit unseen.&rdquo;
          </p>
          <textarea
            value={entry.noteImpact ?? ""}
            onChange={(e) =>
              setEntry(
                (prev) =>
                  prev && {
                    ...prev,
                    noteImpact: e.target.value.slice(0, FIELD_MAX),
                  }
              )
            }
            rows={2}
            maxLength={FIELD_MAX}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
            placeholder="How did it land? (primary feeling)"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-foreground mb-0.5">
            Request{" "}
            <span className="text-foreground/50">(specific positive need)</span>
          </label>
          <p className="text-[11px] text-foreground/50 mb-1">
            e.g. &ldquo;Could we try 20 min phone-free after dinner?&rdquo;
          </p>
          <textarea
            value={entry.noteRequest ?? ""}
            onChange={(e) =>
              setEntry(
                (prev) =>
                  prev && {
                    ...prev,
                    noteRequest: e.target.value.slice(0, FIELD_MAX),
                  }
              )
            }
            rows={2}
            maxLength={FIELD_MAX}
            className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
            placeholder="What would help? (positive, specific)"
          />
        </div>

        {!showFreeform ? (
          <button
            type="button"
            onClick={() => setShowFreeform(true)}
            className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
          >
            + Add more context
          </button>
        ) : (
          <div>
            <div className="flex justify-between text-xs mb-0.5">
              <label className="font-medium text-foreground">
                Additional context
              </label>
              <span className="text-foreground/50">
                {(entry.noteFreeform ?? "").length}/{FREEFORM_MAX}
              </span>
            </div>
            <textarea
              value={entry.noteFreeform ?? ""}
              onChange={(e) =>
                setEntry(
                  (prev) =>
                    prev && {
                      ...prev,
                      noteFreeform: e.target.value.slice(0, FREEFORM_MAX),
                    }
                )
              }
              rows={3}
              maxLength={FREEFORM_MAX}
              className="w-full px-3 py-2 rounded-lg border border-border bg-background text-foreground resize-none text-sm"
              placeholder="Any additional context…"
            />
          </div>
        )}
      </div>

      {/* Save */}
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="w-full py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? "Saving…" : saved ? "Saved" : "Save"}
      </button>

      {/* Rubric Bottom Sheet */}
      <BottomSheet open={!!rubricKey} onClose={() => setRubricKey(null)}>
        {rubricKey && SLIDER_RUBRICS[rubricKey] && (
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-foreground">
              What does my {SLIDER_RUBRICS[rubricKey].label.toLowerCase()} score
              mean?
            </h3>
            <p className="text-xs text-foreground/60">
              {SLIDER_RUBRICS[rubricKey].tip}
            </p>
            <div className="space-y-2">
              {SLIDER_RUBRICS[rubricKey].ranges.map((r) => (
                <div
                  key={r.range}
                  className="p-3 rounded-lg bg-foreground/5 border border-border"
                >
                  <span className="text-sm font-medium text-foreground">
                    {r.range}
                  </span>
                  <p className="text-sm text-foreground/70 mt-0.5">
                    {r.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Bids Helper Bottom Sheet */}
      <BottomSheet open={showBidsHelper} onClose={() => setShowBidsHelper(false)}>
        <div className="space-y-3">
          <h3 className="text-base font-semibold text-foreground">
            Bids for Connection
          </h3>
          <p className="text-sm text-foreground/70">
            A &ldquo;bid&rdquo; is any attempt to connect — a question, a
            touch, a look, sharing something interesting. We all make them
            constantly.
          </p>
          <div className="space-y-2">
            <div className="p-3 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800">
              <p className="text-sm font-medium text-green-800 dark:text-green-300">
                Turn toward
              </p>
              <p className="text-sm text-green-700 dark:text-green-400">
                Notice and respond with engagement. &ldquo;Oh, tell me
                more!&rdquo;
              </p>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                Turn away
              </p>
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Miss or ignore the bid. Often unintentional —
                distracted, busy.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
              <p className="text-sm font-medium text-red-800 dark:text-red-300">
                Turn against
              </p>
              <p className="text-sm text-red-700 dark:text-red-400">
                Respond with hostility or dismissal. &ldquo;Not now&rdquo;
                or irritation.
              </p>
            </div>
          </div>
          <p className="text-xs text-foreground/60">
            This tracks your own awareness of bids — not a judgment of your
            partner. The goal is noticing more, not keeping score.
          </p>
        </div>
      </BottomSheet>

      {/* Repair Helper Bottom Sheet */}
      <BottomSheet
        open={showRepairHelper}
        onClose={() => setShowRepairHelper(false)}
      >
        <div className="space-y-4">
          <h3 className="text-base font-semibold text-foreground">
            Repair Conversation Guide
          </h3>
          <p className="text-sm text-foreground/70">
            When conflict happens, these five steps help both people feel heard
            and move forward together.
          </p>

          {(
            [
              {
                key: "feelings" as const,
                label: "1. Feelings",
                desc: "Each person shares their primary emotion (hurt, scared, lonely) without blame.",
              },
              {
                key: "realities" as const,
                label: "2. Realities",
                desc: "Each person describes their perspective. Both views are valid.",
              },
              {
                key: "triggers" as const,
                label: "3. Triggers & vulnerabilities",
                desc: "What past experiences or sensitivities got activated?",
              },
              {
                key: "responsibility" as const,
                label: "4. Responsibility",
                desc: "Each person owns their part — even a small one. No one is 100% right.",
              },
              {
                key: "plan" as const,
                label: "5. Constructive plan",
                desc: "One specific change each person can try next time.",
              },
            ] as const
          ).map(({ key, label, desc }) => (
            <label
              key={key}
              className="flex items-start gap-3 p-3 rounded-lg bg-foreground/5 border border-border cursor-pointer"
            >
              <input
                type="checkbox"
                checked={repairChecklist[key]}
                onChange={(e) =>
                  setEntry(
                    (prev) =>
                      prev && {
                        ...prev,
                        repairChecklist: {
                          ...(prev.repairChecklist ?? EMPTY_REPAIR_CHECKLIST),
                          [key]: e.target.checked,
                        },
                      }
                  )
                }
                className="rounded border-border mt-0.5"
              />
              <div>
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-xs text-foreground/60">{desc}</p>
              </div>
            </label>
          ))}

          <p className="text-xs text-foreground/50">
            You don&apos;t need all five — but feelings + responsibility tend
            to make repair stick.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}

export default function LogPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 flex items-center justify-center min-h-[200px]">
          <p className="text-foreground/70">Loading…</p>
        </div>
      }
    >
      <LogPageContent />
    </Suspense>
  );
}
