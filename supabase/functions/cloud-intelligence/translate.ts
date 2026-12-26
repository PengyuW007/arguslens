// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { protectTerms } from "./terms.ts";

type Config = { url: string; key: string };
const encoder = new TextEncoder();

// MyMemory accepts at most 500 UTF-8 bytes per segment. Prefer sentence boundaries.
export function segments(text: string) {
  const parts: string[] = [];
  while (encoder.encode(text).length > 500) {
    let size = 0, prefix = "", boundary = 0;
    for (const char of text) {
      size += encoder.encode(char).length;
      if (size > 500) break;
      prefix += char;
      if (/\s/u.test(char) && size > 250) boundary = prefix.length;
    }
    const end = boundary || prefix.length;
    parts.push(text.slice(0, end));
    text = text.slice(end);
  }
  if (text) parts.push(text);
  return parts;
}

export async function translateNext(config: Config, request: typeof fetch) {
  const signal = AbortSignal.timeout(6500);
  const options = { signal, redirect: "error", credentials: "omit" } as const;
  async function rpc(name: string, body: object) {
    const response = await request(config.url + "/rest/v1/rpc/" + name, {
      ...options, method: "POST", headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error("Translation storage unavailable");
    return response;
  }
  const original = await (await rpc("claim_news_translation", {})).json();
  if (!original) return;
  async function translate(text: string) {
    const { masked, restore, needsTranslation } = protectTerms(text);
    if (!needsTranslation) return text;
    const result = [];
    for (const part of segments(masked)) {
      const params = new URLSearchParams({ q: part, langpair: "en|zh-CN" });
      const response = await request("https://api.mymemory.translated.net/get?" + params, options);
      if (!response.ok) throw Error("Translation unavailable");
      const data = await response.json();
      const value = data?.responseData?.translatedText;
      if (data?.quotaFinished || Number(data?.responseStatus) !== 200 ||
          typeof value !== "string" || !value.trim() || /MYMEMORY WARNING|https?:\/\//i.test(value))
        throw Error("No usable translation");
      result.push(value.trim());
    }
    return restore(result.join(""));
  }
  const headline = await translate(original.title);
  const summary = await translate(original.description);
  if (!/\p{Script=Han}/u.test(headline + summary)) return;
  await rpc("save_news_translation", { original, headline, summary });
}
