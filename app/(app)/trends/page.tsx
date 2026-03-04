"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { db } from "@/lib/db";
import { useAppStore } from "@/lib/store";
import type { Entry } from "@/lib/types";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

const RANGES = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
] as const;

const MA_WINDOWS = [
  { label: "7d avg", days: 7 },
  { label: "30d avg", days: 30 },
  { label: "90d avg", days: 90 },
] as const;

function getDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function computeMovingAvg(
  entries: Entry[],
  field: keyof Entry,
  windowDays: number,
  startDate: string,
  endDate: string
): { dates: string[]; values: (number | null)[] } {
  const byDate = new Map<string, number>();
  for (const e of entries) {
    byDate.set(e.entryDate, Number((e as unknown as Record<string, unknown>)[field] ?? 0));
  }

  const dates: string[] = [];
  const values: (number | null)[] = [];
  let d = startDate;

  while (d <= endDate) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < windowDays; i++) {
      const checkDate = addDays(d, -i);
      if (byDate.has(checkDate)) {
        sum += byDate.get(checkDate)!;
        count++;
      }
    }
    dates.push(d);
    values.push(count > 0 ? Math.round((sum / count) * 10) / 10 : null);
    d = addDays(d, 1);
  }

  return { dates, values };
}

function computeAvgForRange(entries: Entry[], field: keyof Entry): number {
  if (entries.length === 0) return 0;
  const sum = entries.reduce(
    (s, e) => s + Number((e as unknown as Record<string, unknown>)[field] ?? 0),
    0
  );
  return Math.round((sum / entries.length) * 10) / 10;
}

