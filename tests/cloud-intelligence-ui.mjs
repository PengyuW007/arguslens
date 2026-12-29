// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Set MOBILE_BROWSER to Playwright Core's index.mjs. All network requests are intercepted.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { build } from "esbuild";
import { legalDefines } from "../scripts/legal.mjs";

const { chromium } = await import(process.env.MOBILE_BROWSER);
const origin = "https://mobile.example.test";
const key = "sb_publishable_mock";
const directory = "out/cloud-intelligence";
await mkdir(directory, { recursive: true });
const bundle = await build({
  entryPoints: ["src/mobile/index.tsx"], jsx: "automatic", outfile: "app.js", write: false, bundle: true,
  define: {
    ...legalDefines(), SERVICE: JSON.stringify(origin), PUBLIC_KEY: JSON.stringify(key),
    MOBILE_RELEASE: '"fixture"', MOBILE_AUTH: JSON.stringify({ url: origin, key, providers: [] }),
  },
});
const html = (await readFile("src/mobile/index.html", "utf8")).replace("SERVICE", origin);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
try {
  for (const language of ["en", "zh"]) {
    const page = await browser.newPage({ serviceWorkers: "block", timezoneId: "Asia/Shanghai" });
    page.setDefaultTimeout(5000);
    page.on("pageerror", error => errors.push(error));
    const owner = "synthetic";
    await page.addInitScript(({ language, owner, origin }) => {
      localStorage.setItem("arguslens.mobile.language", language);
      localStorage.setItem("arguslens.timeZone", "America/Toronto");
      sessionStorage.setItem("arguslens.mobile.auth:" + origin, JSON.stringify({ owner, token: "fixture" }));
    }, { language, owner, origin });
    let mode = "ready", reads = 0;
    await page.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) {
        errors.push(url.origin);
        return route.abort();
      }
      const path = url.pathname;
      if (path === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (path === "/app.js" || path === "/app.css") return route.fulfill({
        contentType: path.endsWith(".css") ? "text/css" : "application/javascript",
        body: bundle.outputFiles.find(f => f.path.replaceAll("\\", "/").endsWith(path)).text,
      });
      if (path === "/192.png" || path === "/512.png") return route.fulfill({ path: "src/mobile" + path });
      if (path === "/functions/v1/provider-read") return route.fulfill({ json: { owner, providers: ["go"] } });
      if (path === "/auth/v1/token") return route.fulfill({ json: {
        user: { id: owner }, access_token: "private-fixture", refresh_token: "fixture", expires_in: 3600,
      } });
      const morning = ["expired", "morning"].includes(mode);
      const cards = morning || ["cards", "multiple", "providers", "navigation", "overnight", "revised", "elapsed", "recovered", "cancelled", "none"].includes(mode);
      const now = morning ? Date.parse("2026-12-27T08:44:12-05:00") :
        ["elapsed", "recovered"].includes(mode) ? Date.parse("2026-12-27T00:00Z") :
        mode === "resets" || cards ? Date.parse("2026-12-26T23:40Z") : Date.now();
      if (path === "/rest/v1/rpc/read_monitor") {
        if (mode === "sync-error") return route.fulfill({ status: 503 });
        const devices = mode !== "fallback" ? [] : [{ device: "test", platform: "Mac", received: now,
          payload: { collected: now, meters: [], tasks: [], updates: [
            { topic: "product", source: "Desktop", title: "Legacy news", at: now - 900000 },
          ] } }];
        if (mode === "resets") devices.push({ device: "test", platform: "Mac", received: now - 240000,
          payload: { tasks: [], collected: now - 240000, meters: [{ id: "codex", at: now - 240000,
            rows: [5,168].map(hours => ({ value: 30.123456, period: "hours", hours, reset: now + hours * 3600000 })) },
            { id: "deepseek", at: now - 240000, rows: [{ currency: "USD", value: 117.7122044 }] }] } });
        if (cards) devices.push({ device: "synthetic", platform: "Mac", received: now,
          payload: { tasks: [], collected: now, meters: [
            { id: "codex", at: now, rows: [
              { value: 8, period: "hours", hours: 5, reset: now + 3600000 },
              { value: mode === "recovered" ? 100 : 32, period: "hours", hours: 168, reset: Date.parse("2027-01-01T14:00Z") / 1000 },
            ] },
            { id: "go", at: now, rows: [{ value: 60, period: "weekly", reset: now + 1800000 }] },
          ], forecasts: mode === "none" ? [] : [{ index: 0, row: 1, estimate: Date.parse("2026-12-27T00:00Z"), source: "thsottiaux", by: true,
            at: Date.parse("2026-12-25T22:49Z") }] } });
        if (morning) {
          const payload = devices[0].payload;
          payload.meters[0].rows = [{ value: 89, period: "hours", hours: 168, reset: Date.parse("2027-01-02T17:56:54-05:00") }];
          payload.forecasts[0].row = 0;
        }
        if (["providers", "navigation", "revised", "overnight"].includes(mode)) {
          const payload = devices[0].payload;
          payload.meters[0].rows.shift();
          payload.forecasts[0].row = 0;
          payload.forecasts.push({ index: 1, row: 0, estimate: now + 600000, source: "opencode", at: now - 60000 });
        }
        if (mode === "overnight") {
          const payload = devices[0].payload;
          for (const [id, instant, by] of [
            ["claude-code", "2026-12-27T14:30Z", false],
            ["cursor", "2026-12-27T21:00Z", true],
            ["copilot", "2026-12-28T17:15Z", false],
            ["minimax-coding-plan", "2026-12-29T04:00Z", false],
          ]) {
            const index = payload.meters.length;
            const estimate = Date.parse(instant);
            payload.meters.push({ id, at: now, rows: [{ value: 65, period: "weekly", reset: estimate + 86400000 }] });
            payload.forecasts.push({ index, row: 0, estimate, by, source: id, at: now - 60000 });
          }
        }
        if (mode === "navigation") {
          const payload = devices[0].payload;
          payload.meters.push({ id: "go", account: "a".repeat(64), at: now,
            rows: [{ value: 3, period: "weekly", reset: now + 3600000 }] });
          payload.forecasts.push({ index: 2, row: 0, estimate: now + 1500000, source: "opencode", at: now - 30000 });
          for (const id of ["cursor", "claude-code", "copilot", "kimi-code", "zai-coding-plan", "minimax-coding-plan"]) {
            payload.meters.push({ id, at: now, rows: [{ value: 15, period: "weekly", reset: now + 300000 }] });
          }
        }
        return route.fulfill({ json: { owner, now, devices } });
      }
      if (path === "/rest/v1/rpc/read_public_intelligence") {
        reads++;
        if (url.search || req.method() !== "GET" || req.headers().authorization || req.headers().apikey !== key)
          errors.push("Unexpected public request");
        if (mode === "error" || mode === "fallback") return route.fulfill({ status: 404 });
        const sources = Object.fromEntries(["OpenAI", "Cursor", "Gemini"].map(source =>
          [source, { checked: now - 60000, failed: mode === "partial" && source === "OpenAI" }]));
        if (mode === "social" || mode === "sync-error") {
          const social = Object.fromEntries(["OpenAIDevs", "sama", "thsottiaux"].map((author, i) =>
            [author, { checked: now - 60000, failed: i === 1, items: [{
              title: ["Introducing the Atlas model", "Updated pricing for teams", "Launching agent mode"][i],
              topic: ["model", "plan", "product"][i], at: now - (i + 2) * 60000,
              url: "https://x.com/" + author + "/status/213659529272848410" + i,
            }] }]));
          const resets = { checked: now - 60000, failed: false, posts: [{
            url: "https://x.com/thsottiaux/status/2136595292728484104", reply: true, at: now - 120000,
            text: "Codex reset in 2 hours." }] };
          return route.fulfill({ json: { now, sources, items: [], social, resets } });
        }
        const items = mode === "empty" ? [] : [
          { topic: "model", source: "OpenAI", at: now - 900000, url: "https://openai.com/index/sample",
            // Synthetic Chinese title and summary from the optional translation cache.
            zh: { title: "Atlas \u65b0\u6a21\u578b", description: "\u5f00\u53d1\u8005\u9884\u89c8" },
            title: "Introducing the Atlas model", description: "A preview for developers working with long documents." },
          { topic: "product", source: "Cursor", at: now - 9600000, url: "https://cursor.com/changelog/sample",
            title: "New tools for code review", description: "Compare changes across files before accepting a suggestion." },
          { topic: "plan", source: "Gemini", at: now - 90000000, url: "https://blog.google/products/sample",
            title: "Revised subscription pricing", description: "Sample plan details. ".repeat(24) },
        ];
        if (mode === "long") items[0].title = "LongHeadline".repeat(18);
        const resets = mode === "resets" || cards && mode !== "none" ? { checked: now, failed: false, posts: [{
          url: "https://x.com/thsottiaux/status/2136595292728484104", reply: true, at: Date.parse("2026-12-25T22:49Z"),
          text: cards ? "Codex weekly reset tomorrow by 4pm PST." : "A second Codex reset tomorrow by 4pm PST." }] } : undefined;
        if (mode === "morning") resets.posts.push({
          url: "https://x.com/thsottiaux/status/2136595292728484105", reply: true, at: Date.parse("2026-12-26T22:49Z"),
          text: "A second Codex weekly reset tomorrow by 4pm PST.",
        });
        if (mode === "multiple" || mode === "cancelled") resets.posts.push({
          url: "https://x.com/thsottiaux/status/2136595292728484105", reply: true, at: now - 10000,
          reference: resets.posts[0].url, text: mode === "multiple" ? "Another Codex 5h reset at 4:15pm PST." : "Cancelled",
        });
        if (mode === "revised") resets.posts.push({
          url: "https://x.com/thsottiaux/status/2136595292728484106", reply: true, at: now - 5000,
          reference: resets.posts[0].url, text: "Correction: 4:10pm PST",
        });
        return route.fulfill({ json: { now, sources, items, resets } });
      }
      return route.fulfill({ status: 404 });
    });
    for (const [width, height] of [[320, 640], [390, 844], [940, 650], [1250, 820]]) {
      await page.setViewportSize({ width, height });
      for (mode of ["ready", "social", "sync-error", "long", "empty", "partial", "fallback", "error", "resets"]) {
        const calls = reads;
        await page.goto(origin + "/?sample=" + calls + "#intelligence");
        const root = page.locator(".mobile-intelligence");
        await root.locator(({ social: ".public-reset", "sync-error": ".public-reset", resets: ".public-reset", empty: ".intel-empty p", error: ".intel-empty button", fallback: ".intel-notice button",
          partial: "article > small" })[mode] ?? "article[data-topic=plan]").waitFor();
        assert.equal(reads, calls + 1);
        assert.doesNotMatch(await root.innerText(), /Waiting for a desktop/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.screenshot({ path: directory + "/" + language + "-" + width + "-" + mode + ".png" });
        if (mode === "social" || mode === "sync-error") {
          assert.equal(await root.locator("article").count(), 4);
          assert.equal(await root.locator("article > small").count(), 4);
          for (const author of ["OpenAIDevs", "sama", "thsottiaux"]) {
            assert.ok(await root.locator('a[href^="https://x.com/' + author + '/status/"]').count());
          }
          assert.equal(await root.locator(".intel-language, [role=switch]").count(), 0);
        } else if (mode === "resets") {
          await root.locator(".public-reset[data-reminder=due] button").click();
          await page.locator('nav a[href="#quota"]').click();
          await page.locator(".aq-reset .reset-clock").waitFor();
          assert.equal(await page.locator(".quota-resets").count(), 0);
          assert.equal(await page.locator(".aq-reset").count(), 1);
          assert.equal(await page.locator(".public-reset button").count(), 0);
          assert.equal(await page.locator(".aq meter").count(), 2);
          assert.equal(await page.locator(".aq .aq-row time").count(), 2);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          await page.screenshot({ path: directory + "/" + language + "-" + width + "-quota.png" });
          const reading = page.locator(".aq-reading").filter({ hasText: "30.12%" }).first();
          assert.equal(await page.locator(".aq meter").first().getAttribute("aria-valuetext"), "30.1235%");
          const numberToggle = reading.locator(".number-toggle");
          await numberToggle.click();
          const detail = reading.locator(".number-inline");
          assert.equal(await detail.locator("bdi").innerText(), "30.1235%");
          assert.ok(await detail.evaluate(el => {
            const row = el.closest(".aq-reading");
            return el.getBoundingClientRect().top >= row.querySelector(".number-toggle").getBoundingClientRect().bottom &&
              el.getBoundingClientRect().bottom <= document.querySelector(".al-shell > nav").getBoundingClientRect().top &&
              row.scrollWidth <= row.clientWidth && el.querySelector("button").offsetHeight >= 44;
          }));
          await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
            configurable: true, value: { writeText: async value => window.copied = value },
          }));
          await detail.locator("button").click();
          assert.equal(await page.evaluate(() => window.copied), "30.123456");
          await detail.locator("button").press("Escape");
          assert.equal(await numberToggle.getAttribute("aria-expanded"), "false");
          assert.ok(await numberToggle.evaluate(el => document.activeElement === el));
          const wallet = page.locator('.aq .number-toggle[aria-label="USD 117.71"]');
          await wallet.click();
          const amount = page.locator(".aq .number-inline");
          assert.equal(await amount.locator("bdi").innerText(), "USD 117.71");
          await page.screenshot({ path: directory + "/" + language + "-" + width + "-balance.png" });
          await amount.locator("button").click();
          assert.equal(await page.evaluate(() => window.copied), "117.7122044");
          await page.evaluate(() => localStorage.removeItem("arguslens.mobile.dismissedResets"));
          mode = "cards";
          await page.reload();
          const card = page.locator(".aq-grid article").first();
          const early = card.locator(".aq-reset");
          await early.waitFor();
          const checkWidth = async () => assert.equal(await page.evaluate(() =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll(".aq article, .aq-reset")].every(el => el.scrollWidth <= el.clientWidth)), true);
          assert.equal(await page.locator(".quota-resets").count(), 1);
          assert.equal(await page.locator(".quota-resets .reset-clock, .intel-grid").count(), 0);
          assert.equal(await page.locator(".aq-reset").count(), 1);
          assert.equal(await card.getAttribute("data-provider"), "Codex");
          assert.match(await early.innerText(), language === "zh" ? /12.*26.*19:00/ : /Dec 26.*7:00 PM/);
          assert.match(await early.innerText(), language === "zh" ? /1.*1.*9:00/ : /Jan 1.*9:00 AM/);
          assert.match(await early.innerText(), /Tibo.*thsottiaux/);
          assert.equal(await early.locator("a").getAttribute("rel"), "noopener noreferrer");
          assert.equal(await card.locator("meter").first().getAttribute("value"), "32");
          const wide = width >= 940;
          assert.equal(await page.locator(".aq-columns").isVisible(), wide);
          const columns = await page.locator(".aq-meter").evaluateAll(rows => rows.map(row => {
            const heading = row.closest("article").querySelector("h2").getBoundingClientRect();
            const value = row.querySelector(".aq-reading").getBoundingClientRect();
            const status = row.querySelector(".aq-status").getBoundingClientRect();
            return { value: value.left, status: status.left, stacked: value.top >= heading.bottom && status.top >= value.bottom };
          }));
          assert.equal(columns.length, 3);
          assert.ok(columns.every(row => row.stacked === !wide && row.value === columns[0].value &&
            row.status === columns[0].status && (!wide || row.status > row.value)));
          const source = early.locator("a");
          assert.ok(await source.evaluate(link => {
            const box = link.getClientRects()[0];
            return document.elementFromPoint(box.left + 2, box.top + 2)?.closest("a") === link;
          }));
          await checkWidth();
          const shot = name => page.screenshot({ animations: "disabled", path: directory + "/" + language + "-" + width + "-" + name + ".png" });
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await shot("expanded");
          // The reading area toggles the account unless it contains its own control.
          const meter = await card.locator("meter").first().boundingBox();
          await page.mouse.click(meter.x + meter.width / 2, meter.y + meter.height / 2);
          await card.locator('h2 button[aria-expanded="false"]').waitFor();
          assert.equal(await card.locator("meter").count(), 1);
          assert.equal(await page.locator('.aq-grid h2 button[aria-expanded="true"]').count(), 1);
          assert.equal(await early.locator(".reset-clock").count(), 1);
          assert.doesNotMatch(await early.innerText(), /Jan 1|America\/Toronto/);
          assert.match(await early.innerText(), /Tibo/);
          await checkWidth();
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await shot("collapsed");
          await page.locator(".aq-sort").click();
          await page.locator(".aq-options button").last().click();
          assert.equal(await card.locator("meter").first().getAttribute("value"), "8");
          assert.match(await early.innerText(), /168/);
          await checkWidth();
          const summary = page.locator(".quota-resets");
          const toggle = summary.locator(".reset-toggle");
          const dismiss = summary.locator(".reset-dismiss");
          const times = summary.locator("li time");
          assert.equal(await dismiss.isVisible(), false);
          await toggle.click();
          assert.match(await times.innerText(), language === "zh" ? /19:00/ : /By 7:00 PM/);
          const useSystemZone = async () => {
            await page.locator(".brand-trigger").click();
            await page.locator(".zone-picker > button").click();
            await page.locator('.zone-results button[value=""]').click();
            await page.locator(".brand-trigger").click();
          };
          await useSystemZone();
          assert.match(await early.innerText(), language === "zh" ? /12.*27.*8:00/ : /Dec 27.*8:00 AM/);
          assert.match(await times.innerText(), language === "zh" ? /8:00/ : /By 8:00 AM/);
          await dismiss.click();
          assert.equal(await summary.count(), 0);
          assert.equal(await early.locator(".reset-clock").count(), 1);
          await page.locator('nav a[href="#intelligence"]').click();
          await root.locator(".public-reset").waitFor();
          assert.equal(await root.locator(".public-reset button").count(), 0);
          await page.evaluate(() => localStorage.removeItem("arguslens.mobile.dismissedResets"));
          mode = "providers";
          await page.goto(origin + "/?sample=" + reads + "#quota");
          await page.locator(".aq-reset .reset-clock").nth(1).waitFor();
          await summary.locator('[hidden] li').nth(1).waitFor({state:"attached"});
          assert.equal(await toggle.getAttribute("aria-expanded"), "false");
          assert.match(await toggle.innerText(), /^2 /);
          assert.doesNotMatch(await summary.innerText(), /Codex|OpenCode Go/);
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await checkWidth();
          assert.equal(await summary.locator("button:visible").count(), 1);
          assert.equal(await summary.locator("a").count(), 0);
          await shot("providers");
          await toggle.click();
          assert.equal(await toggle.getAttribute("aria-expanded"), "true");
          assert.deepEqual(await summary.locator(".reset-name").allInnerTexts(), ["OpenCode Go", "Codex"]);
          await checkWidth();
          assert.deepEqual(await times.evaluateAll(list => list.map(el => el.dateTime)),
            ["2026-12-26T23:50:00.000Z", "2026-12-27T00:00:00.000Z"]);
          assert.match(await times.first().innerText(), language === "zh" ? /18:50/ : /Est\. 6:50 PM/);
          const rows = summary.locator("li button");
          assert.equal(await rows.count(), 2);
          assert.ok(await rows.evaluateAll(buttons => buttons.every(button =>
            button.offsetHeight >= 44 && button.offsetWidth === button.closest(".quota-resets").clientWidth)));
          const last = await rows.last().boundingBox();
          assert.ok((await dismiss.boundingBox()).y >= last.y + last.height);
          assert.ok(await rows.evaluateAll(buttons => buttons.every(button => {
            const [name, time, arrow] = [...button.children].map(el => el.getBoundingClientRect());
            return name.right < time.left && time.right < arrow.left && arrow.right <= button.getBoundingClientRect().right;
          })));
          await shot("providers-open");
          await toggle.click();
          assert.equal(await summary.locator("li:visible").count(), 0);
          await toggle.click();
          await dismiss.click();
          assert.equal(await summary.count(), 0);
          assert.equal(await page.locator(".aq-reset .reset-clock").count(), 2);
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await shot("providers-dismissed");
          await page.reload();
          await page.locator(".aq-reset .reset-clock").nth(1).waitFor();
          assert.equal(await summary.count(), 0);
          mode = "revised";
          await page.reload();
          await summary.locator('[hidden] li').waitFor({state:"attached"});
          assert.match(await toggle.innerText(), /^1 /);
          await toggle.click();
          assert.deepEqual(await summary.locator(".reset-name").allInnerTexts(), ["Codex"]);
          assert.equal(await times.getAttribute("datetime"), "2026-12-27T00:10:00.000Z");
          await page.locator('nav a[href="#intelligence"]').click();
          await root.locator(".public-reset[data-reminder=due]").waitFor();
          await page.evaluate(() => localStorage.removeItem("arguslens.mobile.dismissedResets"));
          mode = "overnight";
          await page.goto(origin + "/?sample=" + reads + "#quota");
          await times.nth(5).waitFor({state:"attached"});
          await toggle.click();
          // Check the localized day labels and clock formats, including the Toronto midnight boundary.
          const today = language === "zh" ? "\u4eca\u5929" : "Today";
          const tomorrow = language === "zh" ? "\u660e\u5929" : "Tomorrow";
          const later = language === "zh" ? "12\u670828\u65e5" : "Dec 28";
          const days = summary.locator(".reset-date");
          assert.deepEqual(await days.allInnerTexts(), [today, today, tomorrow, tomorrow, later, later]);
          assert.match(await times.nth(2).innerText(), language === "zh" ? /09:30$/ : /Est\. 9:30 AM$/);
          assert.match(await times.nth(3).innerText(), language === "zh" ? /16:00$/ : /By 4:00 PM$/);
          assert.ok(await times.evaluateAll(elements => elements.every(el => {
            const {height, right} = el.getBoundingClientRect();
            return height <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)) &&
              right < el.nextElementSibling.getBoundingClientRect().left &&
              el.parentElement.scrollWidth <= el.parentElement.clientWidth;
          })));
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await checkWidth();
          await shot("overnight");
          await useSystemZone();
          // In Shanghai it is already Dec 27 and the morning forecast falls on the same day.
          assert.deepEqual((await days.allInnerTexts()).slice(0, 4), [today, today, today, tomorrow]);
          mode = "navigation";
          await page.goto(origin + "/?sample=" + reads + "#quota");
          await page.locator(".aq-reset .reset-clock").nth(2).waitFor();
          await toggle.click();
          const jump = async (name, keyboard = false) => {
            const button = summary.getByRole("button", { name });
            await page.locator(".aq").evaluate(node => node.scrollIntoView());
            if (keyboard) await button.press("Enter");
            else await button.locator("time").click();
            const selected = page.locator('.aq-grid article:has(h2 button:focus)');
            await selected.waitFor();
            assert.equal(await selected.getAttribute("data-provider"), name);
            assert.equal(await selected.locator("h2 button").getAttribute("aria-expanded"), "true");
            await selected.locator("h2 svg").evaluate(icon => Promise.all(icon.getAnimations().map(a => a.finished)));
            assert.ok(await selected.evaluate(node => {
              const top = node.querySelector("h2").getBoundingClientRect();
              return top.top >= document.querySelector(".aq .monitor-toolbar").getBoundingClientRect().bottom &&
                top.bottom < document.querySelector(".al-shell > nav").getBoundingClientRect().top;
            }));
            assert.equal(new URL(page.url()).hash, "#quota");
            assert.equal(await toggle.getAttribute("aria-expanded"), "false");
            assert.equal(await summary.locator(".reset-providers").isHidden(), true);
            assert.match(await toggle.innerText(), /^2 /);
            assert.equal(await dismiss.isVisible(), false);
            return selected;
          };
          assert.equal(await page.locator('.aq h2 button[aria-expanded=true]').count(), 0);
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await shot("jump-list");
          await jump("Codex");
          assert.equal(await page.locator('.aq h2 button[aria-expanded=true]').count(), 1);
          await shot("jump-codex");
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await shot("jump-return");
          await toggle.click();
          await jump("Codex", true);
          await page.locator(".aq-sort").click();
          await page.locator(".aq-options button").last().click();
          await page.locator(".aq").evaluate(node => node.scrollIntoView());
          await toggle.click();
          const go = await jump("OpenCode Go");
          assert.equal(await go.locator("meter").first().getAttribute("value"), "60");
          assert.equal(await page.locator('.aq h2 button[aria-expanded=true]').count(), 2);
          await checkWidth();
          await shot("jump-go");
          for (mode of ["morning", "expired"]) {
            await page.goto(origin + "/?sample=" + reads + "#quota");
            const codex = page.locator('.aq article[data-provider="Codex"]');
            await codex.waitFor();
            if (mode === "morning") {
              await codex.locator(".reset-clock").waitFor();
              assert.match(await codex.innerText(), language === "zh" ? /12.*27.*19:00/ : /Dec 27.*7:00 PM/);
              assert.equal(await summary.count(), 1);
            } else {
              assert.equal(await page.locator(".aq-reset,.quota-resets").count(), 0);
            }
            assert.equal(await codex.locator("meter").getAttribute("value"), "89");
            await checkWidth();
            await codex.evaluate(node => node.scrollIntoView({block: "center"}));
            await shot(mode);
          }
          if (width === 390) {
            for (mode of ["multiple", "elapsed", "cancelled", "recovered", "none"]) {
              await page.goto(origin + "/?sample=" + reads + "#quota");
              const codex = page.locator('.aq article[data-provider="Codex"]');
              await codex.waitFor();
              if (mode === "multiple") {
                await codex.locator(".reset-clock").nth(1).waitFor();
                assert.equal(await page.locator(".quota-resets").count(), 1);
                assert.match(await toggle.innerText(), /^1 /);
                await toggle.click();
                assert.deepEqual(await summary.locator(".reset-name").allInnerTexts(), ["Codex"]);
                await dismiss.click();
                assert.equal(await page.locator(".quota-resets").count(), 0);
                assert.equal(await codex.locator(".reset-clock").count(), 2);
                await page.context().setOffline(true);
                await codex.locator('[data-reset=cached]').first().waitFor();
                assert.equal(await codex.locator(".reset-clock").count(), 0);
                await shot("offline");
                await page.context().setOffline(false);
                continue;
              }
              if (mode === "recovered" || mode === "none") assert.equal(await codex.locator(".aq-reset").count(), 0);
              else await codex.locator('[data-reset="' + mode + '"]').waitFor();
              assert.equal(await page.locator(".aq .reset-clock, .quota-resets[data-reminder]").count(), 0);
              if (mode === "cancelled") {
                await toggle.click();
                assert.equal(await times.count(), 0);
                await dismiss.click();
                assert.equal(await summary.count(), 0);
              }
              assert.equal(await codex.locator("meter").last().getAttribute("value"), mode === "recovered" ? "100" : "32");
              await page.locator(".aq").evaluate(node => node.scrollIntoView());
              await shot(mode);
            }
            await page.evaluate(() => localStorage.removeItem("arguslens.mobile.dismissedResets"));
          }
        } else if (mode === "ready") {
          assert.equal(await root.locator("article").count(), 3);
          const first = root.locator("article").first();
          const source = first.locator("header a");
          assert.equal(await source.getAttribute("href"), "https://openai.com/index/sample");
          assert.equal(await source.getAttribute("rel"), "noopener noreferrer");
          const time = first.locator(".intel-time");
          await time.click();
          assert.equal(await first.locator(".intel-history li").count(), 1);
          await time.click();
          assert.equal(await first.locator(".intel-history").count(), 0);
          assert.equal(await first.locator(".intel-excerpt button").count(), 0);
          const excerpt = root.locator("article[data-topic=plan] .intel-excerpt");
          const expand = excerpt.locator("button");
          assert.equal(await expand.getAttribute("aria-expanded"), "false");
          const height = (await excerpt.locator("p").boundingBox()).height;
          await expand.click();
          assert.equal(await expand.getAttribute("aria-expanded"), "true");
          assert.ok((await excerpt.locator("p").boundingBox()).height > height);
          await expand.click();
          assert.equal(await expand.getAttribute("aria-expanded"), "false");
          const toggle = root.getByRole("switch");
          const headline = root.locator("article h3").first();
          const english = "Introducing the Atlas model";
          if (language === "zh") {
            assert.equal(await headline.innerText(), "Atlas \u65b0\u6a21\u578b");
            assert.equal(await root.locator("article p").first().innerText(), "\u5f00\u53d1\u8005\u9884\u89c8");
            const original = first.locator(".intel-heading .intel-language");
            const bounds = await time.boundingBox();
            assert.ok(bounds.y + bounds.height <= (await original.boundingBox()).y);
            await original.click();
            assert.equal(await headline.innerText(), english);
            await original.click();
            await toggle.click();
            await page.reload();
            await headline.waitFor();
            assert.equal(await headline.innerText(), english);
            assert.equal(await toggle.getAttribute("aria-checked"), "false");
            await toggle.click();
            assert.equal(await headline.innerText(), "Atlas \u65b0\u6a21\u578b");
          } else {
            assert.equal(await toggle.count(), 0);
            assert.equal(await root.locator(".intel-language").count(), 0);
            assert.equal(await headline.innerText(), english);
          }
          await root.locator(".intel-shortcuts button").nth(1).click();
          assert.equal(await root.locator("article").count(), 1);
          await root.locator(".intel-open").click();
          await root.locator("dialog[open]").waitFor();
          assert.equal(await root.locator("dialog[open]").evaluate(el => el.scrollWidth <= el.clientWidth), true);
          await page.keyboard.press("Escape");
        } else if (mode === "error") {
          mode = "ready";
          await root.locator(".intel-empty button").click();
          await root.locator("article[data-topic=plan]").waitFor();
          assert.equal(reads, calls + 2);
        } else if (mode === "fallback") {
          assert.match(await root.innerText(), /Legacy news/);
        }
      }
    }
    console.log(language, reads, "public reads across four viewport sizes");
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
