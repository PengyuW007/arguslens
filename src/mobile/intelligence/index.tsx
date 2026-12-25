// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../../shared/count'
import {useLabels} from "../language";
import React, { useState } from "react";
import { forecastLead, groupFeed, status, type Item, type Snapshot } from "./feed";
import { initialFilters, matchesFilters } from "./filters";
import { FilterBar, FilterPanel } from "./FilterPanel";

import "./style.css";

const paths = {
  alert: "M12 3 2 21h20ZM12 9v5m0 3v.5",
  forecast: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2",
  model: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10",
  product: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6",
};


function Card({ item, now, past }: { item: Item; now: number; past: boolean }) {
  const {t, stamp, number, language} = useLabels();
  const lead = item.topic === "forecast" && forecastLead(item.official - item.estimate, t);
  const news = item.topic === "model" || item.topic === "product";
  // Synced posts carry one text field, with no headline boundary.
  const post = news && item.post;
  const body = news && (post ? item.title : item.description);
  const minutes = Math.floor((now - item.changes[0].at) / 60000);
  const age = minutes < 1 ? t("Now") : minutes < 60 ? t("{n}m ago", {n:minutes}) :
    minutes < 1440 ? t("{n}h ago", {n:Math.floor(minutes / 60)}) : stamp(item.changes[0].at);
  const resets = "official" in item && Number.isFinite(item.official) && <>
    {item.topic === "forecast" && <p className="intel-estimate">{t("Estimated reset")} <b>{stamp(item.estimate)}</b></p>}
    <p>{t("Official reset")} <b>{stamp(item.official)}</b></p>
  </>;
  return <article data-topic={past ? "past" : item.topic}>
    <header>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[item.topic]} /></svg>
      {t(status(item, now))}<small>{age}</small>
    </header>
    {!post && <div className="intel-heading">
      <h3>{item.title}{"period" in item && <span> · {t(item.period)}</span>}</h3>
      {!past && "remaining" in item && <strong>{language === "zh" && <span>{t("left")} </span>}{item.topic==="alert" && item.currency ? item.currency+" "+number(item.remaining) : number(item.remaining)+"%"}{language === "en" && <span> left</span>}</strong>}
    </div>}
    {!past && "remaining" in item && <>
      {!(item.topic==="alert" && item.currency) && <meter aria-label={t("Quota remaining")} value={item.remaining} max={100} />}
      {resets}
      {item.topic === "alert" && Number.isFinite(item.official) && <p>{item.official > now ?
        t("Reset in {n}h", {n:Math.ceil((item.official - now) / 3600000)}) :
        t("Reset time passed. Recovery is unconfirmed.")}</p>}
      {item.topic === "forecast" && <p>
        {lead && lead + " · "}
        {t("Recovery is unconfirmed.")}
      </p>}
    </>}
    {body && body.trim() && (post || body.trim() !== item.title.trim()) && <p dir="auto">{body}</p>}
    {past && <p>{item.changes[0].note}</p>}
    <details>
      <summary>
        {news ? <><small dir="auto">{item.source}</small>{t("History")}</> : t("Source & history")}
      </summary>
      {!news && <small>{"device" in item && item.source === item.device ? t("Quota reading") : item.source}</small>}
      {past && resets}
      <ol>
        {item.changes.map((change, index) => <li key={index}>
          <small>{stamp(change.at)}</small>{news && change.note === "Published" ? t("Published") : change.note}
        </li>)}
      </ol>
    </details>
  </article>;
}

export default function Intelligence({ snapshot }: { snapshot: Snapshot }) {
  const {t, stamp} = useLabels();

  const [filters, apply] = useState(() => initialFilters(snapshot.now));
  const feed = groupFeed(snapshot, "all");
  const matches = matchesFilters(filters, snapshot.now);
  const active = feed.active.filter(matches);
  const news = feed.news.filter(matches);
  const history = feed.history.filter(matches);
  const count = active.length + news.length + history.length;
  const sections = ([["Active", active], ["Latest updates", news], ["History", history]] as const)
    .filter(([, items]) => items.length > 0);
  return <section className="mobile-intelligence">
    <div className="monitor-toolbar">
      <h1>{t("Intelligence")}</h1>
      <FilterPanel items={[...feed.active, ...feed.news, ...feed.history]} now={snapshot.now} filters={filters} apply={apply} />
    </div>
    <FilterBar now={snapshot.now} filters={filters} apply={apply} />
    {!snapshot.error && <div className="intel-summary">
      <small aria-live="polite">{t(count === 1 ? "{n} update" : "{n} updates", {n:compactCount(count)})}</small>
      <small>{t("As of")} <time dateTime={new Date(snapshot.now).toISOString()}>
        {stamp(snapshot.now)}
      </time></small>
    </div>}
    {snapshot.error ? <p role="alert">{t("Could not load updates.")} {snapshot.error}</p> :
      !count ? <div className="intel-empty" role="status">
        <h2>{t("No matching updates")}</h2>
        {snapshot.items.length > 0 && <button onClick={() => apply(initialFilters(snapshot.now))}>{t("Reset filters")}</button>}
      </div> :
      sections.map(([label, items]) =>
        <section key={label}>
          {(sections.length > 1 || items === history) && <h2>{t(label)} <span>{compactCount(items.length)}</span></h2>}
          <div className={items === active ? "intel-grid intel-active" : "intel-grid"}>{items.map(item =>
            <Card key={item.id} item={item} now={snapshot.now} past={items === history} />)}</div>
        </section>)}
  </section>;
}
