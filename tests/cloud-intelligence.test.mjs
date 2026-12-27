// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from "node:test";
import assert from "node:assert/strict";
import { announcements, collector, socialFeeds } from "../supabase/functions/cloud-intelligence/handler.ts";
import { publishers } from "../src/shared/news.ts";
import { decodePublicFeed, mergeIntelligence, readPublicFeed } from "../src/mobile/intelligence/public.ts";
import { groupFeed } from "../src/mobile/intelligence/feed.ts";
import { readings } from "../src/mobile/readings.ts";

const now = Date.UTC(2026, 11, 25, 12);
const at = now - 3600000;
const article = {
  source: "OpenAI", title: "Introducing the Atlas model", description: "Test summary",
  topic: "model", url: "https://openai.com/index/atlas", at,
};
const row = (url, title = article.title, when = at) =>
  `<item><link>${url}</link><title>${title}</title><pubDate>${new Date(when).toUTCString()}</pubDate>
    <description>Test summary https://example.org/omit</description></item>`;
const rss = (...rows) => "<rss><channel>" + rows.join("") + "</channel></rss>";
const wire = () => ({
  now, sources: Object.fromEntries(Object.keys(publishers).map(key => [key, { checked: now, failed: false }])),
  items: [article],
});
const config = { url: "https://local.example", token: "a".repeat(64), key: "sb_secret_fixture" };
const trigger = (token = config.token, method = "POST") =>
  new Request("https://local.example/collect?url=https://untrusted.example", { method, headers: { "x-intelligence-token": token } });

const authors = ["OpenAIDevs", "sama", "thsottiaux"];
function socialRss(url) {
  const { hostname, pathname } = new URL(url);
  const author = pathname.split("/")[1], reply = pathname.includes("/with_replies/");
  const origin = hostname === "ruf.st" ? "http://nitter.mizuki.st" : "https://teapawt.net";
  const title = reply ? "Codex reset in 2 hours." :
    { OpenAIDevs: "Introducing the Atlas model", sama: "Pro subscription price increased", thsottiaux: "Launching agent mode" }[author];
  return rss('<item><dc:creator>@' + author + '</dc:creator><title>' + (reply ? "R to @team" : "Post") +
    '</title><link>' + origin + '/' + author + '/status/213659529272848410' + Number(reply) +
    '</link><pubDate>' + new Date(at).toUTCString() + '</pubDate><description>' + title + '</description></item>');
}

test("A cold collector recovers all authors and replies without a desktop and respects persisted cooldowns", async () => {
  const calls = [];
  let saved, schedule = {}, stamp = now;
  const request = async (url, init) => {
    if (url.endsWith("/read_social_schedule")) return Response.json(schedule);
    if (url.endsWith("/store_public_intelligence")) {
      saved = JSON.parse(init.body).feeds;
      return new Response(null, { status: 204 });
    }
    calls.push(url);
    if (url.startsWith("https://teapawt.net/"))
      return new Response(null, { status: 429, headers: { "Retry-After": "2700" } });
    if (url.startsWith("https://ruf.st/")) return new Response(socialRss(url));
    throw Error("Offline");
  };
  const run = () => collector(config, request, () => stamp)(trigger());
  assert.deepEqual(await (await run()).json(), { failed: ["OpenAI", "Cursor", "Gemini"] });
  assert.equal(calls.filter(url => url.startsWith("https://ruf.st/")).length, 4);
  assert.equal(calls.filter(url => url.startsWith("https://public.api.bsky.app/")).length, 1);
  assert.equal(saved.resets.partial, false);
  assert.equal(saved.resets.posts[0].reply, true);
  const social = Object.fromEntries(authors.map(author => [author, { checked: now, failed: false, items: saved.social[author] }]));
  const feed = decodePublicFeed({ ...wire(), items: [], social, resets: { checked: now, failed: false, posts: saved.resets.posts } });
  const view = mergeIntelligence(readings([], now, false).snapshot, feed);
  assert.equal(view.items.length, 4);
  assert.equal(view.items.find(i => i.reset).reset.plan.at, at + 7200000);
  assert.deepEqual(authors.map(author => view.items.find(i => i.mirror && i.source === author).topic), ["model", "plan", "product"]);
  const desktop = { now, items: view.items.filter(i => i.mirror).map(i => ({ ...i, id: "device:" + i.url })) };
  assert.equal(mergeIntelligence(desktop, feed).items.length, 4);
  schedule = saved.holds;
  assert.equal(schedule.primary, now + 45 * 60000);
  assert.equal(schedule.replies, now + 40 * 60000);
  stamp += 30 * 60000;
  calls.length = 0;
  await run();
  assert.ok(calls.every(url => !url.startsWith("https://ruf.st/") && !url.startsWith("https://teapawt.net/")));
  assert.deepEqual(saved.social, {});
  assert.equal(saved.resets, undefined);
  const recovered = await socialFeeds(async url => new Response(socialRss(url)), now + 3600000, schedule);
  assert.deepEqual(recovered.holds, {});
  assert.deepEqual(recovered.social, Object.fromEntries(authors.map(author => [author, social[author].items])));
});

