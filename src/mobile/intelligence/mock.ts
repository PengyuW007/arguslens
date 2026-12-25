// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import type { Snapshot } from "./feed.ts";

export function readIntelligence(): Snapshot {
  const now = Date.UTC(2026, 11, 24, 12);
  const hour = 3600000;
  const ago = (minutes: number, note: string) => ({ at: now - minutes * 60000, note });
  const personal = { provider: "OpenAI", title: "OpenAI Personal", period: "5h", device: "MacBook Pro", source: "OpenAI quota reading" };
  const max = { provider: "Anthropic", title: "Anthropic Max", period: "Weekly", device: "Windows PC", source: "Anthropic announcement and quota reading" };
  return { now, items: [
    { ...personal, id: "low", topic: "alert", remaining: 8, official: now + 2 * hour,
      changes: [ago(0, "8% remains, below the 10% threshold. Only a new reading can confirm recovery.")] },
    { ...max, id: "early", topic: "forecast", remaining: 46, official: now + 18 * hour,
      estimate: now + 6 * hour, changes: [
        ago(12, "The revised announcement suggests 18:00 UTC. The provider still lists 06:00 UTC tomorrow."),
        ago(55, "The first estimate was 20:00 UTC today.")] },
    { id: "model", topic: "model", provider: "Atlas", title: "Atlas Mini launches", source: "Atlas · Release notes",
      description: "A compact model for code review is now in preview.",
      changes: [ago(35, "Preview access is rolling out to selected accounts.")] },
    { id: "product", topic: "product", provider: "Atlas", title: "Usage reports add CSV export", source: "Atlas · Product changelog",
      description: "Download weekly usage by workspace from the Atlas dashboard.",
      changes: [ago(180, "Workspace admins can export the last four weeks.")] },
    { ...personal, id: "previous", topic: "alert", recovered: true, remaining: 98, official: now - 3 * hour,
      changes: [ago(479, "A new reading confirmed 98% remaining."), ago(500, "Quota dropped to 6%.")] },
    { ...max, id: "withdrawn", topic: "forecast", cancelled: true, remaining: 21,
      official: now - 246 * hour, estimate: now - 249 * hour,
      changes: [ago(15000, "The provider withdrew the early reset."), ago(15100, "A reset was expected three hours early.")] },
    { ...personal, id: "elapsed", topic: "forecast", remaining: 12, official: now - 13 * hour,
      estimate: now - 14 * hour, changes: [ago(950, "A reset was expected one hour early. No reading confirmed it.")] },
  ] };
}
