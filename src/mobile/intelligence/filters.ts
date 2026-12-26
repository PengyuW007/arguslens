// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { eventState, type Item, type Topic } from "./feed.ts";

export const states = ["Active", "Recovered", "Expired", "Cancelled", "Published"] as const;
export const presets = ["Today", "Last 7 days", "Last 30 days", "All time"] as const;

export type Filters = {
  types: Topic[];
  providers: string[];
  states: (typeof states)[number][];
  range: (typeof presets)[number] | "Custom";
  from: string;
  to: string;
};

const day = 86400000;
export const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
export const providerOf = (item: Item) => item.provider?.trim() || "Unspecified";

export function initialFilters(now: number): Filters {
  return { types: [], providers: [], states: [], range: "All time", from: utcDay(now - 6 * day), to: utcDay(now) };
}

export function dateError(filters: Filters, now: number) {
  if (filters.range !== "Custom") return "";
  const { from, to } = filters;
  if (!from || !to) return "Choose both dates.";
  if ([from, to].some(date => !Number.isFinite(Date.parse(date)) || utcDay(Date.parse(date)) !== date)) {
    return "Enter valid dates with four-digit years.";
  }
  if (from > to) return "Start date must be on or before the end date.";
  if (to > utcDay(now)) return "Choose dates on or before the snapshot date.";
  return "";
}

export function matchesFilters(filters: Filters, now: number) {
  const { types, providers, states, range, from, to } = filters;
  const days = range === "Today" ? 1 : range === "Last 7 days" ? 7 : 30;
  const start = range === "All time" ? -Infinity :
    range === "Custom" ? Date.parse(from) : Date.parse(utcDay(now)) - (days - 1) * day;
  const end = range === "Custom" ? Date.parse(to) + day : Infinity;
  return (item: Item) => {
    const updated = item.changes[0].at;
    return updated >= start && updated < end && updated <= now &&
      (!types.length || types.includes(item.topic)) &&
      (!providers.length || providers.includes(providerOf(item))) &&
      (!states.length || states.includes(eventState(item, now)));
  };
}

// The policy category includes forecasts and public plan announcements.
export function matchesCategory(filters: Filters, now: number) {
  return matchesFilters(filters.types.includes("plan")
    ? {...filters, types:[...filters.types, "forecast"]}
    : filters, now);
}