test("Keep a Chinese reset announcement in the reset thread only", async () => {
  const feeds = await socialFeeds(async url => new Response(socialRss(url).replace("reset in", "\u91cd\u7f6e in")), now);
  assert.equal(feeds.resets.posts.length, 1);
  assert.deepEqual(feeds.social.thsottiaux.map(item => item.topic), ["product"]);
  const feed = decodePublicFeed({ ...wire(), resets: { checked: now, failed: false, posts: feeds.resets.posts } });
  assert.equal(feed.items[0].reset.plan.at, at + 7200000);
});

test("Mobile isolates stale authors and rejects mismatched links, private fields and forged forecasts", () => {
  const post = { title: "Launching agent mode", url: "https://x.com/sama/status/2136595292728484100", at, topic: "product" };
  const check = { checked: now, failed: false, items: [] };
  const feed = decodePublicFeed({ ...wire(), social: {
    sama: { ...check, failed: true, items: [{ ...post, account: "Hidden", reset: { at: now } }, { ...post, at: now + 1 },
      { ...post, topic: "forecast" }, { ...post, title: "x".repeat(821) }, { ...post, url: "https://example.test/post" }] },
    OpenAIDevs: { ...check, items: [post] },
    thsottiaux: { ...check, items: Array(21).fill(post) },
    other: { ...check, items: [post] },
  } });
  assert.equal(feed.items.length, 2);
  assert.doesNotMatch(JSON.stringify(feed), /Hidden|"reset"/);
  const result = mergeIntelligence({ now, items: [] }, feed);
  assert.equal(result.newsState, "partial");
  assert.equal(result.items.find(i => i.source === "sama").cachedAt, now);
  assert.equal(result.items.find(i => i.source === "OpenAI").cachedAt, undefined);
  assert.equal(mergeIntelligence({ now: now + 86400000, items: [] }, feed).items.length, 0);
});

