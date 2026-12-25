import React, { useState } from "react";
import { groupFeed, status, topics, type Item, type Snapshot, type Topic } from "./feed";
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
  return <article data-topic={past ? "past" : item.topic}>
    <header>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[item.topic]} /></svg>
      {status(item, now)}<small>{age}</small>
    </header>
    <h3>{item.title}{"period" in item && <span> · {item.period}</span>}</h3>
    {!past && "remaining" in item && <>
      <div className="intel-value"><strong>{item.remaining}%</strong> left
        {item.topic === "forecast" && <b>{(item.official - item.estimate) / 3600000}h early</b>}
      </div>
      <meter aria-label="Quota remaining" value={item.remaining} max={100} />
      {item.topic === "forecast" && <p className="intel-estimate">Estimated reset <b>{stamp(item.estimate)}</b></p>}
      <p>Official reset <b>{stamp(item.official)}</b></p>
      {item.topic === "alert" && <p>{item.official > now ?
        `Reset in ${Math.ceil((item.official - now) / 3600000)}h` :
        "Reset time passed. Recovery is unconfirmed."}</p>}
      {item.topic === "forecast" && <p>Recovery is unconfirmed.</p>}
    </>}
    {"description" in item && <p>{item.description}</p>}
    {past && <p>{item.changes[0].note}</p>}
    <details>
      <summary>Source &amp; history</summary>
      <b>{"device" in item && item.source === item.device ? "Quota reading" : item.source}</b>
      {item.changes.map(change => <p key={change.at}><small>{stamp(change.at)}</small>{change.note}</p>)}
    </details>
  </article>;
}

export default function Intelligence({ snapshot: supplied }: { snapshot?: Snapshot } = {}) {
  const snapshot = supplied ?? readIntelligence();
  const [filter, select] = useState<Topic | "all">("all");
  const { active, news, history } = groupFeed(snapshot, filter);
  return <section className="mobile-intelligence">
    <h1>Intelligence</h1>
    <small>{supplied ? "As of" : "Sample data ·"} {stamp(snapshot.now)}</small>
    <div role="group" aria-label="Filter by category">
      {(["all", ...Object.keys(topics)] as (Topic | "all")[]).map(key =>
        <button type="button" key={key} aria-pressed={filter === key} onClick={() => select(key)}>
          {key === "all" ? "All" : topics[key]}
        </button>)}
    </div>
    {snapshot.error ? <p role="alert">{snapshot.error}</p> :
      !active.length && !news.length && !history.length ? <p role="status">No matching updates.</p> :
      ([["Active", active], ["Latest updates", news], ["History", history]] as const).map(([label, items]) =>
        items.length > 0 && <section key={label}>
          <h2>{label} <span>{items.length}</span></h2>
          <div className="intel-grid">{items.map((item, index) =>
            <Card key={JSON.stringify([item.id, index])} item={item} now={snapshot.now} past={items === history} />)}</div>
        </section>)}
  </section>;
}
