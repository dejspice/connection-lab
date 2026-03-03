"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";

const SALT = "connection-lab-v1";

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

  function enablePasscode() {
    setPasscodeError(null);
    if (passcodeInput.length < 4) {
      setPasscodeError("Use at least 4 characters.");
      return;
    }
    if (passcodeInput !== passcodeConfirm) {
      setPasscodeError("Passcodes don’t match.");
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
      <h2 className="text-lg font-semibold text-foreground">Rituals</h2>
      <p className="text-sm text-foreground/70">
        Add or remove ritual options shown on the Log screen.
      </p>
      <div className="flex gap-2">
        <input
          type="text"
          value={ritualInput}
          onChange={(e) => setRitualInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addRitual()}
          placeholder="e.g. date_night"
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
      <ul className="flex flex-wrap gap-2">
        {rituals.map((r) => (
          <li
            key={r}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-foreground/10 text-foreground"
          >
            <span>{r.replace(/_/g, " ")}</span>
            <button
              type="button"
              onClick={() => removeRitual(r)}
              className="text-foreground/70 hover:text-red-600 ml-1"
              aria-label={`Remove ${r}`}
            >
              ×
            </button>
          </li>
        ))}
      </ul>

      <h2 className="text-lg font-semibold text-foreground pt-4">App lock</h2>
      <p className="text-sm text-foreground/70">
        Optional passcode to open the app (stored locally, casual privacy).
      </p>
      {passcodeEnabled ? (
        <div>
          <p className="text-sm text-foreground/80 mb-2">Passcode is enabled.</p>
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
            <p className="text-sm text-red-600 dark:text-red-400">{passcodeError}</p>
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
