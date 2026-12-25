import {compactCount} from '../../shared/count'
import {LanguageSwitch, useLabels} from '../language'
import React, {useEffect, useMemo, useRef, useState} from 'react'
import {modelPage, categories, dateError, usageDates, type Dates, keys, summarize, type Usage} from './data'
import './usage.css'

const ranges = [1, 7, 30]
const shortcuts = ['yesterday', 3, 14, Infinity] as const
type Metric = 'calls' | 'tokens'

export default function UsagePage({data,now,missing}: {missing?: boolean, now?: number, data: Usage[] | null}) {
  const {t, rate: formatRate, utcDay, locale} = useLabels()
  const devices = useMemo(() => {
    const names = new Map<string, string>()
    for (const row of data ?? []) names.set(row.device, row.deviceLabel ?? row.device)
    return names
  }, [data])
  const [device, setDevice] = useState<string>()
  const [loadedAt] = useState(Date.now)
  const anchor = Math.floor((now ?? loadedAt) / 86400000) * 86400000
  const dates = usageDates(anchor)
  const [days, setDays] = useState<number | Dates | 'yesterday'>(1)
  const [page, setPage] = useState(0)
  function chooseRange(range: typeof days) {
    setPage(0)
    setDays(range)
  }
  const custom = typeof days === 'object'
  const shortcut = shortcuts.find(range => range === days)
  function rangeLabel(range: number | 'yesterday') {
    if (range === 'yesterday') return t('Yesterday')
    if (range === Infinity) return t('All time')
    return range === 1 ? t('Today') : t('{n} days', {n:range})
  }
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Dates>({start: dates[6], end: dates[0]})
  const error = dateError(draft, dates)
  const expired = custom && dateError(days, dates)
  const [sort, setSort] = useState<Metric>('calls')
  const [descending, setDescending] = useState(true)
  const selected = device && devices.has(device) ? device : ''
  const {incomplete, counts, calls, tokens, rate, rows} = useMemo(
    () => summarize(expired ? [] : data ?? [], selected, expired ? 1 : days, anchor),
    [data, selected, expired, days, anchor])
  const {visible, current, start, end} = modelPage(rows, sort, descending, page)
  useEffect(() => {
    if (current !== page) setPage(current)
  }, [current, page])

  const pager = <div className="au-pages">
    <button disabled={!current} onClick={() => setPage(current - 1)}>{t('Previous')}</button>
    <span role="status">{t('{start}–{end} of {total}', {start, end, total: rows.length})}</span>
    <button disabled={end === rows.length} onClick={() => setPage(current + 1)}>{t('Next')}</button>
  </div>

  function tierLabel(tier: string) {
    const label = tier.charAt(0).toUpperCase() + tier.slice(1)
    return locale === 'zh-CN' && ['Low', 'Medium', 'High'].includes(label) ? t(label + ' reasoning') : tier
  }

  function column(key: Metric, label: string) {
    const active = sort === key
    return <th scope="col" aria-sort={active ? descending ? 'descending' : 'ascending' : undefined}>
      <button onClick={() => {
        setPage(0)
        setSort(key)
        setDescending(!active || !descending)
      }}>{t(label)} <span aria-hidden>{active ? descending ? '↓' : '↑' : '↕'}</span></button>
    </th>
  }

  return <section className="al-usage" aria-label={t('Task usage')}>
    <div className="au-toolbar">
      <h1>{t('Task usage')}</h1>
      {devices.size > 1 && <label className="au-device" data-filtered={!!selected}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="2" y="4" width="20" height="14" rx="2"/>
          <path d="M12 18v3m-4 0h8"/>
        </svg>
        <span aria-hidden="true">{devices.get(selected) ?? t('All devices')}</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="m4 6 4 4 4-4"/>
        </svg>
        <select aria-label={t('Device')} value={selected} onChange={event => { setPage(0); setDevice(event.target.value) }}>
          <option value="">{t('All devices')}</option>
          {[...devices].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {data && <div className="au-ranges" role="group" aria-label={t('Time range')}>
        {ranges.map(range => <button key={range} type="button" aria-pressed={days === range}
          onClick={() => chooseRange(range)}>{rangeLabel(range)}</button>)}
        <button type="button" aria-haspopup="dialog" aria-pressed={custom || shortcut !== undefined} onClick={() => {
          setDraft(custom ? days : days === 'yesterday' ? {start: dates[1], end: dates[1]} : {start: dates[days - 1] ?? dates[29], end: dates[0]})
          dialog.current?.showModal()
        }}>{shortcut === undefined ? t('Custom') : rangeLabel(shortcut)}<span aria-hidden> ▾</span></button>
      </div>}
    </div>
    <dialog ref={dialog} aria-labelledby="au-title" aria-describedby="au-help">
      <form noValidate onSubmit={event => {
        event.preventDefault()
        if (error) return
        chooseRange(draft)
        dialog.current?.close()
      }}>
        <div className="au-dialog-title">
          <h2 id="au-title">{t('Custom range')}</h2>
          <LanguageSwitch/>
        </div>
        <div className="au-ranges" role="group" aria-label={t('Time range')}>
          {shortcuts.map(range => <button key={range} type="button" aria-pressed={days === range}
            onClick={() => {
              chooseRange(range)
              dialog.current?.close()
            }}>{rangeLabel(range)}</button>)}
        </div>
        <p id="au-help">{t('Both dates included (UTC). Available from {start} to {end}.',
          {start:utcDay(dates[29]), end:utcDay(dates[0])})}</p>
        {(['start', 'end'] as const).map(key => <label key={key}>
          {t(key === 'start' ? 'Start date' : 'End date')}
          <input type="date" lang={locale} required min={dates[29]} max={dates[0]} value={draft[key]}
            aria-describedby="au-error" onChange={event => setDraft({...draft, [key]: event.target.value})}/>
        </label>)}
        <div id="au-error" role="alert">{t(error)}</div>
        <div className="au-actions">
          <button type="button" onClick={() => dialog.current?.close()}>{t('Cancel')}</button>
          <button type="submit" disabled={!!error}>{t('Apply')}</button>
        </div>
      </form>
    </dialog>
    {data && custom && <div className="au-dates" role="status">{utcDay(days.start)}{days.start !== days.end && ' – ' + utcDay(days.end)} UTC</div>}
    {!data ? <article role="alert">{t('Couldn’t load usage.')}</article> :
      expired ? <article role="alert">{t(expired)}</article> :
      <>
        {missing && !selected && <article role="status">{t('Task history is unavailable on some devices. Totals may be incomplete.')}</article>}
        {incomplete && <article role="status">{t('Some calls could not be verified and were excluded. Check desktop sync or select a device to see its full usage.')}</article>}
        {!rows.length && !incomplete && (!missing || selected) && <article role="status">{t('No calls in this time range.')}</article>}
        {rows.length > 0 &&
          <>
            <article className="au-overview">
              <div className="au-totals" aria-live="polite" aria-atomic="true">
                <div>{t('Model calls')}<strong>{compactCount(calls)}</strong></div>
                <div>{t('Total tokens')}<strong>{compactCount(tokens)}</strong></div>
              </div>
              <div className="au-rate">{t('Cache hit rate')} <b>{rate === null ? '—' : formatRate(rate)}</b></div>
              <div className="au-track"><div style={{width: (rate ?? 0) + '%'}} /></div>
              <dl>{keys.map(key => <div key={key}><dt>{t(categories[key])}</dt><dd>{compactCount(counts[key])}</dd></div>)}</dl>
            </article>
            <article className="au-models">
              <h2>{t('Model breakdown')}</h2>
              {visible.length < rows.length && pager}
              <table aria-label={t('Model breakdown')}>
                <thead><tr><th scope="col">{t('Model')}</th>{column('calls', 'Calls')}{column('tokens', 'Total tokens')}</tr></thead>
                <tbody>{visible.map(row => <tr key={JSON.stringify([row.provider, row.model, row.tier])}>
                  <th scope="row">{row.model}
                    <small>{row.provider} · <span className="au-tier" title={t('Reasoning tier')}>{tierLabel(row.tier)}</span></small>
                  </th>
                  <td>{compactCount(row.calls)}</td><td>{compactCount(row.tokens)}</td>
                </tr>)}</tbody>
                <tfoot><tr><th scope="row">{t('Total')}</th><td>{compactCount(calls)}</td><td>{compactCount(tokens)}</td></tr></tfoot>
              </table>
              {visible.length < rows.length && pager}
              <small className="au-note">{t('Calls include subsessions. Tokens include cache reads and writes.')}</small>
            </article>
          </>}
      </>}
  </section>
}
