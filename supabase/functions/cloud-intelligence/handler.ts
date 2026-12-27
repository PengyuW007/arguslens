// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { translateNext } from "./translate.ts";
import { timingSafeEqual } from "node:crypto";
import { backup, fallbacks, parseFeed, planChange, readerHeaders, sources as registry } from "../../../src/main/intelligence.ts";
import { originalLink, publicAuthors, publishers } from "../../../src/shared/news.ts";

const sources = ["OpenAI", "Cursor", "Gemini"] as const;
type Publisher = typeof sources[number];
const clean = (text: string) => text.replace(/https?:\/\/\S+/gi, "").replaceAll("\0", "").trim();

async function download(url: string, request: typeof fetch, social?: { rss: boolean; limited: (retry: string | null) => void }) {
  const response = await request(url, {
    headers: social?.rss ? readerHeaders : undefined,
    signal: AbortSignal.timeout(social ? 6000 : 12000), credentials: "omit", redirect: "error",
  });
  if (!response.ok || !response.body) {
    if (response.status === 429) social?.limited(response.headers.get("retry-after"));
    await response.body?.cancel();
    throw Error("Feed unavailable");
  }
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, xml = "";
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > (social ? 1 : 3) * 1024 * 1024) throw Error("Feed too large");
    xml += decoder.decode(chunk, { stream: true });
  }
  return xml + decoder.decode();
}

export function announcements(author: Publisher, xml: string, now: number) {
  const posts = parseFeed({ author, url: publishers[author], official: true }, xml, now);
  const origin = new URL(publishers[author]).origin;
  const seen = new Set<string>();
  const items = [];
  for (const post of posts) {
    // The shared link validator also accepts social posts for desktop feeds.
    if (post.date <= 0 || post.date > now || !post.url.startsWith(origin + "/") || !post.headline) continue;
    const topic = post.kind === "resetNews" && planChange(post.text) ? "plan" :
      post.kind === "releaseNews" ? "model" : post.kind === "featureNews" ? "product" : null;
    const title = clean(post.headline).slice(0, 220).toWellFormed();
    const url = post.url.replace(/\/$/, "");
    if (url.slice(origin.length + 1).indexOf("/") < 0) continue;
    const key = JSON.stringify([post.date, title]);
    if (!topic || !title || seen.has(url) || seen.has(key)) continue;
    seen.add(url);
    seen.add(key);
    const body = clean(post.text.slice(post.headline.length).replace(/^ — /, ""));
    items.push({ topic, title, description: body.slice(0, 600).toWellFormed(), url, at: post.date });
    if (items.length === 40) break;
  }
  return items;
}

type Posts = ReturnType<typeof parseFeed>;
type Schedule = Record<string, number>;
// Match English and Chinese reset announcements in the same thread parser as desktop.
const mentionsReset = /\breset(?:s|ting)?\b|\u91cd\u7f6e/i;

// Keep short updates so a late parent can still join the thread.
function resetPosts(batch: Posts, checked: number) {
  const posts = new Map<string, { url: string; at: number; text: string; reference?: string; reply: boolean }>();
  for (const post of batch) {
    if (posts.has(post.url) || checked - post.date > 7 * 86400000) continue;
    const reference = originalLink("thsottiaux", post.reference);
    if (post.reference && !reference) continue;
    const text = clean(post.text);
    if (!text || !mentionsReset.test(text) && !/\b(?:called off|cancel(?:led|ed)?|withdrawn|retracted|postponed|delayed|moved|rescheduled|correction|corrected|clarification|actually|instead|completed|pushed back|updated?)\b|\bback to 100%/i.test(text)
        && !(reference && /\d/.test(text))) continue;
    posts.set(post.url, { url: post.url, at: post.date, text, reference, reply: post.reply });
  }
  return [...posts.values()].slice(0, 80);
}

function socialItems(author: string, posts: Posts) {
  const items = [];
  const seen = new Set<string>();
  for (const post of posts) {
    // Tibo reset threads have their own revision and reminder path.
    const topic = post.kind === "releaseNews" ? "model" : post.kind === "featureNews" ? "product" :
      post.kind === "resetNews" && (author !== "thsottiaux" || !mentionsReset.test(post.text)) ? "plan" : null;
    const title = clean(post.text).slice(0, 820).toWellFormed();
    const key = JSON.stringify([post.date, title]);
    if (!topic || !title || seen.has(post.url) || seen.has(key)) continue;
    seen.add(post.url);
    seen.add(key);
    items.push({ url: post.url, topic, at: post.date, title });
    if (items.length === 20) break;
  }
  return items;
}

