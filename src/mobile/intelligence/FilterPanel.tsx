import {compactCount} from '../../shared/count'
import {useLabels} from "../language";
import React, { useRef, useState } from "react";
import { topics, type Item, type Topic } from "./feed";
import { dateError, initialFilters, matchesFilters, providerOf, ranges, states, utcDay, type Filters } from "./filters";

const topicKeys = Object.keys(topics) as Topic[];

function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(v => v !== value) : [...values, value];
}

function Choices<T extends string>({ title, options, selected, onChange, label = value => value }: {
  title: string;
  options: readonly T[];
  selected: T[];
  onChange: (values: T[]) => void;
  label?: (value: T) => string;
}) {
  const {t} = useLabels();
  return <fieldset>
    <legend>{title} <span>{t("Multi-select")}</span></legend>
    <div className="intel-options">
      {options.map(value => <button key={value} aria-pressed={selected.includes(value)}
        onClick={() => onChange(toggle(selected, value))}>{label(value)}</button>)}
    </div>
  </fieldset>;
}

type Props = {
  now: number;
  items: Item[];
  filters: Filters;
  apply: (filters: Filters) => void;
};

export function FilterPanel({ now, items, filters, apply }: Props) {
  const {t, utcDay:displayDate} = useLabels();
  const dialog = useRef<HTMLDialogElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(filters);
  const providers = [...new Set(items.map(providerOf))].sort();
  const error = dateError(draft, now);
  const count = items.filter(matchesFilters(draft, now)).length;
  const update = (patch: Partial<Filters>) => setDraft({ ...draft, ...patch });
  return <>
    <button className="intel-open" aria-haspopup="dialog" onClick={() => {
      setDraft(filters);
      dialog.current?.showModal();
      fields.current?.scrollTo(0, 0);
    }}>
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d="M3 7h4m6 0h8M3 17h9m6 0h3" />
        <circle cx="10" cy="7" r="3" /><circle cx="15" cy="17" r="3" />
      </svg>
      {t("Filters")}
    </button>
    <dialog ref={dialog} aria-labelledby="intel-filter-title" onClick={e => {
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
          <fieldset>
            <legend>{t("Last updated")} <span>{t("UTC · through {date}", {date:displayDate(utcDay(now))})}</span></legend>
            <div className="intel-options">
              {ranges.map(range => <button key={range} aria-pressed={draft.range === range}
                onClick={() => update({ range })}>
                {range === "Custom" && <svg aria-hidden="true" viewBox="0 0 24 24">
                  <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18" />
                </svg>}
                {t(range)}
              </button>)}
            </div>
            {draft.range === "Custom" && <div className="intel-dates">
              <label>{t("From")}<input type="date" max={utcDay(now)} value={draft.from}
                onChange={e => update({ from: e.target.value })} /></label>
              <label>{t("To")}<input type="date" max={utcDay(now)} value={draft.to}
                onChange={e => update({ to: e.target.value })} /></label>
            </div>}
            {error && <p role="alert">{t(error)}</p>}
          </fieldset>
          <Choices title={t("Type")} options={topicKeys} label={type => t(topics[type])}
            selected={draft.types} onChange={types => update({ types })} />
          <Choices title={t("Provider")} options={providers}
            selected={draft.providers} onChange={providers => update({ providers })} />
          <Choices title={t("Status")} options={states} label={value => t(value)}
            selected={draft.states} onChange={states => update({ states })} />
        </div>
        <footer>
          <button onClick={() => setDraft(initialFilters(now))}>{t("Reset filters")}</button>
          <button className="intel-apply" aria-live="polite" disabled={!!error} onClick={() => {
            apply(draft);
            dialog.current?.close();
          }}>{error ? t("Show results") : t(count === 1 ? "Show {n} result" : "Show {n} results", {n:compactCount(count)})}</button>
        </footer>
      </div>
    </dialog>
  </>;
}

export function FilterBar({ now, filters, apply }: Omit<Props, "items">) {
  const {t, language, utcDay:displayDate} = useLabels();
  const { types, providers, states, range, from, to } = filters;
  const shortLabels = {
    alert: "Alerts", forecast: "Forecasts", model: language === "zh" ? "New models" : "Models", product: "Products",
  };
  const current = types.length === 0 ? "all" : types.length === 1 ? types[0] : null;
  const chips = [
    ...(current === null ? types.map(type => ({
      label: t(topics[type]), patch: { types: toggle(types, type) },
    })) : []),
    ...providers.map(provider => ({ label: provider, patch: { providers: toggle(providers, provider) } })),
    ...states.map(state => ({ label: t(state), patch: { states: toggle(states, state) } })),
    ...(range === "All time" ? [] : [{
      label: range === "Custom" ? displayDate(from) + (from === to ? "" : " – " + displayDate(to)) : t(range),
      patch: { range: "All time" as const },
    }]),
  ];
  return <>
    <div className="intel-shortcuts" role="group" aria-label={t("Quick categories")}>
      <button aria-current={current === "all" ? "true" : undefined} onClick={() => apply({ ...filters, types: [] })}>{t("All")}</button>
      {topicKeys.map(type =>
        <button key={type} aria-current={current === type ? "true" : undefined} title={t(topics[type])}
          onClick={() => apply({ ...filters, types: [type] })}>{t(shortLabels[type])}</button>)}
    </div>
    {chips.length > 0 && <div className="intel-chips">
      {chips.map(({ label, patch }, index) => <button key={index} aria-label={t("Remove {label}", {label})}
        onClick={() => apply({ ...filters, ...patch })}>{label}<span aria-hidden="true">×</span></button>)}
      <button onClick={() => apply(initialFilters(now))}>{t("Clear all")}</button>
    </div>}
  </>;
}
