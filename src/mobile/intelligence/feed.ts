export const topics = {
  alert: "Alerts",
  forecast: "Forecasts",
  model: "Models",
  product: "Products",
} as const;

export type Topic = keyof typeof topics;
type Revision = { at: number; note: string };
type Base = {
  id: string;
  title: string;
  source: string;
  changes: [Revision, ...Revision[]];
};
type Window = {
  device: string;
  period: string;
  remaining: number;
  official: number;
};
export type Item = Base & (
  | (Window & { topic: "alert"; recovered?: boolean })
  | (Window & { topic: "forecast"; estimate: number; cancelled?: boolean })
  | { topic: "model" | "product"; description: string }
);
export type Snapshot = { now: number; items: Item[]; error?: string };

export function status(item: Item, now: number) {
  if (item.topic === "alert") {
    if (item.recovered) return "Recovered";
    return item.official <= now ? "Awaiting reading" : "Low quota";
  }
  if (item.topic === "forecast") {
    if (item.cancelled) return "Cancelled";
    if (item.estimate <= now) return "Expired";
    return item.changes.length > 1 ? "Revised forecast" : "Reset forecast";
  }
  return item.topic === "model" ? "Model release" : "Product update";
}

export function groupFeed(snapshot: Snapshot, filter: Topic | "all") {
  const groups = { active: [] as Item[], news: [] as Item[], history: [] as Item[] };
  for (const item of snapshot.items) {
    if (filter !== "all" && item.topic !== filter) continue;
    const state = status(item, snapshot.now);
    if (["Recovered", "Cancelled", "Expired"].includes(state)) groups.history.push(item);
    else if (item.topic === "product" || item.topic === "model") groups.news.push(item);
    else groups.active.push(item);
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => (list === groups.active ? Number(b.topic === "alert") - Number(a.topic === "alert") : 0) ||
      b.changes[0].at - a.changes[0].at);
  }
  return groups;
}
