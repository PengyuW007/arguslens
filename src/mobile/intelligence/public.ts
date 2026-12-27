// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { stories, publicCodexReset, type Article } from "../../shared/announcements.ts";
import { originalLink, publicAuthors, publishers } from "../../shared/news.ts";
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

// Project only verified public fields. Never accept a server-supplied estimate or account.
function decodeResets(value: unknown, now: number): { check: Check; items: News[] } | undefined {
  if (value === undefined) return;
  const invalid = () => Error("Invalid public reset feed");
  if (!value || typeof value !== "object") throw invalid();
  const { checked, failed, posts } = value as Check & { posts: unknown[] };
  if (!Number.isSafeInteger(checked) || checked < 0 || checked > now || typeof failed !== "boolean" ||
      !Array.isArray(posts) || posts.length > 80) throw invalid();
  const author = "thsottiaux";
  const articles = posts.map((post): Article => {
    if (!post || typeof post !== "object") throw invalid();
    const { at, url, reference, text, reply } = post as Record<string, unknown>;
    const link = originalLink(author, url);
    const parent = originalLink(author, reference);
    if (!link || (reference != null && !parent) || typeof at !== "number" || !Number.isSafeInteger(at) ||
        at <= 0 || at > checked || now - at > 168 * hour || typeof text !== "string" ||
        !text.trim() || text.length > 1500 || typeof reply !== "boolean") throw invalid();
    return { date: at, url: link, reference: parent, text, reply, kind: "posts",
      feed: { id: author, author, ids: ["codex"], items: [], at: checked, failed, mirror: link.startsWith("https://bsky.app/") } };
  });
  const items = stories(articles).filter(publicCodexReset).map((story): News => {
    const history = story.plan!.history;
    const id = "reset:" + history[0].url;
    return { id, eventId: id, source: author, provider: "Codex", topic: "plan", title: story.text,
      post: true, url: story.url, reset: story,
      changes: [...history].reverse().map(p => ({ at: p.date, note: p.text })) as News["changes"] };
  });
  return { check: { checked, failed }, items };
}

// Keep social checks separate from Tibo's reset history and official publisher health.
function decodeSocial(value: unknown, now: number, checks: Record<string, Check>) {
  const news: News[] = [];
  if (value === undefined) return news;
  for (const author of publicAuthors) {
    const key = "social:" + author;
    const source = value && typeof value === "object" && Object.hasOwn(value, author)
      ? (value as Record<string, Check & { items: unknown[] }>)[author] : undefined;
    checks[key] = { checked: 0, failed: true };
    if (!source || !Number.isSafeInteger(source.checked) || source.checked < 0 || source.checked > now ||
        typeof source.failed !== "boolean" || !Array.isArray(source.items) || source.items.length > 20) continue;
    checks[key] = { checked: source.checked, failed: source.failed };
    for (const row of source.items) {
      if (!row || typeof row !== "object") continue;
      const { url, topic, title, at } = row as Record<string, unknown>;
      const link = originalLink(author, url);
      if (!link || typeof title !== "string" || !title.trim() || title.length > 820 ||
          typeof at !== "number" || !Number.isSafeInteger(at) || at <= 0 || at > source.checked ||
          (topic !== "model" && topic !== "product" && topic !== "plan")) continue;
      news.push({ ...publishedPost("social:" + link, title, author, at, topic), url: link,
        mirror: link.startsWith("https://bsky.app/") ? "Bluesky" : "X" });
    }
  }
  return news;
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
  const resets = decodeResets("resets" in data ? data.resets : undefined, now);
  if (resets) checks.thsottiaux = resets.check;
  const posts = decodeSocial("social" in data ? data.social : undefined, now, checks);
  return { items: [...(resets?.items ?? []), ...news, ...posts], sources: checks };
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
    const check = cloud.sources[item.mirror ? "social:" + item.source : item.source];
    if (now - check.checked >= 24 * hour || item.changes[0].at > now ||
        item.reset && now - item.changes[0].at > 168 * hour) continue;
    official.push(stale(check) ? { ...item, cachedAt: check.checked } : item);
  }

  // Prefer current official copies, then current desktop posts, then the best cached copy.
  const candidates = [...official, ...desktop].sort((a, b) =>
    (b.cachedAt ?? Number.MAX_SAFE_INTEGER) - (a.cachedAt ?? Number.MAX_SAFE_INTEGER));
  const seen = new Set<string>();
  // Revisions and withdrawals supersede matching desktop estimates, even across devices.
  const revisions = new Set(official.flatMap(item => item.reset ? item.changes.map(c => c.at) : []));
  const items: Item[] = forecasts.filter(item => item.source !== "thsottiaux" || !revisions.has(item.changes[0].at));
  for (const item of candidates) {
    if (!item.reset && item.topic === "plan" && personal.has(thread(item))) continue;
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
