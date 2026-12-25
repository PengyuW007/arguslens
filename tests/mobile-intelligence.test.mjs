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
