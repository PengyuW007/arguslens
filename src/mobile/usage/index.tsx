import {LanguageSwitch, useLabels} from '../language'
import React, {useRef, useState} from 'react'
import {categories, dateError, usageDates, type Dates, keys, readUsage, summarize, type Usage} from './data'
import './usage.css'

const ranges = [1, 7, 30]
type Metric = 'calls' | 'tokens'

function load(read: () => Usage[]) {
  try {
    return read()
  } catch {
    return null
  }
}

export default function UsagePage({read = readUsage, data: records, now}: {now?: number, read?: () => Usage[], data?: Usage[] | null}) {
  const {t, number: format, rate: formatRate, retry, utcDay, locale} = useLabels()
  const [sample, setData] = useState(() => records === undefined ? load(read) : null)
  const data = records === undefined ? sample : records
  const devices = new Map(data?.map(row => [row.device, row.deviceLabel ?? row.device]))
  const [device, setDevice] = useState('')
  const [loadedAt] = useState(Date.now)
  const anchor = now ?? loadedAt
  const dates = usageDates(anchor)
  const [days, setDays] = useState<number | Dates>(1)
  const custom = typeof days !== 'number'
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState<Dates>({start: dates[6], end: dates[0]})
  const error = dateError(draft, dates)
  const expired = custom && dateError(days, dates)
  const [sort, setSort] = useState<Metric>('calls')
  const [descending, setDescending] = useState(true)
  const selected = devices.size > 1 && devices.has(device) ? device : ''
  const {incomplete, counts, calls, tokens, rate, rows} = summarize(expired ? [] : data ?? [], selected, expired ? 1 : days, anchor)
  rows.sort((a, b) => (a[sort] - b[sort]) * (descending ? -1 : 1))

  function tierLabel(tier: string) {
    return locale === 'zh-CN' && ['Low', 'Medium', 'High'].includes(tier) ? t(tier + ' reasoning') : tier
  }

  function column(key: Metric, label: string) {
    const active = sort === key
    return <th scope="col" aria-sort={active ? descending ? 'descending' : 'ascending' : undefined}>
      <button onClick={() => {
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
        <select aria-label={t('Device')} value={selected} onChange={event => setDevice(event.target.value)}>
          <option value="">{t('All devices')}</option>
          {[...devices].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {data && <div className="au-ranges" role="group" aria-label={t('Time range')}>
        {ranges.map(range => <button key={range} type="button" aria-pressed={days === range}
          onClick={() => setDays(range)}>{range === 1 ? t('Today') : t('{n} days', {n:range})}</button>)}
        <button type="button" aria-haspopup="dialog" aria-pressed={custom} onClick={() => {
          setDraft(custom ? days : {start: dates[days - 1], end: dates[0]})
          dialog.current?.showModal()
        }}>{t('Custom')}</button>
      </div>}
    </div>
    <dialog ref={dialog} aria-labelledby="au-title" aria-describedby="au-help">
      <form noValidate onSubmit={event => {
        event.preventDefault()
        if (error) return
        setDays(draft)
        dialog.current?.close()
      }}>
        <div className="au-dialog-title">
          <h2 id="au-title">{t('Custom range')}</h2>
          <LanguageSwitch/>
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
    {!data ? <article role="alert">{t('Couldn’t load usage.')} {records === undefined && <button onClick={() => setData(load(read))}>{retry}</button>}</article> :
      expired ? <article role="alert">{t(expired)}</article> :
      <>
        {incomplete && <article role="status">{t('Calls without unique IDs are excluded to avoid double counting. Choose a device above to see its full usage.')}</article>}
        {!rows.length && !incomplete && <article role="status">{t('No calls in this time range.')}</article>}
        {rows.length > 0 &&
          <>
            <article className="au-overview">
              <div className="au-totals" aria-live="polite" aria-atomic="true">
                <div>{t('Model calls')}<strong>{format(calls)}</strong></div>
                <div>{t('Total tokens')}<strong>{format(tokens)}</strong></div>
              </div>
              <div className="au-rate">{t('Cache hit rate')} <b>{rate === null ? '—' : formatRate(rate)}</b></div>
              <div className="au-track"><div style={{width: (rate ?? 0) + '%'}} /></div>
              <dl>{keys.map(key => <div key={key}><dt>{t(categories[key])}</dt><dd>{format(counts[key])}</dd></div>)}</dl>
            </article>
            <article className="au-models">
              <h2>{t('Model breakdown')}</h2>
              <table aria-label={t('Model breakdown')}>
                <thead><tr><th scope="col">{t('Model')}</th>{column('calls', 'Calls')}{column('tokens', 'Total tokens')}</tr></thead>
                <tbody>{rows.map(row => <tr key={JSON.stringify([row.provider, row.model, row.tier])}>
                  <th scope="row">{row.model}
                    <small>{row.provider} · <span className="au-tier" title={t('Reasoning tier')}>{tierLabel(row.tier)}</span></small>
                  </th>
                  <td>{format(row.calls)}</td><td>{format(row.tokens)}</td>
                </tr>)}</tbody>
                <tfoot><tr><th scope="row">{t('Total')}</th><td>{format(calls)}</td><td>{format(tokens)}</td></tr></tfoot>
              </table>
              <small className="au-note">{t('Calls include subsessions. Tokens include cache reads and writes.')}</small>
            </article>
          </>}
      </>}
  </section>
}
