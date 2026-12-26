// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../../shared/count'
import {useLabels} from "../language";
import React, { useState } from "react";
import { forecastLead, groupFeed, status, type Item, type Snapshot } from "./feed";
import { dateError, initialFilters, matchesCategory } from "./filters";
import { FilterBar, FilterPanel } from "./FilterPanel";
import { mergeIntelligence } from "./public";
import { usePublicFeed } from "./usePublicFeed";

import "./style.css";

const paths = {
  forecast: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2",
  plan: "M3 5h18v14H3zM3 10h18M7 15h4",
  model: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10",
  product: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6",
};


function Card({ item, now, past }: { item: Item; now: number; past: boolean }) {
  const {t, stamp, number, language} = useLabels();
  const [expanded,expand] = useState(false);
  if(item.topic==="alert")return null;
  const news = item.topic!=="forecast";
  // Older desktops send a single paragraph without a headline.
  const lead = item.topic === "forecast" && forecastLead(item.official - item.estimate, t);
  const post = news && item.post;
  const body = news && (post ? item.title : item.description);
  const long = body && body.length > 180;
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
      {t(status(item, now))}{news && <b dir="auto">{item.source}</b>}<small>{age}</small>
    </header>
    {!post && <div className="intel-heading">
      <h3 dir="auto">{item.title}{"period" in item && <span> · {t(item.period)}</span>}</h3>
      {!past && "remaining" in item && <strong>{language === "zh" && <span>{t("left")} </span>}{number(item.remaining)}%{language === "en" && <span> left</span>}</strong>}
    </div>}
    {!past && item.topic==="forecast" && <>
      <meter aria-label={t("Quota remaining")} value={item.remaining} max={100} />
      {resets}
      <p>
        {lead && lead + " · "}
        {t("Recovery is unconfirmed.")}
      </p>
    </>}
    {body && body.trim() && (post || body.trim() !== item.title.trim()) && <p dir="auto">{long && !expanded ? body.slice(0,180).toWellFormed()+"…" : body}</p>}
    {news && item.cachedAt && <small>{t("Outdated")} · {t("Last successful reading")} · {stamp(item.cachedAt)}</small>}
    {news && (long || item.url) && <div className="intel-links">
      {long && <button aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?t("Collapse"):t("Expand all")}</button>}
      {item.url && <a target="_blank" rel="noopener noreferrer" href={item.url}>{t("Open original")} ↗</a>}
    </div>}
    {past && <p>{item.changes[0].note}</p>}
    <details>
      <summary>
        {t("Source & history")}
      </summary>
      <small>{"device" in item && item.source === item.device ? t("Quota reading") : item.source}</small>
      {past && resets}
      <ol>
        {item.changes.map((change, index) => <li key={index}>
          <small>{stamp(change.at)}</small>{news && change.note === "Published" ? t("Published") : change.note}
        </li>)}
      </ol>
    </details>
  </article>;
}

function Forecasts({live, past, now}:{
  live:Item[]; past:Item[]; now:number
}) {
  const {t} = useLabels();
  const [open,expand] = useState(false);
  if(!live.length && !past.length)return null;

  return <section className="intel-events">
    <button data-section="forecast" aria-expanded={open} onClick={()=>expand(!open)}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths.forecast}/></svg>
      {t("Reset forecasts")}
      <span>{live.length ? compactCount(live.length) : t("History")+" · "+compactCount(past.length)}</span>
    </button>
    {open && <>
      {!!live.length && <div className="intel-grid intel-active">{live.map(item=>
        <Card key={item.id} item={item} now={now} past={false}/>)}</div>}
      {!!past.length && <><h2>{t("History")}</h2><div className="intel-grid">{past.map(item=>
        <Card key={item.id} item={item} now={now} past/>)}</div></>}
    </>}
  </section>;
}

const messages = {
  en: { loading: "Checking official sources…", failed: "Official news unavailable", fallback: "Showing desktop news" },
  zh: { loading: "正在查看官方资讯…", failed: "暂时无法获取官方资讯", fallback: "正在显示桌面端资讯" },
};

export default function Intelligence({ snapshot: desktop }: { snapshot: Snapshot }) {
  const {t, zone, language, retry} = useLabels();
  const cloud = usePublicFeed();
  const snapshot = mergeIntelligence(desktop, cloud.feed, cloud.failed);
  const labels = messages[language];

  const [filters,apply] = useState(() => initialFilters(snapshot.now, zone));
  const rangeError = dateError(filters, snapshot.now, zone);
  const quota = filters.types.length===1 && filters.types[0]==="plan";
  const feed = groupFeed(snapshot, "all");
  const matches = matchesCategory(filters,snapshot.now,zone);
  const items = [...feed.news,...feed.active,...feed.history];
  const news = feed.news.filter(matches);
  const active = feed.active.filter(matches);
  const history = feed.history.filter(matches);
  const count = news.length+active.length+history.length;
  const reset = () => apply(initialFilters(snapshot.now, zone));
  const events = <Forecasts live={active} past={history} now={snapshot.now}/>;
  const state = snapshot.newsState;
  const unavailable = cloud.failed || !!cloud.feed && state==="unavailable";
  const notice = unavailable ? labels.failed + (!cloud.feed?.items.length && feed.news.length ? " · " + labels.fallback : "") :
    cloud.enabled && !cloud.feed ? (feed.news.length ? "" : labels.loading) :
    state==="waiting" ? t("Waiting for a desktop") :
    state==="paused" ? t("Sources")+" · "+t("Paused") :
    state==="unconfigured" ? t("Connect an account to match public sources automatically.") :
    state==="unavailable" ? t("News")+" · "+t("Unavailable") :
    state==="partial" ? t("Some news sources unavailable") : "";
  const announcements = news.length ? <div className="intel-grid">{news.map(item=>
    <Card key={item.id} item={item} now={snapshot.now} past={false}/>)}</div> : null;
  return <section className="mobile-intelligence">
    <div className="monitor-toolbar">
      <h1>{t("Intelligence")}</h1>
      <FilterPanel quota={quota} items={quota?items.filter(item=>item.topic!=="model"&&item.topic!=="product"):items}
        now={snapshot.now} filters={filters} apply={apply} />
    </div>
    <FilterBar now={snapshot.now} filters={filters} activeCount={feed.active.length}
      apply={apply} />
    {snapshot.error && <p role="alert">{t("Could not load updates.")} {snapshot.error}</p>}
    {rangeError ? <p role="alert">{t(rangeError)} <bdi>{zone}</bdi></p> : <>
      <small className="intel-summary" aria-live="polite">
        {t(count === 1 ? "{n} update" : "{n} updates", {n:compactCount(count)})}
      </small>
      {quota && events}
      {notice && !!feed.news.length && <div className="intel-notice" role="status">
        <small>{notice}</small>
        {cloud.failed && <button onClick={cloud.retry}>{retry}</button>}
      </div>}
      {announcements}
      {!news.length && (!count || !filters.types.length && !feed.news.length) &&
        <div className="intel-empty" role="status">
          <h2>{!feed.news.length && notice ? notice : !count && items.length ? t("No matching updates") : t("Latest updates")}</h2>
          {!feed.news.length && !notice && <p>{t("{n} updates",{n:0})}</p>}
          {!feed.news.length && cloud.failed && <button onClick={cloud.retry}>{retry}</button>}
          {!count && items.length>0 && <button onClick={reset}>{t("Reset filters")}</button>}
        </div>}
      {!quota && events}
    </>}
  </section>;
}
