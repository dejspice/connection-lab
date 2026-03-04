"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { RITUAL_LABELS, DEFAULT_RITUALS } from "@/lib/types";

const SALT = "connection-lab-v1";

const MAGIC_SIX_DESCRIPTIONS: Record<string, string> = {
  parting_checkin: "Before leaving, learn one thing happening in each other's day. (2 min)",
  reunion_kiss: "Greet each other with a 6-second kiss and genuine interest. (daily)",
  stress_conversation: "Discuss external stresses — listen, don't fix. (15–20 min)",
  appreciation: "Share something you noticed and appreciated about each other. (5 min)",
  physical_affection: "Intentional affection — holding hands, cuddling, etc. (5 min)",
  weekly_date: "Dedicated time together doing something you both enjoy. (2 hrs)",
  state_of_union: "Weekly check-in to discuss the relationship itself. (1 hr)",
};

function simpleHash(password: string): string {
  let h = 0;
  const s = SALT + password;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return "h_" + Math.abs(h).toString(36);
}

export default function SettingsPage() {
  const router = useRouter();
  const rituals = useAppStore((s) => s.rituals);
  const setRituals = useAppStore((s) => s.setRituals);
  const passcodeEnabled = useAppStore((s) => s.passcodeEnabled);
  const setPasscode = useAppStore((s) => s.setPasscode);
  const setUnlocked = useAppStore((s) => s.setUnlocked);

  const [ritualInput, setRitualInput] = useState("");
  const [passcodeInput, setPasscodeInput] = useState("");
  const [passcodeConfirm, setPasscodeConfirm] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function addRitual() {
    const v = ritualInput.trim().toLowerCase().replace(/\s+/g, "_");
    if (!v || rituals.includes(v)) return;
    setRituals([...rituals, v]);
    setRitualInput("");
  }

  function removeRitual(r: string) {
    setRituals(rituals.filter((x) => x !== r));
  }

  function resetRituals() {
    setRituals([...DEFAULT_RITUALS]);
  }

  function enablePasscode() {
    setPasscodeError(null);
    if (passcodeInput.length < 4) {
      setPasscodeError("Use at least 4 characters.");
      return;
    }
    if (passcodeInput !== passcodeConfirm) {
      setPasscodeError("Passcodes don't match.");
      return;
    }
    setPasscode(true, simpleHash(passcodeInput));
    setPasscodeInput("");
    setPasscodeConfirm("");
  }

  function disablePasscode() {
    setPasscode(false, null);
    setUnlocked(true);
  }

  return (
    <div className="p-4 max-w-lg mx-auto space-y-8">
      {/* Rituals of Connection */}
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Rituals of Connection
        </h2>
        <p className="text-sm text-foreground/70 mt-1">
          Based on Gottman&apos;s &ldquo;Magic Six Hours&rdquo; — small daily
          investments that build our shared climate.
        </p>
      </div>

      <div className="space-y-2">
        {rituals.map((r) => {
          const label = RITUAL_LABELS[r] || r.replace(/_/g, " ");
          const desc = MAGIC_SIX_DESCRIPTIONS[r];
          return (
            <div
              key={r}
              className="flex items-start gap-2 p-3 rounded-lg bg-foreground/5 border border-border"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{label}</p>
                {desc && (
                  <p className="text-xs text-foreground/60 mt-0.5">{desc}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeRitual(r)}
                className="text-foreground/50 hover:text-red-600 text-lg leading-none shrink-0"
                aria-label={`Remove ${label}`}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={ritualInput}
          onChange={(e) => setRitualInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addRitual()}
          placeholder="Add a custom ritual…"
          className="flex-1 px-4 py-3 rounded-lg border border-border bg-background text-foreground"
        />
        <button
          type="button"
          onClick={addRitual}
          className="py-3 px-4 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
        >
          Add
        </button>
      </div>

      <button
        type="button"
        onClick={resetRituals}
        className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
      >
        Reset to defaults
      </button>

      {/* App Lock */}
      <h2 className="text-lg font-semibold text-foreground pt-4">App lock</h2>
      <p className="text-sm text-foreground/70">
        Optional passcode to open the app (stored locally, casual privacy).
      </p>
      {passcodeEnabled ? (
        <div>
          <p className="text-sm text-foreground/80 mb-2">
            Passcode is enabled.
          </p>
          <button
            type="button"
            onClick={disablePasscode}
            className="py-2 px-4 rounded-lg border border-border text-foreground hover:bg-foreground/10"
          >
            Disable passcode
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder="New passcode"
            className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
          />
          <input
            type="password"
            value={passcodeConfirm}
            onChange={(e) => setPasscodeConfirm(e.target.value)}
            placeholder="Confirm passcode"
            className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
          />
          {passcodeError && (
            <p className="text-sm text-red-600 dark:text-red-400">
              {passcodeError}
            </p>
          )}
          <button
            type="button"
            onClick={enablePasscode}
            className="py-2 px-4 rounded-lg bg-foreground/10 text-foreground font-medium hover:bg-foreground/20"
          >
            Enable passcode
          </button>
        </div>
      )}

      <div className="pt-6 border-t border-border">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-3 rounded-lg border border-red-500/50 text-red-600 dark:text-red-400 font-medium hover:bg-red-500/10"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
