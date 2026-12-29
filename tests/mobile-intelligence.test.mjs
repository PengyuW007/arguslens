// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import test from "node:test";
import assert from "node:assert/strict";
import { forecastLead, groupFeed, status } from "../src/mobile/intelligence/feed.ts";
import { dateError, initialFilters, matchesCategory, matchesFilters } from "../src/mobile/intelligence/filters.ts";
import { readIntelligence } from "../src/mobile/intelligence/mock.ts";

test("Mobile intelligence prioritizes alerts and separates revised forecasts from history", () => {
  const sample = readIntelligence();
  sample.items.reverse();
  const { active, news, history } = groupFeed(sample, "all");
  assert.deepEqual(active.map(item => status(item, sample.now)), ["Low quota", "Revised forecast"]);
  assert.deepEqual(news.map(item => item.topic), ["model", "product"]);
  assert.deepEqual(history.map(item => status(item, sample.now)), ["Recovered", "Expired", "Cancelled"]);
  const filtered = groupFeed(sample, "forecast");
  assert.deepEqual(filtered.active, [active[1]]);
  assert.equal(filtered.news.length, 0);
  assert.equal(filtered.history.length, 2);
  assert.equal(active[1].official - active[1].estimate, 12 * 3600000);
});

test("Neither reset time confirms recovery and withdrawal overrides expiry", () => {
  const sample = readIntelligence();
  const [alert, forecast] = groupFeed(sample, "all").active;
  assert.equal(status(alert, alert.official), "Awaiting reading");
  assert.equal(status(forecast, forecast.estimate), "Expired");
  assert.equal(status(forecast, forecast.official), "Expired");
  assert.equal(status({ ...forecast, cancelled: true }, sample.now), "Cancelled");
  assert.equal(status({ ...alert, recovered: true }, alert.official), "Recovered");
});

test("Intelligence collapses public posts and only identified private events", () => {
  const {now, items} = readIntelligence();
  for (const item of items.slice(0, 4)) {
    const event = {...item, provider: "p", accountId: "a", poolId: "pool", windowId: "w", eventId: "e"};
    const copy = {...event, id: "copy", device: "Other"};
    const feed = rows => groupFeed({now, items: rows}, "all");
    if ("official" in item) {
      copy.changes = [{at: now, note: "New reading"}];
      assert.deepEqual(feed([copy, event]).active, [copy]);
      for (const key of ["accountId", "poolId", "windowId", "eventId"]) {
        assert.equal(feed([event, {...copy, [key]: "different"}]).active.length, 2);
      }
      assert.equal(feed([item, item]).active.length, 2);
    } else {
      assert.equal(feed([item, {...item, id: "another"}]).news.length, 1);
      assert.equal(feed([event, {...copy, title: "Revised"}]).news.length, 1);
    }
  }
});

test("Each mobile category includes only its own current and historical items", () => {
  const snapshot = readIntelligence();
  const expected = {
    alert: [["low"], [], ["previous"]],
    forecast: [["early"], [], ["elapsed", "withdrawn"]],
    model: [[], ["model"], []],
    product: [[], ["product"], []],
  };
  for (const [topic, ids] of Object.entries(expected)) {
    const { active, news, history } = groupFeed(snapshot, topic);
    assert.deepEqual([active, news, history].map(rows => rows.map(item => item.id)), ids);
  }
});

test("Intelligence combines groups and accepts multiple values within each group", () => {
  const snapshot = readIntelligence();
  const { now, items } = snapshot;
  const select = patch => items.filter(matchesFilters({ ...initialFilters(now), ...patch }, now)).map(item => item.id);
  assert.deepEqual(select({
    types: ["alert", "forecast"], providers: ["OpenAI", "Anthropic"], states: ["Active", "Expired"],
    range: "Last 7 days",
  }), ["low", "early", "elapsed"]);
  assert.deepEqual(select({ providers: ["OpenAI"], states: ["Active", "Recovered"] }), ["low", "previous"]);
  assert.deepEqual(select({ types: ["product", "model"], states: ["Published"] }), ["model", "product"]);
  assert.deepEqual(select({ types: ["model"], providers: ["OpenAI"] }), []);
  assert.deepEqual(select({ states: ["Cancelled"] }), ["withdrawn"]);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  assert.deepEqual(select({ range: "Today" }),
    items.filter(item => item.changes[0].at >= midnight).map(item => item.id));
  assert.equal(select({ range: "Last 7 days" }).length, 6);
  assert.equal(select({ range: "Last 30 days" }).length, 7);
});

