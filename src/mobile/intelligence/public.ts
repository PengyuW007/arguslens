// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { originalLink, publishers } from "../../shared/news.ts";
import { publishedPost } from "../reading-display.ts";
import type { Item, Snapshot } from "./feed.ts";

type News = Extract<Item, { topic: "model" | "product" | "plan" }>;
type Check = { checked: number; failed: boolean };
export type PublicFeed = { sources: Record<string, Check>; items: News[] };
const hour = 3600000;

// The public endpoint never receives the owner's session, filters or snapshot.
export async function readPublicFeed(service: string, key: string, signal: AbortSignal, request = fetch) {
  const response = await request(service + "/rest/v1/rpc/read_public_intelligence", {
    method: "GET", headers: { apikey: key }, cache: "no-store", redirect: "error",
    credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  });
  if (!response.ok) throw Error("Public news unavailable");
  return decodePublicFeed(await response.json());
}

export function decodePublicFeed(data: unknown): PublicFeed {
  const invalid = () => Error("Invalid public feed");
  if (!data || typeof data !== "object") throw invalid();
  const { now, sources, items } = data as { now: number; sources: Record<string, Check>; items: unknown[] };
  if (!Number.isSafeInteger(now) || now <= 0 || !Array.isArray(items) || items.length > 40) throw invalid();
  const checks: Record<string, Check> = {};
  for (const name of ["OpenAI", "Cursor", "Gemini"]) {
    const check = sources?.[name];
    if (!check || !Number.isSafeInteger(check.checked) || check.checked < 0 ||
        check.checked > now || typeof check.failed !== "boolean") throw invalid();
    checks[name] = { checked: check.checked, failed: check.failed };
  }
  const news = items.map(row => {
    if (!row || typeof row !== "object") throw invalid();
    const { source, topic, url, title, description, at, zh } = row as Record<string, unknown>;
    if (typeof source !== "string" || !Object.hasOwn(checks, source) ||
        typeof url !== "string" || !originalLink(source, url) ||
        new URL(url).origin !== new URL(publishers[source as keyof typeof publishers]).origin ||
        typeof title !== "string" || !title.trim() || title.length > 220 ||
        typeof description !== "string" || description.length > 600 ||
        typeof at !== "number" || !Number.isSafeInteger(at) || at <= 0 || at > checks[source].checked ||
        (topic !== "model" && topic !== "product" && topic !== "plan")) throw invalid();
    const translation = zh && typeof zh === "object" && "title" in zh && "description" in zh &&
      typeof zh.title === "string" && zh.title.trim() && zh.title.length <= 440 &&
      typeof zh.description === "string" && zh.description.length <= 1200 &&
      Boolean(zh.description.trim()) === Boolean(description.trim()) ?
      { title: zh.title, description: zh.description } : undefined;
    return { ...publishedPost("public:" + url, title, source, at, topic), url, description, zh: translation, post: false };
  });
  return { items: news, sources: checks };
}

const thread = (item: Item) => JSON.stringify([item.source, item.changes[0].at]);

export function mergeIntelligence(snapshot: Snapshot, cloud?: PublicFeed, offline = false): Snapshot {
  const { now } = snapshot;
  const forecasts = snapshot.items.filter(item => item.topic === "forecast");
  const personal = new Set(forecasts.flatMap(item => item.changes.map(change => JSON.stringify([item.source, change.at]))));
  const desktop = snapshot.items.filter((item): item is News => !("official" in item));
  const stale = ({ checked, failed }: Check) => offline || failed || now - checked >= hour;
  const official: News[] = [];
  if (cloud) for (const item of cloud.items) {
    const check = cloud.sources[item.source];
    if (now - check.checked >= 24 * hour || item.changes[0].at > now) continue;
    official.push(stale(check) ? { ...item, cachedAt: check.checked } : item);
  }

  // Prefer current official copies, then current desktop posts, then the best cached copy.
  const candidates = [...official, ...desktop].sort((a, b) =>
    (b.cachedAt ?? Number.MAX_SAFE_INTEGER) - (a.cachedAt ?? Number.MAX_SAFE_INTEGER));
  const seen = new Set<string>();
  const items: Item[] = [...forecasts];
  for (const item of candidates) {
    if (item.topic === "plan" && personal.has(thread(item))) continue;
    const key = JSON.stringify([item.source, item.changes[0].at, item.title]);
    const url = item.url?.replace(/\/$/, "");
    if (seen.has(key) || url && seen.has(url)) continue;
    seen.add(key);
    if (url) seen.add(url);
    items.push(item);
  }
  const newsState = !cloud ? snapshot.newsState :
    Object.values(cloud.sources).every(check => !check.checked || now - check.checked >= 24 * hour) ? "unavailable" :
    Object.values(cloud.sources).some(check => !check.checked || stale(check)) ? "partial" : "ready";
  return { ...snapshot, newsState, items };
}
