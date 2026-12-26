// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {compactCount} from '../../shared/count'
import {useLabels} from "../language";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { activeReset, forecastLead, groupFeed, status, type Item, type Snapshot } from "./feed";
import { dateError, initialFilters, matchesCategory } from "./filters";
import { FilterBar, FilterPanel } from "./FilterPanel";
import { mergeIntelligence } from "./public";
import type { usePublicFeed } from "./usePublicFeed";

import { ResetNotice } from "./ResetNotice";
import "./style.css";

const paths = {
  forecast: "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2",
  plan: "M3 5h18v14H3zM3 10h18M7 15h4",
  model: "m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10",
  product: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6",
};


function Excerpt({ text }: { text: string }) {
  const { language, t } = useLabels();
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, expand] = useState(false);
  const [clipped, setClipped] = useState(false);

  useLayoutEffect(() => {
    const node = paragraph.current;
    if (!node || expanded) return;
    const measure = () => setClipped(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [expanded, text]);

  return <div className="intel-excerpt intel-links">
    <p ref={paragraph} dir="auto" className={expanded ? undefined : "intel-clamp"}>{text}</p>
    {(clipped || expanded) && <button aria-expanded={expanded} onClick={() => expand(!expanded)}>
      {expanded ? t("Collapse") : language === "zh" ? "展开" : "Read more"}
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
    </button>}
  </div>;
}

function Card({ item, now, past, translate, newsDate }: {
  item: Item; now: number; past: boolean; translate?: boolean; newsDate?: Intl.DateTimeFormat
}) {
  const {t, stamp, number, language} = useLabels();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [original, showOriginal] = useState(false);
  if(item.topic==="alert")return null;
  const news = item.topic!=="forecast";
  // Older desktops send a single paragraph without a headline.
  const lead = item.topic === "forecast" && forecastLead(item.official - item.estimate, t);
  const post = news && item.post;
  const translation = news && translate && item.zh;
  const copy = translation && !original ? translation : item;
  const body = news && (post ? item.title : "description" in copy && copy.description);
  const minutes = Math.floor((now - item.changes[0].at) / 60000);
  const age = minutes < 1 ? t("Now") : minutes < 60 ? t("{n}m ago", {n:minutes}) :
    minutes < 1440 ? t("{n}h ago", {n:Math.floor(minutes / 60)}) :
    (newsDate?.format(item.changes[0].at) ?? stamp(item.changes[0].at));
  const resets = "official" in item && Number.isFinite(item.official) && <>
    {item.topic === "forecast" && <p className="intel-estimate">{t("Estimated reset")} <b>{stamp(item.estimate)}</b></p>}
    <p>{t("Official reset")} <b>{stamp(item.official)}</b></p>
  </>;
  const history = <>
    <small>{"device" in item && item.source === item.device ? t("Quota reading") : item.source}</small>
    {past && resets}
    <ol>
      {item.changes.map((change, index) => <li key={index}>
        <small>{stamp(change.at)}</small>{news && change.note === "Published" ? t("Published") : change.note}
      </li>)}
    </ol>
  </>;
  return <article data-topic={past ? "past" : item.topic}>
    <header>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={paths[item.topic]} /></svg>
      {t(status(item, now))}
      {news && <b className="intel-links" dir="auto">
        {item.url ? <a target="_blank" rel="noopener noreferrer" href={item.url}
          aria-label={item.source + " · " + t("Open original")}>
          {item.source}
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 18 18 6M7 6h11v11" /></svg>
        </a> : item.source}
      </b>}
      {news ? <button className="intel-time" aria-expanded={historyOpen}
        aria-label={age + " · " + t("Source & history")} onClick={() => setHistoryOpen(!historyOpen)}>
        {age}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
      </button> : <small>{age}</small>}
    </header>
    {news && historyOpen && <div className="intel-history">{history}</div>}
    {!post && <div className="intel-heading">
      <h3 dir="auto">{copy.title}{"period" in item && <span> · {t(item.period)}</span>}</h3>
      {translation && <button className="intel-language" aria-label={original ? "查看译文" : "查看原文"}
        onClick={() => showOriginal(!original)}>
        <span>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 5h12M9 2v3m4 0Q11 14 3 18M5 8q2 5 6 7m1 6 5-12 5 12m-8-4h6" /></svg>
          {original ? "译文" : "原文"}
        </span>
      </button>}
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
    {news && item.reset && <ResetNotice story={item.reset} cached={!!item.cachedAt} now={now}/>}
    {body && body.trim() && (post || body.trim() !== copy.title.trim()) && <Excerpt key={copy === item ? "source" : "translation"} text={body} />}
    {news && item.cachedAt && <small>{t("Outdated")} · {t("Last successful reading")} · {stamp(item.cachedAt)}</small>}
    {past && <p>{item.changes[0].note}</p>}
    {!news && <details>
      <summary>{t("Source & history")}</summary>
      {history}
    </details>}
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

const translationKey = "arguslens.mobile.intelligence.translate";

type Cloud = ReturnType<typeof usePublicFeed>;

export function QuotaResets({cloud, now}: {cloud: Cloud; now: number}) {
  const snapshot = mergeIntelligence({now, items: []}, cloud.feed, cloud.failed);
  const active = snapshot.items.filter(item => activeReset(item, now));
  if (!active.length) return null;
  return <section className="mobile-intelligence quota-resets"><div className="intel-grid">
    {active.map(item => <Card key={item.id} item={item} now={now} past={false}/>)}
  </div></section>;
}

export default function Intelligence({ snapshot: desktop, cloud = { enabled: false, failed: false, feed: undefined, retry() {} } }: { snapshot: Snapshot; cloud?: Cloud }) {
  const {t, zone, locale, language, retry} = useLabels();
  const newsDate = useMemo(() => new Intl.DateTimeFormat(locale, {
    timeZone: zone, month: "short", day: "numeric",
  }), [locale, zone]);
  const [automatic, setAutomatic] = useState(() => {
    try { return localStorage.getItem(translationKey) !== "off"; } catch { return true; }
  });
  const translate = language === "zh" && automatic;
  function toggleTranslation() {
    setAutomatic(!automatic);
    try { localStorage.setItem(translationKey, automatic ? "off" : "on"); } catch { /* Session only. */ }
  }
  const snapshot = mergeIntelligence(desktop, cloud.feed, cloud.failed);
  const labels = messages[language];

  const [filters,apply] = useState(() => initialFilters(snapshot.now, zone));
  const rangeError = dateError(filters, snapshot.now, zone);
  const quota = filters.types.length===1 && filters.types[0]==="plan";
  const feed = groupFeed(snapshot, "all");
  const matches = matchesCategory(filters,snapshot.now,zone);
  const items = [...feed.news,...feed.active,...feed.history];
  const news = feed.news.filter(matches).sort((a,b) => Number(activeReset(b,snapshot.now)) - Number(activeReset(a,snapshot.now)));
  const active = feed.active.filter(matches);
  const history = feed.history.filter(matches);
  const count = news.length+active.length+history.length;
  const showTranslation = language === "zh" && news.some(item => !("reset" in item && item.reset));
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
    <Card key={item.id + ":" + translate} item={item} newsDate={newsDate} translate={translate} now={snapshot.now} past={false}/>)}</div> : null;
  return <section className="mobile-intelligence">
    <div className="monitor-toolbar">
      <h1>{t("Intelligence")}</h1>
      <FilterPanel quota={quota} items={quota?items.filter(item=>item.topic!=="model"&&item.topic!=="product"):items}
        now={snapshot.now} filters={filters} apply={apply} />
    </div>
    <FilterBar now={snapshot.now} filters={filters} activeCount={feed.active.length + feed.news.filter(item=>activeReset(item,snapshot.now)).length}
      apply={apply} />
    {snapshot.error && <p role="alert">{t("Could not load updates.")} {snapshot.error}</p>}
    {rangeError ? <p role="alert">{t(rangeError)} <bdi>{zone}</bdi></p> : <>
      {quota && events}
      {notice && !!feed.news.length && <div className="intel-notice" role="status">
        <small>{notice}</small>
        {cloud.failed && <button onClick={cloud.retry}>{retry}</button>}
      </div>}
      <div className={showTranslation ? "intel-translation" : "intel-summary"}>
        <small aria-live="polite">{t(count === 1 ? "{n} update" : "{n} updates", {n:compactCount(count)})}</small>
        {showTranslation && <button role="switch" aria-checked={automatic} onClick={toggleTranslation}>自动翻译</button>}
      </div>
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