test("The collector follows only fixed publishers and mirrors and isolates failures and credentials", async () => {
  const calls = [];
  const collect = collector(config, async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("/read_social_schedule")) return Response.json({});
    if (url === publishers.OpenAI) return new Response(rss(row(article.url)));
    if (url === publishers.Cursor) return new Response("unavailable", { status: 503 });
    if (url === publishers.Gemini) return new Response(new Uint8Array(3 * 1024 * 1024 + 1));
    return new Response(null, { status: 204 });
  }, () => now);
  assert.equal((await collect(trigger("b".repeat(64)))).status, 401);
  assert.equal((await collect(trigger(config.token, "GET"))).status, 405);
  assert.equal((await collector({ ...config, token: "" })(trigger(""))).status, 401);
  assert.deepEqual(calls, []);
  assert.deepEqual(await (await collect(trigger())).json(), { failed: ["Cursor", "Gemini", "thsottiaux", "OpenAIDevs", "sama"] });
  const paths = ["thsottiaux", "thsottiaux/with_replies", "OpenAIDevs", "sama"];
  assert.deepEqual(calls.map(c => c.url).sort(), [config.url + "/rest/v1/rpc/read_social_schedule",
    ...["teapawt.net", "ruf.st"].flatMap(host => paths.map(path => "https://" + host + "/" + path + "/rss")),
    ...Object.values(publishers),
    "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=thsottiaux-bot.eurosky.social&limit=40",
    config.url + "/rest/v1/rpc/store_public_intelligence"].sort());
  for (const { init } of calls) {
    assert.equal(init.credentials, "omit");
    assert.equal(init.redirect, "error");
    assert.ok(init.signal);
  }
  for (const { url, init } of calls.filter(c => !c.url.startsWith(config.url))) {
    assert.equal(init.body, undefined);
    if (url.startsWith("https://ruf.st/")) {
      assert.deepEqual(Object.keys(init.headers).sort(), ["Accept", "User-Agent"]);
      assert.match(init.headers["User-Agent"], /^ArgusLens/);
    } else assert.equal(init.headers, undefined);
  }
  assert.deepEqual(calls[0].init.headers, { apikey: config.key });
  assert.equal(calls.at(-1).init.headers.apikey, config.key);
  const { source, ...expected } = article;
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { checked: now, feeds: { OpenAI: [expected], Cursor: null, Gemini: null,
    resets: { partial: true, posts: null }, social: { thsottiaux: null, OpenAIDevs: null, sama: null }, holds: {} } });
  assert.equal((await collector(config, async () => { throw Error("offline"); })(trigger())).status, 503);
});

test("RSS classification bounds output and rejects cross-origin, social, future, duplicate and unrelated entries", () => {
  const posts = announcements("OpenAI", rss(
    row(article.url + "/"), row(article.url, "Introducing another model"),
    row(article.url + "2"), row(article.url + "-plan", "Pro subscription price increased"),
    row(article.url + "-feature", "Launching agent mode"),
    row(article.url + "-other", "An interview"), row(article.url + "-future", article.title, now + 1000),
    row("https://x.com/OpenAI/status/12345678901234567", "Launching a model"),
    row("https://openai.com.example/index/atlas", "Launching the model"),
    row("https://cursor.com/changelog/sample", "Launching our model"),
  ), now);
  assert.deepEqual(posts.map(item => item.topic), ["model", "plan", "product"]);
  assert.equal(posts[0].url, article.url);
  assert.equal(posts[0].description, article.description);
  assert.throws(() => announcements("Cursor", "<!DOCTYPE rss>" + rss(row(article.url)), now));
  const rows = Array.from({ length: 50 }, (_, i) => row("https://cursor.com/changelog/test-" + i, "Fix " + i));
  assert.equal(announcements("Cursor", rss(...rows), now).length, 40);
});

test("A zero-device reader uses only a public GET and rejects invalid wire data and private fields", async () => {
  const snapshot = readings([], now, false).snapshot;
  const feed = await readPublicFeed(config.url, "sb_publishable_fixture", new AbortController().signal, async (url, init) => {
    assert.equal(url, config.url + "/rest/v1/rpc/read_public_intelligence");
    assert.deepEqual(init.headers, { apikey: "sb_publishable_fixture" });
    assert.equal(init.credentials, "omit");
    assert.equal(init.referrerPolicy, "no-referrer");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(init.method, "GET");
    assert.equal(init.body, undefined);
    return Response.json({ ...wire(), items: [{ ...article, device: "Private", accountId: "Hidden" }] });
  });
  const merged = mergeIntelligence(snapshot, feed);
  assert.equal(merged.newsState, "ready");
  assert.equal(merged.items.length, 1);
  assert.equal(merged.items[0].provider, "OpenAI");
  assert.doesNotMatch(JSON.stringify(merged), /Private|Hidden/);
  for (const patch of [{ topic: "forecast" }, { source: "toString" }, { at: now + 1 }, { url: "javascript:void(0)" },
    { url: "https://x.com/OpenAI/status/12345678901234567" }, { title: "x".repeat(221) }, { description: "x".repeat(601) }]) {
    assert.throws(() => decodePublicFeed({ ...wire(), items: [{ ...article, ...patch }] }));
  }
  assert.throws(() => decodePublicFeed({ ...wire(), items: Array(41).fill(article) }));
  assert.throws(() => decodePublicFeed({ ...wire(), sources: {} }));
  await assert.rejects(readPublicFeed(config.url, "fixture", new AbortController().signal, async () => new Response("", { status: 404 })));
});

