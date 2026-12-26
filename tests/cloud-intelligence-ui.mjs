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
      if (path === "/auth/v1/token") return route.fulfill({ json: {
        user: { id: owner }, access_token: "private-fixture", refresh_token: "fixture", expires_in: 3600,
      } });
      const now = mode === "resets" ? Date.parse("2026-12-26T23:40Z") : Date.now();
      if (path === "/rest/v1/rpc/read_monitor") {
        const devices = mode !== "fallback" ? [] : [{ device: "test", platform: "Mac", received: now,
          payload: { collected: now, meters: [], tasks: [], updates: [
            { topic: "product", source: "Desktop", title: "Legacy news", at: now - 900000 },
          ] } }];
        if (mode === "resets") devices.push({ device: "test", platform: "Mac", received: now - 240000,
          payload: { tasks: [], collected: now - 240000, meters: [{ id: "codex", at: now - 240000,
            rows: [5,168].map(hours => ({ value: 30, period: "hours", hours, reset: now + hours * 3600000 })) }] } });
        return route.fulfill({ json: { owner, now, devices } });
      }
      if (path === "/rest/v1/rpc/read_public_intelligence") {
        reads++;
        if (url.search || req.method() !== "GET" || req.headers().authorization || req.headers().apikey !== key)
          errors.push("Unexpected public request");
        if (mode === "error" || mode === "fallback") return route.fulfill({ status: 404 });
        const sources = Object.fromEntries(["OpenAI", "Cursor", "Gemini"].map(source =>
          [source, { checked: now - 60000, failed: mode === "partial" && source === "OpenAI" }]));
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
        const resets = mode === "resets" ? { checked: now, failed: false, posts: [{
          url: "https://x.com/thsottiaux/status/2136595292728484104", reply: true, at: Date.parse("2026-12-25T22:49Z"),
          text: "A second Codex reset tomorrow by 4pm PST." }] } : undefined;
        return route.fulfill({ json: { now, sources, items, resets } });
      }
      return route.fulfill({ status: 404 });
    });
    for (const [width, height] of [[320, 640], [390, 844], [940, 650], [1250, 820]]) {
      await page.setViewportSize({ width, height });
      for (mode of ["ready", "long", "empty", "partial", "fallback", "error", "resets"]) {
        const calls = reads;
        await page.goto(origin + "/?sample=" + calls + "#intelligence");
        const root = page.locator(".mobile-intelligence");
        await root.locator(({ resets: ".public-reset", empty: ".intel-empty p", error: ".intel-empty button", fallback: ".intel-notice button",
          partial: "article > small" })[mode] ?? "article[data-topic=plan]").waitFor();
        assert.equal(reads, calls + 1);
        assert.doesNotMatch(await root.innerText(), /Waiting for a desktop/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.screenshot({ path: directory + "/" + language + "-" + width + "-" + mode + ".png" });
        if (mode === "resets") {
          await root.locator(".public-reset[data-reminder=due] button").click();
          await page.locator('nav a[href="#quota"]').click();
          await page.locator(".quota-resets .reset-clock").waitFor();
          assert.equal(await page.locator(".public-reset button").count(), 0);
          assert.equal(await page.locator(".aq meter").count(), 2);
          assert.equal(await page.locator(".aq .aq-row time").count(), 2);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          await page.screenshot({ path: directory + "/" + language + "-" + width + "-quota.png" });
          await page.evaluate(() => localStorage.removeItem("arguslens.mobile.dismissedResets"));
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