test("Date filters use the latest revision and include both local boundaries", () => {
  const { now, items } = readIntelligence();
  const filters = { ...initialFilters(now), range: "Custom", from: "2026-12-22", to: "2026-12-23" };
  const start = Date.parse(filters.from + "T00:00:00");
  const end = Date.parse("2026-12-24T00:00:00");
  const matches = matchesFilters(filters, now);
  const revised = at => ({ ...items[2], eventId: "revision", changes: [{ at, note: "Update" }] });
  assert.deepEqual([start - 1, start, end - 1, end].map(at => matches(revised(at))), [false, true, true, false]);
  const feed = groupFeed({ now, items: [revised(start), revised(end)] }, "all");
  assert.equal(feed.news.filter(matches).length, 0);
  assert.equal(dateError({ ...filters, from: filters.to }, now), "");
  for (const patch of [{ from: "" }, { to: "2026-12-21" }, { to: "2026-12-26" }, { from: "2026-02-30" }]) {
    assert.ok(dateError({ ...filters, ...patch }, now));
  }
});

test("Synced posts stay published without a summary and retain their original text", async () => {
  const { readings } = await import("../src/mobile/readings.ts");
  const now = Date.UTC(2026, 11, 24);
  const updates = ["model", "product"].map(topic => ({
    topic, title: `Atlas ${topic}. A second sentence with details.`, source: "Atlas", at: now,
  }));
  const device = { device: "test", platform: "Mac", received: now, payload: { collected: now, meters: [], updates } };
  const { snapshot } = readings([device], now, false);
  const { active, news } = groupFeed(snapshot, "all");
  assert.equal(active.length, 0);
  assert.deepEqual(news.map(item => item.title), updates.map(update => update.title));
  for (const item of news) {
    assert.equal(item.post, true);
    assert.equal(item.description, undefined);
    assert.equal(item.source, "Atlas");
    const filters = { ...initialFilters(now), providers: ["Atlas"], states: ["Published"], range: "Today" };
    const matches = matchesFilters({ ...filters, types: [item.topic] }, now);
    assert.deepEqual(news.filter(matches), [item]);
  }
});

test("Mobile forecast leads round before splitting hours and minutes", () => {
  const translate = (key, values) => key.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  for (const [ms, expected] of [
    [-1, ""], [0, ""], [1, "Less than 1 min early"], [59999, "Less than 1 min early"],
    [60000, "1m early"], [3569999, "59m early"], [3570000, "1h early"],
    [7200000, "2h early"], [8117000, "2h 15m early"], [10799999, "3h early"],
    [3600060000, "1,000h 1m early"],
  ]) assert.equal(forecastLead(ms, translate), expected, String(ms));
});

test("Quota and policy combines announcements and forecasts without personal alerts",()=>{
  const {items,now}=readIntelligence()
  const rows=[...items,{...items.find(i=>i.topic==="product"),topic:"plan"}]
  const match=(types,states=[])=>rows.filter(matchesCategory({...initialFilters(now),types,states},now)).map(i=>i.topic)
  assert.deepEqual([...new Set(match(["plan"]))],["forecast","plan"])
  assert.deepEqual(match(["plan"],["Published"]),["plan"])
  assert.deepEqual(match(["plan"],["Active"]),["forecast"])
  assert.deepEqual(match(["model","product"]),["model","product"])
})

test("Revalidate an applied custom range when switching across the date line", () => {
  const now = Date.parse("2026-12-25T01:00Z");
  const filters = { ...initialFilters(now, "Asia/Shanghai"), range: "Custom", from: "2026-12-24" };
  const revision = { changes: [{ at: now - 1000 }] };
  const west = "America/New_York";
  assert.equal(filters.to, "2026-12-25");
  assert.ok(dateError(filters, now, west));
  assert.equal(matchesFilters(filters, now, west)(revision), false);
  assert.equal(matchesFilters(filters, now, "Asia/Shanghai")(revision), true);
  assert.equal(matchesFilters(filters, Date.parse("2026-12-25T05:00Z"), west)(revision), true);
});
