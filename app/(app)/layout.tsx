"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAppStore } from "@/lib/store";
import { useEffect, useCallback } from "react";
import { runSync, getSyncState, type SyncState } from "@/lib/sync";

const navItems = [
  { href: "/log", label: "Log", icon: "📝" },
  { href: "/trends", label: "Trends", icon: "📈" },
  { href: "/entries", label: "Entries", icon: "📋" },
  { href: "/state-of-the-union", label: "Weekly", icon: "💬" },
  { href: "/export", label: "Export", icon: "📤" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

function SyncIndicator() {
  const syncStatus = useAppStore((s) => s.syncStatus);
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const retry = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    setSyncStatus("syncing");
    const next = await runSync(user.id);
    setSyncStatus(next);
  }, [setSyncStatus]);

  const labels: Record<SyncState, string> = {
    offline: "Offline",
    syncing: "Syncing…",
    synced: "Synced",
    error: "Sync error",
  };
  const label = labels[syncStatus];

  return (
    <div className="flex items-center gap-2 text-xs text-foreground/70">
      <span>{label}</span>
      {syncStatus === "error" && (
        <button
          type="button"
          onClick={retry}
          className="px-2 py-0.5 rounded bg-foreground/10 hover:bg-foreground/20"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const setSyncStatus = useAppStore((s) => s.setSyncStatus);
  const passcodeEnabled = useAppStore((s) => s.passcodeEnabled);
  const isUnlocked = useAppStore((s) => s.isUnlocked);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const supabase = createClient();
    let mounted = true;
    const run = async () => {
      const online = navigator.onLine;
      if (!online) {
        setSyncStatus("offline");
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !mounted) return;
      setSyncStatus("syncing");
      const next = await runSync(user.id);
      if (mounted) setSyncStatus(next);
    };
    run();
    const interval = setInterval(run, 60_000);
    const onFocus = () => run();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", () =>
      getSyncState().then(setSyncStatus)
    );
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [setSyncStatus]);

  useEffect(() => {
    if (passcodeEnabled && !isUnlocked && pathname !== "/lock") {
      router.replace("/lock");
    }
  }, [passcodeEnabled, isUnlocked, pathname, router]);

  if (passcodeEnabled && !isUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-foreground/70">Redirecting to lock…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background pb-20">
      <header className="sticky top-0 z-10 flex items-center justify-between px-4 py-2 border-b border-border/50 bg-background/95">
        <h1 className="text-lg font-semibold text-foreground">
          Connection Lab
        </h1>
        <SyncIndicator />
      </header>
      <main className="flex-1 overflow-auto">{children}</main>
      <nav className="fixed bottom-0 left-0 right-0 flex items-center justify-around py-1.5 px-1 border-t border-border bg-background safe-area-pb">
        {navItems.map(({ href, label, icon }) => {
          const active =
            pathname === href ||
            (href !== "/log" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 py-1 px-2 rounded-lg min-w-0 ${
                active
                  ? "bg-foreground/10 text-foreground font-medium"
                  : "text-foreground/70 hover:text-foreground"
              }`}
            >
              <span className="text-base" aria-hidden>
                {icon}
              </span>
              <span className="text-[10px] leading-tight">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