export default function TrendsPage() {
  const [rangeIndex, setRangeIndex] = useState(1);
  const [maIndex, setMaIndex] = useState(0);
  const [allEntries, setAllEntries] = useState<Entry[]>([]);
  const baselineStart = useAppStore((s) => s.baselineStart);
  const baselineEnd = useAppStore((s) => s.baselineEnd);
  const setBaseline = useAppStore((s) => s.setBaseline);

  const range = RANGES[rangeIndex];
  const maWindow = MA_WINDOWS[maIndex];
  const fetchDays = range.days + maWindow.days;
  const fetchStart = getDaysAgo(fetchDays);

  useEffect(() => {
    let mounted = true;
    db.entries
      .where("entryDate")
      .aboveOrEqual(fetchStart)
      .filter((e) => !e.deleted)
      .toArray()
      .then((list) => {
        if (mounted) setAllEntries(list);
      });
    return () => {
      mounted = false;
    };
  }, [fetchStart]);

  const displayStart = getDaysAgo(range.days);
  const displayEnd = new Date().toISOString().slice(0, 10);

  const entries = useMemo(
    () => allEntries.filter((e) => e.entryDate >= displayStart),
    [allEntries, displayStart]
  );

  const initBaseline = useCallback(() => {
    if (baselineStart) return;
    const sorted = [...allEntries].sort((a, b) =>
      a.entryDate.localeCompare(b.entryDate)
    );
    if (sorted.length >= 14) {
      setBaseline(sorted[0].entryDate, sorted[13].entryDate);
    }
  }, [allEntries, baselineStart, setBaseline]);

  useEffect(() => {
    initBaseline();
  }, [initBaseline]);

  const lonelinessMA = useMemo(
    () =>
      computeMovingAvg(allEntries, "loneliness", maWindow.days, displayStart, displayEnd),
    [allEntries, maWindow.days, displayStart, displayEnd]
  );

  const connectionMA = useMemo(
    () =>
      computeMovingAvg(allEntries, "connection", maWindow.days, displayStart, displayEnd),
    [allEntries, maWindow.days, displayStart, displayEnd]
  );

  const chartLabels = useMemo(() => {
    const step = range.days <= 7 ? 1 : range.days <= 30 ? 2 : 7;
    return lonelinessMA.dates.map((d, i) => {
      if (i % step !== 0 && i !== lonelinessMA.dates.length - 1) return "";
      const [, m, day] = d.split("-");
      return `${m}/${day}`;
    });
  }, [lonelinessMA.dates, range.days]);

  const chartData = useMemo(
    () => ({
      labels: chartLabels,
      datasets: [
        {
          label: `Loneliness (${maWindow.label})`,
          data: lonelinessMA.values,
          borderColor: "rgb(239, 68, 68)",
          backgroundColor: "rgba(239, 68, 68, 0.08)",
          fill: true,
          tension: 0.3,
          pointRadius: range.days <= 7 ? 3 : 0,
          spanGaps: true,
        },
        {
          label: `Connection (${maWindow.label})`,
          data: connectionMA.values,
          borderColor: "rgb(34, 197, 94)",
          backgroundColor: "rgba(34, 197, 94, 0.08)",
          fill: true,
          tension: 0.3,
          pointRadius: range.days <= 7 ? 3 : 0,
          spanGaps: true,
        },
      ],
    }),
    [chartLabels, lonelinessMA.values, connectionMA.values, maWindow.label, range.days]
  );

  const totalDays = entries.length;

  const current7dEntries = useMemo(
    () => allEntries.filter((e) => e.entryDate >= getDaysAgo(7)),
    [allEntries]
  );
  const prior7dEntries = useMemo(
    () =>
      allEntries.filter(
        (e) => e.entryDate >= getDaysAgo(14) && e.entryDate < getDaysAgo(7)
      ),
    [allEntries]
  );

  const lonelinessCurrent = computeAvgForRange(current7dEntries, "loneliness");
  const lonelinessPrior = computeAvgForRange(prior7dEntries, "loneliness");
  const connectionCurrent = computeAvgForRange(current7dEntries, "connection");
  const connectionPrior = computeAvgForRange(prior7dEntries, "connection");

  function pctChange(current: number, prior: number, inverse = false): string {
    if (prior === 0) return "—";
    const raw = ((current - prior) / prior) * 100;
    const val = inverse ? -raw : raw;
    const sign = val > 0 ? "+" : "";
    return `${sign}${Math.round(val)}%`;
  }

  const phoneFree20Pct =
    totalDays === 0
      ? 0
      : Math.round(
          (100 * entries.filter((e) => e.phoneFreeMinutes >= 20).length) /
            totalDays
        );

  const bidsTurnedToward75Pct =
    totalDays === 0
      ? 0
      : Math.round(
          (100 *
            entries.filter((e) => (e.bidsTurnedTowardPct ?? 0) >= 75).length) /
            totalDays
        );

  const conflictDays = entries.filter((e) => e.conflictHappened);
  const repairedPct =
    conflictDays.length === 0
      ? 0
      : Math.round(
          (100 * conflictDays.filter((e) => e.repairedWithin24h).length) /
            conflictDays.length
        );

  const baselineEntries = useMemo(() => {
    if (!baselineStart || !baselineEnd) return [];
    return allEntries.filter(
      (e) => e.entryDate >= baselineStart && e.entryDate <= baselineEnd
    );
  }, [allEntries, baselineStart, baselineEnd]);

  const improvementChecks = useMemo(() => {
    if (baselineEntries.length < 7 || current7dEntries.length === 0)
      return null;

    const baseLoneliness = computeAvgForRange(baselineEntries, "loneliness");
    const baseConnection = computeAvgForRange(baselineEntries, "connection");

    const lonelinessDown = baseLoneliness - lonelinessCurrent >= 2;
    const connectionUp = connectionCurrent - baseConnection >= 1.5;

    const weeksInRange = Math.max(1, Math.ceil(entries.length / 7));
    const phoneFreeWeeklyAvg =
      entries.filter((e) => e.phoneFreeMinutes >= 20).length / weeksInRange;
    const phoneFreePassing = phoneFreeWeeklyAvg >= 4;

    const pass = lonelinessDown || connectionUp || phoneFreePassing;

    return {
      lonelinessDown,
      connectionUp,
      phoneFreePassing,
      pass,
      baseLoneliness,
      baseConnection,
    };
  }, [baselineEntries, current7dEntries.length, lonelinessCurrent, connectionCurrent, entries]);

  return (
    <div className="p-4 max-w-lg mx-auto space-y-5">
      {/* Banner */}
      <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 px-3 py-2">
        <p className="text-xs text-blue-800 dark:text-blue-300">
          This is for clarity, not evidence. Focus on trendlines and shared
          climate, not single days.
        </p>
      </div>

      {/* Range selector */}
      <div className="flex gap-2">
        {RANGES.map((r, i) => (
          <button
            key={r.label}
            type="button"
            onClick={() => setRangeIndex(i)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              i === rangeIndex
                ? "bg-blue-600 text-white"
                : "bg-foreground/10 text-foreground"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* MA window selector */}
      <div className="flex gap-1">
        {MA_WINDOWS.map((w, i) => (
          <button
            key={w.label}
            type="button"
            onClick={() => setMaIndex(i)}
            className={`px-3 py-1.5 rounded text-xs font-medium ${
              i === maIndex
                ? "bg-foreground text-background"
                : "bg-foreground/10 text-foreground"
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>

      {/* Chart */}
      <div className="h-64">
        <Line
          data={chartData}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              y: { min: 0, max: 10 },
            },
            plugins: {
              legend: { position: "top" },
            },
          }}
        />
      </div>

      {/* Outcome Dashboard */}
      <h3 className="text-sm font-semibold text-foreground">
        Shared climate dashboard
      </h3>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-3 rounded-lg border border-border bg-foreground/5">
          <p className="text-xs text-foreground/70">Loneliness trendline</p>
          <p className="text-xl font-semibold text-foreground">
            {lonelinessCurrent}
          </p>
          <p className="text-xs text-foreground/60">
            vs prior 7d: {pctChange(lonelinessCurrent, lonelinessPrior, true)}
          </p>
        </div>
        <div className="p-3 rounded-lg border border-border bg-foreground/5">
          <p className="text-xs text-foreground/70">Connection trendline</p>
          <p className="text-xl font-semibold text-foreground">
            {connectionCurrent}
          </p>
          <p className="text-xs text-foreground/60">
            vs prior 7d: {pctChange(connectionCurrent, connectionPrior)}
          </p>
        </div>
        <div className="p-3 rounded-lg border border-border bg-foreground/5">
          <p className="text-xs text-foreground/70">Phone-free ≥20 min</p>
          <p className="text-xl font-semibold text-foreground">
            {phoneFree20Pct}%
          </p>
          <p className="text-xs text-foreground/60">of days in range</p>
        </div>
        <div className="p-3 rounded-lg border border-border bg-foreground/5">
          <p className="text-xs text-foreground/70">Turned toward ≥75%</p>
          <p className="text-xl font-semibold text-foreground">
            {bidsTurnedToward75Pct}%
          </p>
          <p className="text-xs text-foreground/60">of days in range</p>
        </div>
        {conflictDays.length > 0 && (
          <div className="p-3 rounded-lg border border-border bg-foreground/5 col-span-2">
            <p className="text-xs text-foreground/70">
              Conflicts repaired within 24h
            </p>
            <p className="text-xl font-semibold text-foreground">
              {repairedPct}%
            </p>
            <p className="text-xs text-foreground/60">
              of {conflictDays.length} conflict days
            </p>
          </div>
        )}
      </div>

      {/* 30% improvement indicator */}
      {improvementChecks && (
        <div
          className={`rounded-lg border px-4 py-3 ${
            improvementChecks.pass
              ? "border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950/30"
              : "border-border bg-foreground/5"
          }`}
        >
          <h4 className="text-sm font-semibold text-foreground mb-2">
            Progress from baseline
          </h4>
          <ul className="space-y-1 text-xs">
            <li
              className={
                improvementChecks.lonelinessDown
                  ? "text-green-700 dark:text-green-400"
                  : "text-foreground/60"
              }
            >
              {improvementChecks.lonelinessDown ? "✓" : "○"} Loneliness down
              ≥2 from baseline ({improvementChecks.baseLoneliness})
            </li>
            <li
              className={
                improvementChecks.connectionUp
                  ? "text-green-700 dark:text-green-400"
                  : "text-foreground/60"
              }
            >
              {improvementChecks.connectionUp ? "✓" : "○"} Connection up ≥1.5
              from baseline ({improvementChecks.baseConnection})
            </li>
            <li
              className={
                improvementChecks.phoneFreePassing
                  ? "text-green-700 dark:text-green-400"
                  : "text-foreground/60"
              }
            >
              {improvementChecks.phoneFreePassing ? "✓" : "○"} Phone-free ≥20
              min on ≥4 days/week average
            </li>
          </ul>
          {improvementChecks.pass && (
            <p className="text-xs text-green-700 dark:text-green-400 mt-2 font-medium">
              The shared climate is improving.
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-foreground/60">
        Showing {maWindow.label} trendline over last {range.days} days.{" "}
        {totalDays} entries.
      </p>
    </div>
  );
}
