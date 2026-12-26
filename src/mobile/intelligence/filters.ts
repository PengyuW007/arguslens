// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { calendarIn, localDay } from "../../shared/calendar.ts";
import { activeReset, eventState, type Item, type Topic } from "./feed.ts";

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

export const providerOf = (item: Item) => item.provider?.trim() || "Unspecified";

export function initialFilters(now: number, zone?: string): Filters {
  return { types: [], providers: [], states: [], range: "All time", from: localDay(now, -6, zone), to: localDay(now, 0, zone) };
}

export function dateError(filters: Filters, now: number, zone?: string) {
  if (filters.range !== "Custom") return "";
  const { from, to } = filters;
  if (!from || !to) return "Choose both dates.";
  if ([from, to].some(date => !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
    return "Enter valid dates with four-digit years.";
  }
  if (from > to) return "Start date must be on or before the end date.";
  if (to > localDay(now, 0, zone)) return "Choose dates on or before the snapshot date.";
  return "";
}

export function dateBounds({range, from, to}: Filters, now: number, zone?: string) {
  if (range === "All time") return;
  if (range === "Custom") return {start:from, end:to};
  const days = range === "Today" ? 1 : range === "Last 7 days" ? 7 : 30;
  const day = calendarIn(zone);
  return {start:day(now, 1 - days), end:day(now)};
}

export function matchesFilters(filters: Filters, now: number, zone?: string) {
  const { types, providers, states } = filters;
  const day = calendarIn(zone);
  const bounds = dateBounds(filters, now, zone);
  if (dateError(filters, now, zone)) return () => false;
  return (item: Item) => {
    const updated = item.changes[0].at;
    if (!Number.isFinite(updated) || updated > now) return false;
    if (bounds) {
      const date = day(updated);
      if (date < bounds.start || date > bounds.end) return false;
    }
    return (!types.length || types.includes(item.topic)) &&
      (!providers.length || providers.includes(providerOf(item))) &&
      (!states.length || states.includes(activeReset(item, now) ? "Active" : eventState(item, now)));
  };
}

// The policy category includes forecasts and public plan announcements.
export function matchesCategory(filters: Filters, now: number, zone?: string) {
  return matchesFilters(filters.types.includes("plan")
    ? {...filters, types:[...filters.types, "forecast"]}
    : filters, now, zone);
}
