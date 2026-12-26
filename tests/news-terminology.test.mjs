// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from "node:assert/strict";
import test from "node:test";
import { protectTerms } from "../supabase/functions/cloud-intelligence/terms.ts";
import { translateNext } from "../supabase/functions/cloud-intelligence/translate.ts";

test("Keep model spelling, versions, product phrases and technical terms intact after reordering", () => {
  const name = "GPT\u20116.2 Cyber";
  const text = "Introducing " + name + " and cyber-critical models in Daybreak";
  const { masked, restore } = protectTerms(text);
  assert.equal(masked, "Introducing X0 and X1 in X2");
  // Simulate a reordered Chinese response without spaces.
  assert.equal(restore("\u5728X2\u63a8\u51faX0\u548cX1"),
    "\u5728 Daybreak \u63a8\u51fa " + name + " \u548c cyber-critical models");
  for (const phrase of ["ChatGPT for Financial Services", "GPT-6.3 Astra", "Gemini Helium",
    "Gemini 2.5 Flash", "Claude Opus 4.5", "Cursor Router", "Agent SDK", "DeepSeek-R1",
    "binary reverse engineering", "OpenAI", "MCP", "GitHub", "Nano Banana 3"]) {
    const entry = protectTerms(phrase);
    assert.equal(entry.masked, "X0", phrase);
    assert.equal(entry.restore(entry.masked), phrase);
    assert.equal(entry.needsTranslation, false);
  }
});

test("Reject corrupted markers and keep reservations within the original byte budget", () => {
  const entry = protectTerms("ChatGPT uses GPT-6.3 Astra");
  for (const invalid of ["X1", "X0 X1 X1", "X0 X2", "X0 x1", "X0 X11"]) {
    assert.throws(() => entry.restore(invalid));
  }
  const source = "X1 and API with AI";
  const other = protectTerms(source);
  assert.equal(other.restore(other.masked), source);
  assert.ok(Buffer.byteLength(other.masked) <= Buffer.byteLength(source));
  assert.throws(() => protectTerms("AI ".repeat(20)));
});

test("Skip term-only headlines and never save a damaged summary", async () => {
  const original = { title: "Gemini Helium", description: "Use Gemini Helium with an API" };
  const calls = [];
  await assert.rejects(translateNext({ url: "https://example.test", key: "fixture" }, async url => {
    if (url.endsWith("claim_news_translation")) return Response.json(original);
    calls.push(new URL(url).searchParams.get("q"));
    return Response.json({ responseStatus: 200, responseData: { translatedText: "X0" } });
  }), /Missing translation marker/);
  assert.deepEqual(calls, ["Use X0 with an X1"]);
});
