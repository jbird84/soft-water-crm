"use client";

import { useEffect, useRef } from "react";

/**
 * Calls onChange when something in the CRM was saved since the last look
 * (by anyone, anywhere). Checks /api/changes every few seconds while the
 * page is on screen, and right away when it comes back on screen.
 */
export function useChanges(onChange: () => void, everyMs = 10_000) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let last: string | null = null;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch("/api/changes", { cache: "no-store", credentials: "same-origin" });
        const { n } = res.ok ? ((await res.json()) as { n: string | null }) : { n: null };
        if (n !== null) {
          if (last !== null && n !== last) callback.current();
          last = n;
        }
      } catch {
        // No signal: try again next time.
      } finally {
        busy = false;
      }
    };
    check();
    const timer = setInterval(check, everyMs);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [everyMs]);
}
