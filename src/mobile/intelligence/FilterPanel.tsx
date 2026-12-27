// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import { localDay } from "../../shared/calendar.ts";
import {compactCount} from '../../shared/count'
import {useLabels} from "../language";
import {TimePicker} from "../TimePicker";
import React, { useLayoutEffect, useRef, useState } from "react";
import { topics, type Item } from "./feed";
import { dateBounds, dateError, initialFilters, matchesCategory, providerOf, presets, states, type Filters } from "./filters";

const topicKeys = ["model","product","plan"] as const;


function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(v => v !== value) : [...values, value];
}

function Choices<T extends string>({ title, options, selected, onChange, label, className }: {
  className?: string;
  title: string;
  options: readonly T[];
  selected: T[];
  onChange: (values: T[]) => void;
  label: (value: T) => string;
}) {
  const {t} = useLabels();
  return <fieldset className={className}>
    <legend>{title} <span>{t("Multi-select")}</span></legend>
    <div className="intel-options">
      {options.map(value => <button key={value} aria-pressed={selected.includes(value)}
        onClick={() => onChange(toggle(selected, value))}>{label(value)}</button>)}
    </div>
  </fieldset>;
}

function ProviderChoices({options, selected, onChange}: {
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const {t} = useLabels();
  const list = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState<{count: number, height: number, thirdRowTop?: number} | null>(null);
  const [more, setMore] = useState(false);
  const search = query.trim().toLowerCase();
  const chosen = new Set(selected);
  const shown = options.filter(name => name.toLowerCase().includes(search))
    .sort((a, b) => Number(chosen.has(b)) - Number(chosen.has(a)));

  // Measure the full list, since the number of names per row depends on their widths.
  useLayoutEffect(() => {
    const grid = list.current!;
    const box = viewport.current!;
    function measure() {
      if (!grid.clientWidth) return;
      setMore(box.scrollHeight > box.clientHeight + box.scrollTop + 1);
      if (search) return;
      const buttons = Array.from(grid.children) as HTMLElement[];
      const count = buttons.findIndex(button => button.offsetTop > buttons[0].offsetTop);
      if (count < 0) {
        setLimit(null);
        setExpanded(false);
      } else {
        const last = buttons[count - 1];
        const third = buttons.find(button => button.offsetTop > buttons[count].offsetTop);
        setLimit({count, height: last.offsetTop + last.offsetHeight, thirdRowTop: third?.offsetTop});
      }
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    observer.observe(box);
    return () => observer.disconnect();
  }, [options, selected, search, expanded]);

  const expandedHeight = limit?.thirdRowTop ? `calc(${limit.thirdRowTop}px + var(--provider-fade))` : undefined;

  function reset() {
    setExpanded(false);
    setQuery("");
    viewport.current!.scrollTop = 0;
  }
  useLayoutEffect(() => {
    const dialog = list.current!.closest("dialog")!;
    dialog.addEventListener("close", reset);
    return () => dialog.removeEventListener("close", reset);
  }, []);

  return <fieldset className="intel-providers">
    <legend>
      <div className="intel-provider-heading">
        <div>{t("Provider")} <span>{selected.length ? t("{n} selected", {n:compactCount(selected.length)}) : t("Multi-select")}</span></div>
        {limit && <button aria-expanded={expanded} aria-controls="intel-provider-list"
          onClick={() => expanded ? reset() : setExpanded(true)}>
          {expanded ? t("Collapse") : t("Expand all ({n})", {n:compactCount(options.length)})}
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
        </button>}
      </div>
    </legend>
    {expanded && <label className="intel-search">
      <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input type="search" aria-label={t("Search providers")} placeholder={t("Search providers")}
        value={query} onChange={event => {
          setQuery(event.target.value);
          viewport.current!.scrollTop = 0;
        }}/>
    </label>}
    <div id="intel-provider-list" ref={viewport} data-expanded={expanded} data-more={more}
      style={{maxHeight: expanded ? expandedHeight : limit?.height}}
      onScroll={({currentTarget: box}) => setMore(box.scrollHeight > box.clientHeight + box.scrollTop + 1)}>
      <div ref={list} className="intel-options">
        {shown.map((name, index) => <button key={name} aria-pressed={chosen.has(name)}
          style={!expanded && limit && index >= limit.count ? {visibility:"hidden"} : undefined}
          onClick={() => onChange(toggle(selected, name))}>{name}</button>)}
      </div>
      {!shown.length && <p role="status">{t("No matching providers")}</p>}
    </div>
  </fieldset>;
}

type Props = {
  quota?: boolean;
  now: number;
  items: Item[];
  filters: Filters;
  apply: (filters: Filters) => void;
};

export function FilterPanel({ now, items, filters, apply, quota=false }: Props) {
  const {t, zone} = useLabels();
  const dialog = useRef<HTMLDialogElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(filters);
  const providers = [...new Set(items.map(providerOf))].sort();
  const count = items.filter(matchesCategory(draft, now, zone)).length;
  const update = (patch: Partial<Filters>) => setDraft({ ...draft, ...patch });
  function open(next: Filters) {
    setDraft(next);
    dialog.current?.showModal();
    fields.current?.scrollTo(0, 0);
  }
  return <>
    <div className="monitor-tools">
      <TimePicker applied={dateBounds(filters, now, zone)} presets={presets} label={range => t(range)} max={localDay(now, 0, zone)}
        value={filters.range === "Custom" ? {start: filters.from, end: filters.to} : filters.range}
        initialDates={filters.range === "Custom" ? {start: filters.from, end: filters.to} :
          {start: localDay(now, -6, zone), end: localDay(now, 0, zone)}}
        help={t("Choose dates on or before the snapshot date.")}
        validate={({start, end}) => dateError({...filters, range: "Custom", from: start, to: end}, now, zone)}
        onChange={range => apply(typeof range === "string" ? {...filters, range} :
          {...filters, range: "Custom", from: range.start, to: range.end})}/>
      <button className="intel-open" aria-label={t("Filters")} aria-haspopup="dialog" onClick={() => open(filters)}>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M3 7h4m6 0h8M3 17h9m6 0h3" />
          <circle cx="10" cy="7" r="3" /><circle cx="15" cy="17" r="3" />
        </svg>
        <span>{t("Filters")}</span>
      </button>
    </div>
    <dialog className="intel-dialog" ref={dialog} aria-labelledby="intel-filter-title" onClick={e => {
      if (e.target === dialog.current) dialog.current.close();
    }}>
      <div className="intel-sheet">
        <div className="intel-sheet-title">
          <h2 id="intel-filter-title">{t("Filters")}</h2>
          <button aria-label={t("Close filters")} onClick={() => dialog.current?.close()}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 5 14 14M19 5 5 19" /></svg>
          </button>
        </div>
        <div className="intel-fields" ref={fields}>
          {!quota && <Choices className="intel-types" title={t("Type")} options={topicKeys} label={type => t(topics[type])}
            selected={draft.types} onChange={types => update({ types })} />}
          <ProviderChoices options={providers} selected={draft.providers}
            onChange={providers => update({ providers })} />
          {quota && <Choices className="intel-states" title={t("Status")}
            options={states.filter(state=>state!=="Recovered")} label={value => t(value)}
            selected={draft.states} onChange={states => update({ states })} />}
        </div>
        <footer>
          <button onClick={() => update({types: quota ? ["plan"] : [], providers: [], states: []})}>{t("Reset filters")}</button>
          <button className="intel-apply" aria-live="polite" onClick={() => {
            apply(draft);
            dialog.current?.close();
          }}>{t(count === 1 ? "Show {n} result" : "Show {n} results", {n:compactCount(count)})}</button>
        </footer>
      </div>
    </dialog>
  </>;
}

export function FilterBar({ now, filters, apply, activeCount=0 }: Omit<Props, "items"|"quota"> & {activeCount?:number}) {
  const {t, language, zone} = useLabels();
  const { types, providers, states } = filters;
  const shortLabels = {
    model: language === "zh" ? "New models" : "Models", product: "Products", plan:topics.plan,
  };
  const current = types.length === 0 ? "all" : types.length === 1 ? types[0] : null;
  const chips = [
    ...(current === null ? types.map(type => ({
      label: t(topics[type]), patch: { types: toggle(types, type) },
    })) : []),
    ...providers.map(provider => ({ label: provider, patch: { providers: toggle(providers, provider) } })),
    ...states.map(state => ({ label: t(state), patch: { states: toggle(states, state) } })),
  ];
  return <>
    <div className="intel-shortcuts" role="group" aria-label={t("Quick categories")}>
      <button aria-current={current === "all" ? "true" : undefined} onClick={() => apply({ ...filters, types: [], states: [], providers: [] })}>{t("All")}</button>
      {topicKeys.map(type =>
        <button key={type} aria-current={current === type ? "true" : undefined} title={t(topics[type])}
          onClick={() => apply({ ...filters, types: [type], states: [], providers: [] })}>
          {t(shortLabels[type])}
          {type==="plan" && activeCount>0 && <span className="intel-badge" aria-label={t("Active")}>{compactCount(activeCount)}</span>}</button>)}
    </div>
    {chips.length > 0 && <div className="intel-chips">
      {chips.map(({ label, patch }, index) => <button key={index} aria-label={t("Remove {label}", {label})}
        onClick={() => apply({ ...filters, ...patch })}>{label}<span aria-hidden="true">×</span></button>)}
      <button onClick={() => apply(initialFilters(now, zone))}>{t("Clear all")}</button>
    </div>}
  </>;
}
