// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { useEffect, useState } from "react";
import { countdown, type Story } from "../../shared/announcements";
import { translate } from "../../shared/i18n";
import { resetReminder } from "./feed";
import { useLabels } from "../language";

const storage = "arguslens.mobile.dismissedResets";
function dismissed(): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(storage) || "[]");
    if (Array.isArray(data)) return data.filter(value => typeof value === "string").slice(0, 160);
  } catch { /* Storage may be disabled. */ }
  return [];
}

export function useResetClock(now: number, deadline?: number) {
  const [tick, setTick] = useState({base: now, clock: now});
  useEffect(() => {
    if (!deadline || deadline <= now) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const clock = now + performance.now() - start;
      setTick({base: now, clock});
      if (clock >= deadline) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [now, deadline]);
  return tick.base === now ? tick.clock : now;
}

export function useResetDismissals() {
  const [seen, setSeen] = useState(dismissed);
  function dismiss(keys: string[]) {
    const next = [...new Set([...keys, ...dismissed(), ...seen])].slice(0, 160);
    setSeen(next);
    try { localStorage.setItem(storage, JSON.stringify(next)); } catch { /* Keep the in-memory state. */ }
  }
  return { seen, dismiss };
}

export function ResetNotice({story, cached, now}: {story: Story; cached: boolean; now: number}) {
  const {language, t, stamp, zone} = useLabels();
  const plan = story.plan!;
  const clock = useResetClock(now, plan.at);
  const { seen, dismiss } = useResetDismissals();
  const { key, phase } = resetReminder(story, clock);
  const notify = !cached && plan.at && phase !== "off" && !seen.includes(key);
  const label = plan.reportedComplete ? "resetReported" : plan.cancelled ? "resetStopped" :
    !plan.at ? "resetUnknown" : plan.at <= clock ? "resetElapsed" : plan.by ? "resetDeadline" : "announcedReset";
  const active = !!plan.at && plan.at > clock && !plan.cancelled;
  return <div className="public-reset" data-reminder={notify ? phase : undefined}>
    <small>Codex · {story.feed.mirror ? "Bluesky" : "X"} · {translate(language,"newsMirror")}</small>
    <div>{translate(language,label)} {active && <time>{stamp(plan.at!)} · {zone}</time>}</div>
    {active && <div className="reset-clock">
      <b>{countdown(plan.at!, clock)}</b>
      {notify && <button onClick={() => dismiss([key])}>{translate(language,"dismissAlert")}</button>}
    </div>}
    {!plan.reportedComplete && <small>{t("Recovery is unconfirmed.")}</small>}
  </div>;
}
