// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { reminder, type Story } from "../../shared/announcements.ts";
import { durationValue } from "../../shared/count.ts";
import {identity} from "../identity.ts";
export const topics = {
  alert: "Quota alerts",
  forecast: "Reset forecasts",
  model: "New models",
  product: "Product updates",
  plan: "Quota and policy",
} as const;

export type Topic = keyof typeof topics;
type Revision = { at: number; note: string };
type Base = {
  id: string;
  eventId?: string;
  provider?: string;
  title: string;
  source: string;
  changes: [Revision, ...Revision[]];
};
type Window = {
  device?: string;
  accountId?: string;
  poolId?: string;
  windowId?: string;
  period: string;
  remaining: number;
  official: number;
};
export type Item = Base & (
  | (Window & { topic: "alert"; currency?:string; recovered?: boolean })
  | (Window & { topic: "forecast"; estimate: number; by?:boolean; cancelled?: boolean })
  | { topic: "model" | "product" | "plan"; reset?: Story; mirror?: "X" | "Bluesky"; description?: string; zh?: { title: string; description: string }; post?: boolean; url?:string; cachedAt?:number }
);
export type NewsState = "waiting" | "unconfigured" | "paused" | "unavailable" | "partial" | "ready";
export type Snapshot = { newsState?: NewsState; now: number; items: Item[]; error?: string };

export function status(item: Item, now: number) {
  if (item.topic === "alert") {
    if (item.recovered) return "Recovered";
    return item.official <= now ? "Awaiting reading" : "Low quota";
  }
  if (item.topic === "forecast") {
    if (item.cancelled) return "Cancelled";
    if (item.estimate <= now) return "Expired";
    return item.changes.length > 1 ? "Revised forecast" : "Reset forecast";
  }
  return item.topic === "plan" ? topics.plan : item.topic === "model" ? "Model release" : "Product update";
}

export function resetReminder(story: Story, now: number) {
  const phase = reminder(story, now);
  const key = [story.feed.author, story.date, story.plan?.at, phase].join("/");
  return { key, phase } as const;
}

export function activeReset(item: Item, now: number) {
  return "reset" in item && !!item.reset?.plan?.at && item.reset.plan.at > now && !item.reset.plan.cancelled;
}

export function eventState(item: Item, now: number) {
  if (!("official" in item)) return "Published";
  const state = status(item, now);
  return state === "Recovered" || state === "Expired" || state === "Cancelled" ? state : "Active";
}

export function groupFeed(snapshot: Snapshot, filter: Topic | "all") {
  const groups = { active: [] as Item[], news: [] as Item[], history: [] as Item[] };
  const latest = new Map<string | symbol, Item>();
  for (const item of snapshot.items) {
    const key = ("official" in item
      ? identity(item.topic, item.provider, item.accountId, item.poolId, item.windowId, String(item.official), item.eventId)
      : identity(item.topic, item.eventId) ??
        identity(item.topic, item.source, String(item.changes[0].at), item.title)) ?? Symbol();
    const previous = latest.get(key);
    if (!previous || previous.changes[0].at < item.changes[0].at) latest.set(key, item);
  }
  for (const item of latest.values()) {
    if (filter !== "all" && item.topic !== filter) continue;
    const state = eventState(item, snapshot.now);
    if (state === "Active") groups.active.push(item);
    else if (state === "Published") groups.news.push(item);
    else groups.history.push(item);
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => (list === groups.active ? Number(b.topic === "alert") - Number(a.topic === "alert") : 0) ||
      b.changes[0].at - a.changes[0].at);
  }
  return groups;
}

export function forecastLead(ms: number, t: (key: string, values?: Record<string, number|string>) => string) {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  if (ms < 60000) return t("Less than 1 min early");
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!hours) return t("{n}m early", { n: minutes });
  if (!minutes) return t("{n}h early", { n: durationValue(hours) });
  return t("{hours}h {minutes}m early", { hours:durationValue(hours), minutes });
}
