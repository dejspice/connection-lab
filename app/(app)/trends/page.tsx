"use client";

import { useState, useEffect, useMemo } from "react";
import { db } from "@/lib/db";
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

function getDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function groupByWeek(entries: Entry[]): Map<string, Entry[]> {
  const map = new Map<string, Entry[]>();
  for (const e of entries) {
    const d = new Date(e.entryDate);
    const start = new Date(d);
    start.setDate(d.getDate() - d.getDay());
    const key = start.toISOString().slice(0, 10);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(e);
  }
  Array.from(map.values()).forEach((arr) =>
    arr.sort((a, b) => a.entryDate.localeCompare(b.entryDate))
  );
  return map;
}

function weeklyAvg(entries: Entry[], key: keyof Entry): number {
  if (entries.length === 0) return 0;
  const sum = entries.reduce(
    (s, e) => s + Number((e as unknown as Record<string, unknown>)[key]),
    0
  );
  return Math.round((sum / entries.length) * 10) / 10;
}

export default function TrendsPage() {
  const [rangeIndex, setRangeIndex] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);

  const range = RANGES[rangeIndex];
  const startDate = getDaysAgo(range.days);

  useEffect(() => {
    let mounted = true;
    db.entries
      .where("entryDate")
      .aboveOrEqual(startDate)
      .filter((e) => !e.deleted)
      .toArray()
      .then((list) => {
        if (mounted) setEntries(list);
      });
    return () => {
      mounted = false;
    };
  }, [startDate]);

  const byWeek = useMemo(() => groupByWeek(entries), [entries]);
  const weekLabels = useMemo(() => {
    const keys = Array.from(byWeek.keys()).sort();
    return keys.slice(-12);
  }, [byWeek]);

  const lonelinessData = useMemo(
    () => weekLabels.map((k) => weeklyAvg(byWeek.get(k) ?? [], "loneliness")),
    [weekLabels, byWeek]
  );
  const connectionData = useMemo(
    () => weekLabels.map((k) => weeklyAvg(byWeek.get(k) ?? [], "connection")),
    [weekLabels, byWeek]
  );

  const chartData = useMemo(
    () => ({
      labels: weekLabels.map((d) => {
        const [, m, day] = d.split("-");
        return `${m}/${day}`;
      }),
      datasets: [
        {
          label: "Loneliness (avg)",
          data: lonelinessData,
          borderColor: "rgb(239, 68, 68)",
          backgroundColor: "rgba(239, 68, 68, 0.1)",
          fill: true,
          tension: 0.2,
        },
        {
          label: "Connection (avg)",
          data: connectionData,
          borderColor: "rgb(34, 197, 94)",
          backgroundColor: "rgba(34, 197, 94, 0.1)",
          fill: true,
          tension: 0.2,
        },
      ],
    }),
    [weekLabels, lonelinessData, connectionData]
  );

  const totalDays = entries.length;
  const phoneFree20Pct =
    totalDays === 0
      ? 0
      : Math.round(
          (100 * entries.filter((e) => e.phoneFreeMinutes >= 20).length) / totalDays
        );
  const partnerInitiatedPct =
    totalDays === 0
      ? 0
      : Math.round(
          (100 * entries.filter((e) => e.partnerInitiated).length) / totalDays
        );
  const conflictDays = entries.filter((e) => e.conflictHappened);
  const repairedPct =
    conflictDays.length === 0
      ? 0
      : Math.round(
          (100 * conflictDays.filter((e) => e.repairedWithin24h).length) /
            conflictDays.length
        );

  return (
    <div className="p-4 max-w-lg mx-auto space-y-6">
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

      <div className="grid grid-cols-1 gap-4">
        <div className="p-4 rounded-lg border border-border bg-foreground/5">
          <p className="text-sm text-foreground/70">Days with 20+ min phone-free</p>
          <p className="text-2xl font-semibold text-foreground">{phoneFree20Pct}%</p>
        </div>
        <div className="p-4 rounded-lg border border-border bg-foreground/5">
          <p className="text-sm text-foreground/70">Days partner initiated</p>
          <p className="text-2xl font-semibold text-foreground">{partnerInitiatedPct}%</p>
        </div>
        <div className="p-4 rounded-lg border border-border bg-foreground/5">
          <p className="text-sm text-foreground/70">Conflicts repaired within 24h</p>
          <p className="text-2xl font-semibold text-foreground">{repairedPct}%</p>
          <p className="text-xs text-foreground/60">of {conflictDays.length} conflict days</p>
        </div>
      </div>

      <p className="text-xs text-foreground/60">
        Averages are weekly. Last {range.days} days, {totalDays} entries.
      </p>
    </div>
  );
}