test("Prefer live stories, retain desktop-only posts and avoid duplicate personal reminders", () => {
  const feed = decodePublicFeed(wire());
  const item = feed.items[0];
  const legacy = { ...item, url: undefined, id: "legacy", post: true };
  const revised = { ...item, id: "revision", url: item.url + "/", title: "Revised headline" };
  const other = { ...legacy, id: "other", title: "Another update" };
  const plan = { ...item, id: "plan", topic: "plan", title: "Quota limits", url: item.url + "-plan" };
  const forecast = { ...plan, id: "forecast", topic: "forecast", official: now + 4000, estimate: now + 1000,
    accountId: "a", poolId: "p", windowId: "w", eventId: "e" };
  const alert = { ...forecast, id: "alert", topic: "alert" };
  const desktop = { now, items: [legacy, revised, other, forecast, alert, forecast] };
  feed.items.push(plan);
  const merged = groupFeed(mergeIntelligence(desktop, feed), "all");
  assert.deepEqual(merged.news, [item, other]);
  assert.deepEqual(merged.active, [forecast]);
  assert.deepEqual(groupFeed(mergeIntelligence({ now, items: [legacy] }), "all").news, [legacy]);
  feed.sources.OpenAI.failed = true;
  assert.deepEqual(mergeIntelligence({ now, items: [revised, forecast] }, feed).items, [forecast, revised]);
});

test("A failed or hour-old source stays marked for less than a day and cannot create forecasts", () => {
  const cloud = decodePublicFeed(wire());
  const read = (age, offline = false) => mergeIntelligence({ now: now + age, items: [] }, cloud, offline);
  assert.equal(read(0, true).items[0].cachedAt, now);
  assert.equal(read(3600000).newsState, "partial");
  assert.equal(read(86400000 - 1).items[0].cachedAt, now);
  assert.equal(read(86400000).newsState, "unavailable");
  assert.deepEqual(read(86400000).items, []);
  cloud.sources.OpenAI.failed = true;
  assert.equal(read(1).newsState, "partial");
  assert.equal(read(1).items[0].cachedAt, now);
  assert.deepEqual(groupFeed(read(1), "all").active, []);
});

test("Timeline and reply copies retain the parent and publication date, with a pinned fallback", async () => {
  const first = "2136547424890200433", second = "2136595292728484104";
  const link = "https://teapawt.net/thsottiaux/status/";
  const post = (id, text, date = at) => '<item><dc:creator>@thsottiaux</dc:creator><title>R to @thsottiaux</title><link>' +
    link + id + '</link><pubDate>' + new Date(date).toUTCString() + '</pubDate><updated>' + new Date(now).toUTCString() +
    '</updated><description><![CDATA[' + text + ']]></description></item>';
  const sample = rss(post(first, "Codex reset by 1pm PST"), post(second, "Cancelled<blockquote>" + link + first + "</blockquote>", at + 1000),
    post("2136595292728484105", "Reset", now + 1000), post("2136595292728484106", "Reset").replace("@thsottiaux", "@fake"));
  const { resets: result } = await socialFeeds(async () => new Response(sample), now);
  assert.equal(result.posts.length, 2);
  assert.equal(result.posts[0].reference, result.posts[1].url);
  assert.equal(result.posts[1].at, at);
  assert.equal(result.posts[0].reply, true);
  const { resets: completion } = await socialFeeds(async () => new Response(rss(post(first, "Back to 100%."))), now);
  assert.equal(completion.posts.length, 1);
  const { resets: mirror } = await socialFeeds(async url => {
    if (!url.startsWith("https://public.api.bsky.app/")) throw Error("Unavailable");
    return Response.json({ feed: ["fake", "rcelwndiefenpjvnm6uood4t"].map(id => ({ post: {
      uri: "at://did:plc:" + id + "/app.bsky.feed.post/abc", record: { text: "Reset", createdAt: new Date(at).toISOString() }
    }})) });
  }, now);
  assert.equal(mirror.partial, true);
  assert.equal(mirror.posts.length, 1);
});
