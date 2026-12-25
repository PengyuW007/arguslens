import test from "node:test";
import assert from "node:assert/strict";
import { groupFeed, status } from "../src/mobile/intelligence/feed.ts";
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
