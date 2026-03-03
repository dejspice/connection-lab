"use client";

import { useState, useEffect } from "react";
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

export default function LockPage() {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState(false);
  const router = useRouter();
  const passcodeEnabled = useAppStore((s) => s.passcodeEnabled);
  const passcodeHash = useAppStore((s) => s.passcodeHash);
  const setUnlocked = useAppStore((s) => s.setUnlocked);

  useEffect(() => {
    if (!passcodeEnabled || !passcodeHash) {
      router.replace("/log");
    }
  }, [passcodeEnabled, passcodeHash, router]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (simpleHash(passcode) === passcodeHash) {
      setUnlocked(true);
      router.replace("/log");
      router.refresh();
    } else {
      setError(true);
      setPasscode("");
    }
  }

  if (!passcodeEnabled) return null;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-background">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-xl font-semibold text-center text-foreground">
          App locked
        </h1>
        <p className="text-sm text-center text-foreground/70">
          Enter your passcode to continue.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <p className="text-sm text-red-600 dark:text-red-400 text-center">
              Wrong passcode.
            </p>
          )}
          <input
            type="password"
            value={passcode}
            onChange={(e) => {
              setPasscode(e.target.value);
              setError(false);
            }}
            placeholder="Passcode"
            autoFocus
            className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700"
          >
            Unlock
          </button>
        </form>
      </div>
    </div>
  );
}
