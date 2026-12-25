import React, { useState } from "react";
import { groupFeed, status, type Item, type Snapshot } from "./feed";
import { initialFilters, matchesFilters } from "./filters";
import { FilterBar, FilterPanel } from "./FilterPanel";
import { readIntelligence } from "./mock";
import "./style.css";

const paths = {
  alert: "M12 3 2 21h20ZM12 9v5m0 3v.5",
  forecast: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2",
  model: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10",
  product: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6",
};
const stamp = (time: number) => new Date(time).toLocaleString("en-GB", {
  timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
}) + " UTC";

function Card({ item, now, past }: { item: Item; now: number; past: boolean }) {
  const minutes = Math.floor((now - item.changes[0].at) / 60000);
  const age = minutes < 1 ? "Now" : minutes < 60 ? minutes + "m ago" :
    minutes < 1440 ? Math.floor(minutes / 60) + "h ago" : stamp(item.changes[0].at);
  const resets = "official" in item && <>
    {item.topic === "forecast" && <p className="intel-estimate">Estimated reset <b>{stamp(item.estimate)}</b></p>}
    <p>Official reset <b>{stamp(item.official)}</b></p>
  </>;
  return <article data-topic={past ? "past" : item.topic}>
    <header>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[item.topic]} /></svg>
      {status(item, now)}<small>{age}</small>
    </header>
    <div className="intel-heading">
      <h3>{item.title}{"period" in item && <span> · {item.period}</span>}</h3>
      {!past && "remaining" in item && <strong>{item.remaining}% <span>left</span></strong>}
    </div>
    {!past && "remaining" in item && <>
      <meter aria-label="Quota remaining" value={item.remaining} max={100} />
      {resets}
      {item.topic === "alert" && <p>{item.official > now ?
        `Reset in ${Math.ceil((item.official - now) / 3600000)}h` :
        "Reset time passed. Recovery is unconfirmed."}</p>}
      {item.topic === "forecast" && <p>
        {item.estimate < item.official && `${(item.official - item.estimate) / 3600000}h early · `}
        Recovery is unconfirmed.
      </p>}
    </>}
    {"description" in item && <p>{item.description}</p>}
    {past && <p>{item.changes[0].note}</p>}
    <details>
      <summary>Source &amp; history</summary>
      <b>{"device" in item && item.source === item.device ? "Quota reading" : item.source}</b>
      {past && resets}
      <ol>
        {item.changes.map((change, index) => <li key={index}>
          <small>{stamp(change.at)}</small>{change.note}
        </li>)}
      </ol>
    </details>
  </article>;
}

export default function Intelligence({ snapshot: supplied }: { snapshot?: Snapshot } = {}) {
  const snapshot = supplied ?? readIntelligence();
  const [filters, apply] = useState(() => initialFilters(snapshot.now));
  const feed = groupFeed(snapshot, "all");
  const matches = matchesFilters(filters, snapshot.now);
  const active = feed.active.filter(matches);
  const news = feed.news.filter(matches);
  const history = feed.history.filter(matches);
  const count = active.length + news.length + history.length;
  return <section className="mobile-intelligence">
    <div className="intel-toolbar">
      <h1>Intelligence</h1>
      <FilterPanel items={[...feed.active, ...feed.news, ...feed.history]} now={snapshot.now} filters={filters} apply={apply} />
      <FilterBar now={snapshot.now} filters={filters} apply={apply} />
    </div>
    {!snapshot.error && <div className="intel-summary">
      <small aria-live="polite">{count} {count === 1 ? "update" : "updates"}</small>
      <small>{supplied ? "As of" : "Sample ·"} <time dateTime={new Date(snapshot.now).toISOString()}>
        {stamp(snapshot.now)}
      </time></small>
    </div>}
    {snapshot.error ? <p role="alert">{snapshot.error}</p> :
      !count ? <div className="intel-empty" role="status">
        <h2>No matching updates</h2>
        {snapshot.items.length > 0 && <button onClick={() => apply(initialFilters(snapshot.now))}>Reset filters</button>}
      </div> :
      ([["Active", active], ["Latest updates", news], ["History", history]] as const).map(([label, items]) =>
        items.length > 0 && <section key={label}>
          <h2>{label} <span>{items.length}</span></h2>
          <div className="intel-grid">{items.map((item, index) =>
            <Card key={JSON.stringify([item.id, index])} item={item} now={snapshot.now} past={items === history} />)}</div>
        </section>)}
  </section>;
}
