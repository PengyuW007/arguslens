// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from "node:assert/strict";
import test from "node:test";
import { segments, translateNext } from "../supabase/functions/cloud-intelligence/translate.ts";
import { decodePublicFeed } from "../src/mobile/intelligence/public.ts";
import { collector } from "../supabase/functions/cloud-intelligence/handler.ts";

const config = { key: "fixture", url: "https://example.test", translate: true, token: "b".repeat(64) };
const original = { title: "New model", description: "Example details", url: "https://openai.com/index/demo" };
// Simulate the provider's Chinese response.
const zh = { title: "\u65b0\u6a21\u578b", description: "\u793a\u4f8b\u8be6\u60c5" };

test("Split translation queries within the byte limit without losing Unicode", () => {
  const input = "Size ".repeat(70) + "\u{1F600}".repeat(300);
  const parts = segments(input);
  assert.equal(parts.join(""), input);
  assert.ok(parts.every(part => part.isWellFormed() && Buffer.byteLength(part) <= 500));
});

test("Only source text reaches anonymous translation and both fields must succeed", async () => {
  const calls = [];
  await translateNext(config, async (url, options) => {
    if (url.endsWith("claim_news_translation")) return Response.json(original);
    if (url.endsWith("save_news_translation")) {
      assert.deepEqual(JSON.parse(options.body), { original, headline: zh.title, summary: zh.description });
      calls.push("saved");
      return new Response(null, { status: 204 });
    }
    assert.equal(options.headers, undefined);
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    const target = new URL(url);
    assert.equal(target.origin + target.pathname, "https://api.mymemory.translated.net/get");
    assert.deepEqual([...target.searchParams.keys()], ["q", "langpair"]);
    const text = target.searchParams.get("q");
    calls.push(text);
    return Response.json({ responseStatus: 200, responseData: { translatedText: text === original.title ? zh.title : zh.description } });
  });
  assert.deepEqual(calls, [original.title, original.description, "saved"]);
  const requests = [];
  await assert.rejects(translateNext(config, async url => {
    requests.push(url);
    return Response.json(requests.length === 1 ? original : { quotaFinished: true });
  }));
  assert.equal(requests.length, 2);
});

test("An exhausted translation budget makes no external request", async () => {
  const calls = [];
  await translateNext(config, async url => { calls.push(url); return Response.json(null); });
  assert.deepEqual(calls, [config.url + "/rest/v1/rpc/claim_news_translation"]);
});

test("Optional translations cannot replace source identity or break legacy responses", () => {
  const sources = Object.fromEntries(["OpenAI", "Cursor", "Gemini"].map(name => [name, { checked: 5, failed: false }]));
  for (const value of [zh, null, undefined, {}, { ...zh, description: "" }]) {
    const [item] = decodePublicFeed({ now: 6, sources, items: [
      { ...original, at: 4, topic: "model", source: "OpenAI", zh: value },
    ] }).items;
    assert.equal(item.title, original.title);
    assert.equal(item.description, original.description);
    assert.deepEqual(item.zh, value === zh ? zh : undefined);
  }
});

test("The public collector still succeeds when translation storage is unavailable", async () => {
  const handler = collector(config, async url => {
    if (url.endsWith("store_public_intelligence")) return new Response(null, { status: 204 });
    if (url.endsWith("claim_news_translation")) throw Error("Missing migration");
    return new Response('<rss><channel><item><title>New model</title><link>' + original.url +
      '</link><pubDate>Sat, 01 Jan 2022 12:00:00 GMT</pubDate></item></channel></rss>');
  });
  assert.equal((await handler(new Request(config.url, {method:"POST", headers:{"x-intelligence-token":config.token}}))).status, 200);
});