export async function socialFeeds(request: typeof fetch, checked: number, schedule: Schedule = {}) {
  const holds: Schedule = {};
  const feeds = registry.codex.filter(source => fallbacks.has(source.url));
  const load = async (source: typeof backup, host: "primary" | "alternate" | "bluesky") => {
    const key = source.url.includes("/with_replies/") ? "replies" : source.author!;
    if (host === "alternate" && schedule[key] > checked) return undefined;
    if (schedule[host] > checked) return null;
    try {
      const body = await download(source.url, request, {
        rss: host === "alternate",
        limited(retry) {
          const until = retry && /^\d+$/.test(retry) ? checked + Number(retry) * 1000 : Date.parse(retry ?? "");
          holds[host] = Math.max(holds[host] ?? 0, checked + 900000, Number.isSafeInteger(until) ? until : 0);
        },
      });
      const posts = parseFeed(source, body, checked).filter(p =>
        p.date > 0 && p.date <= checked && originalLink(source.author!, p.url));
      if (!posts.length) return null;
      if (host === "alternate") holds[key] = checked + 40 * 60000;
      return posts;
    } catch {
      return null;
    }
  };
  // Requests for Tibo's timeline and replies share one pinned Bluesky backup.
  let mirror: ReturnType<typeof load> | undefined;
  const results = await Promise.all(feeds.map(async source => {
    const direct = await load(source, "primary");
    if (direct) return { author: source.author, posts: direct };
    const options = fallbacks.get(source.url)!;
    if (options.includes(backup)) mirror ??= load(backup, "bluesky");
    const rss = options.find(other => !other.mirror)!;
    return { author: source.author, posts: await load(rss, "alternate") };
  }));
  const bluesky = await mirror;
  const social: Record<string, ReturnType<typeof socialItems> | null> = {};
  let resets: { partial: boolean; posts: ReturnType<typeof resetPosts> | null } | undefined;
  for (const author of publicAuthors) {
    const rows = results.filter(row => row.author === author);
    const posts = rows.flatMap(row => row.posts ?? []);
    if (author === "thsottiaux" && bluesky) posts.push(...bluesky);
    // An unexpired alternate cache is not a new observation.
    if (!posts.length && rows.every(row => row.posts === undefined)) continue;
    posts.sort((a, b) => b.date - a.date);
    social[author] = posts.length ? socialItems(author, posts) : null;
    if (author === "thsottiaux") resets = {
      partial: rows.some(row => row.posts === null), posts: posts.length ? resetPosts(posts, checked) : null,
    };
  }
  return { social, resets, holds };
}

type Config = { url: string; key: string; token: string; translate?: boolean };

async function collectSocial(config: Config, request: typeof fetch, checked: number) {
  try {
    const response = await request(config.url + "/rest/v1/rpc/read_social_schedule", {
      method: "GET", headers: { apikey: config.key }, credentials: "omit", redirect: "error",
      signal: AbortSignal.timeout(2000), cache: "no-store",
    });
    if (!response.ok) throw Error("Schedule unavailable");
    const schedule = await response.json();
    if (!schedule || typeof schedule !== "object" || Array.isArray(schedule) ||
        !Object.values(schedule).every(Number.isSafeInteger)) throw Error("Invalid schedule");
    return await socialFeeds(request, checked, schedule);
  } catch {
    return { social: Object.fromEntries(publicAuthors.map(name => [name, null])),
      resets: { partial: true, posts: null }, holds: {} };
  }
}

export function collector(config: Config, request = fetch, now = Date.now) {
  return async (incoming: Request) => {
    if (incoming.method !== "POST") return new Response(null, { status: 405 });
    const token = incoming.headers.get("x-intelligence-token") ?? "";
    const bytes = new TextEncoder();
    if (!/^[a-f0-9]{64}$/.test(config.token) || !/^[a-f0-9]{64}$/.test(token) ||
        !timingSafeEqual(bytes.encode(token), bytes.encode(config.token))) {
      return new Response(null, { status: 401 });
    }
    if (!config.key || !config.url) return new Response(null, { status: 503 });

    // Neither the trigger nor a feed entry can set the destination of any request.
    const checked = now();
    const pending = collectSocial(config, request, checked);
    const results = await Promise.all(sources.map(async source => {
      try {
        return announcements(source, await download(publishers[source], request), checked);
      } catch {
        return null;
      }
    }));
    try {
      const { social, resets, holds } = await pending;
      const saved = await request(config.url + "/rest/v1/rpc/store_public_intelligence", {
        method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { apikey: config.key, "Content-Type": "application/json" },
        body: JSON.stringify({ checked, feeds: { ...Object.fromEntries(sources.map((s, i) => [s, results[i]])), resets, social, holds } }),
      });
      if (!saved.ok) throw Error("Write failed");
      // Translation is optional and must never invalidate a successful collection.
      if (config.translate) await translateNext(config, request).catch(() => console.warn("News translation deferred"));
      const failed: string[] = sources.filter((_, i) => results[i] === null);
      for (const author of publicAuthors) {
        if (social[author] === null || author === "thsottiaux" && resets?.partial) failed.push(author);
      }
      const unavailable = results.every(r => r === null) && publicAuthors.every(author => social[author] === null);
      return Response.json({ failed }, { status: unavailable ? 502 : 200 });
    } catch {
      return new Response(null, { status: 503 });
    }
  };
}
