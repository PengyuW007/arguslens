// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { translateNext } from "./translate.ts";
import { timingSafeEqual } from "node:crypto";
import { backup, parseFeed, planChange, sources as registry } from "../../../src/main/intelligence.ts";
import { originalLink, publishers } from "../../../src/shared/news.ts";

const sources = ["OpenAI", "Cursor", "Gemini"] as const;
type Publisher = typeof sources[number];
const clean = (text: string) => text.replace(/https?:\/\/\S+/gi, "").replaceAll("\0", "").trim();

async function download(url: string, request: typeof fetch, timeout = 12000) {
  const response = await request(url, {
    signal: AbortSignal.timeout(timeout), credentials: "omit", redirect: "error",
  });
  if (!response.ok || !response.body) throw Error("Feed unavailable");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0, xml = "";
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 3 * 1024 * 1024) throw Error("Feed too large");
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

// Keep short updates so a late parent can still join the thread.
export async function resetPosts(request: typeof fetch, checked: number) {
  const feeds = registry.codex.filter(source => source.author === "thsottiaux");
  async function load(source: typeof backup) {
    try {
      // Keep both attempts within the original 12-second download budget.
      const posts = parseFeed(source, await download(source.url, request, 6000), checked);
      const valid = posts.filter(p => p.date > 0 && p.date <= checked && originalLink("thsottiaux", p.url));
      return valid.length ? valid : null;
    } catch {
      return null;
    }
  }
  const batches = await Promise.all(feeds.map(load));
  const partial = batches.includes(null);
  if (partial) batches.push(await load(backup));
  const posts = new Map<string, { url: string; at: number; text: string; reference?: string; reply: boolean }>();
  for (const post of batches.flatMap(batch => batch ?? []).sort((a,b) => b.date - a.date)) {
    if (posts.has(post.url) || checked - post.date > 7 * 86400000) continue;
    const reference = originalLink("thsottiaux", post.reference);
    if (post.reference && !reference) continue;
    const text = clean(post.text);
    if (!text || !/\b(?:reset(?:ting|s)?|called off|cancel(?:led|ed)?|withdrawn|retracted|postponed|delayed|moved|rescheduled|correction|corrected|clarification|actually|instead|completed|pushed back|updated?)\b|\bback to 100%/i.test(text)
        && !(reference && /\d/.test(text))) continue;
    posts.set(post.url, { url: post.url, at: post.date, text, reference, reply: post.reply });
  }
  return { partial, posts: batches.some(Boolean) ? [...posts.values()].slice(0, 80) : null };
}

type Config = { url: string; key: string; token: string; translate?: boolean };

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
    const social = resetPosts(request, checked);
    const results = await Promise.all(sources.map(async source => {
      try {
        return announcements(source, await download(publishers[source], request), checked);
      } catch {
        return null;
      }
    }));
    try {
      const resets = await social;
      const saved = await request(config.url + "/rest/v1/rpc/store_public_intelligence", {
        method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { apikey: config.key, "Content-Type": "application/json" },
        body: JSON.stringify({ checked, feeds: { ...Object.fromEntries(sources.map((s, i) => [s, results[i]])), resets } }),
      });
      if (!saved.ok) throw Error("Write failed");
      // Translation is optional and must never invalidate a successful collection.
      if (config.translate) await translateNext(config, request).catch(() => console.warn("News translation deferred"));
      const failed: string[] = sources.filter((_, i) => results[i] === null);
      if (resets.partial) failed.push("thsottiaux");
      return Response.json({ failed }, { status: results.every(r => r === null) && !resets.posts ? 502 : 200 });
    } catch {
      return new Response(null, { status: 503 });
    }
  };
}
