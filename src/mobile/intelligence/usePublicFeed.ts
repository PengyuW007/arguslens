// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { useEffect, useState } from "react";
import { readPublicFeed, type PublicFeed } from "./public.ts";

declare const SERVICE: string;
declare const PUBLIC_KEY: string;

export function usePublicFeed(active = true) {
  const [feed, setFeed] = useState<PublicFeed>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const enabled = active && typeof SERVICE !== "undefined" && typeof PUBLIC_KEY !== "undefined";

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let next = 0;
    let running = false;
    async function refresh() {
      if (document.hidden || running || Date.now() < next) return;
      running = true;
      try {
        if (!navigator.onLine) throw Error("Offline");
        const data = await readPublicFeed(SERVICE, PUBLIC_KEY, controller.signal);
        if (controller.signal.aborted) return;
        setFeed(data);
        setFailed(false);
        next = Date.now() + 30 * 60000;
      } catch {
        if (!controller.signal.aborted) setFailed(true);
        next = Date.now() + 5 * 60000;
      } finally {
        running = false;
      }
    }
    function reconnect() {
      next = 0;
      void refresh();
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener("online", reconnect);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, attempt]);

  return { feed, failed, enabled, retry: () => { setFailed(false); setAttempt(n => n + 1); } };
}
