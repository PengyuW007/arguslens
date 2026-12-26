// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { translateNext } from "./translate.ts";
import { timingSafeEqual } from "node:crypto";
import { parseFeed, planChange } from "../../../src/main/intelligence.ts";
import { publishers } from "../../../src/shared/news.ts";

const sources = ["OpenAI", "Cursor", "Gemini"] as const;
type Publisher = typeof sources[number];
const clean = (text: string) => text.replace(/https?:\/\/\S+/gi, "").replaceAll("\0", "").trim();

async function download(url: string, request: typeof fetch) {
  const response = await request(url, {
    signal: AbortSignal.timeout(12000), credentials: "omit", redirect: "error",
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
    const results = await Promise.all(sources.map(async source => {
      try {
        return announcements(source, await download(publishers[source], request), checked);
      } catch {
        return null;
      }
    }));
    try {
      const saved = await request(config.url + "/rest/v1/rpc/store_public_intelligence", {
        method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(8000),
        headers: { apikey: config.key, "Content-Type": "application/json" },
        body: JSON.stringify({ checked, feeds: Object.fromEntries(sources.map((s, i) => [s, results[i]])) }),
      });
      if (!saved.ok) throw Error("Write failed");
      // Translation is optional and must never invalidate a successful collection.
      if (config.translate) await translateNext(config, request).catch(() => console.warn("News translation deferred"));
      const failed = sources.filter((_, i) => results[i] === null);
      return Response.json({ failed }, { status: failed.length === sources.length ? 502 : 200 });
    } catch {
      return new Response(null, { status: 503 });
    }
  };
}
