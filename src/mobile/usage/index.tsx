import React, {useRef, useState} from 'react'
import {categories, dateError, usageDates, type Dates, keys, readUsage, summarize, type Usage} from './data'
import './usage.css'

const ranges = [1, 7, 30]
const format = (value: number) => value.toLocaleString('en-US')
type Metric = 'calls' | 'tokens'

function load(read: () => Usage[]) {
  try {
    return read()
  } catch {
    return null
  }
}

export default function UsagePage({read = readUsage, data: records, now}: {now?: number, read?: () => Usage[], data?: Usage[] | null}) {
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

  function column(key: Metric, label: string) {
    const active = sort === key
    return <th scope="col" aria-sort={active ? descending ? 'descending' : 'ascending' : undefined}>
      <button onClick={() => {
        setSort(key)
        setDescending(!active || !descending)
      }}>{label} <span aria-hidden>{active ? descending ? '↓' : '↑' : '↕'}</span></button>
    </th>
  }

  return <section className="al-usage" aria-label="Task usage">
    <div className="au-toolbar">
      <h1>Task usage</h1>
      {devices.size > 1 && <label className="au-device" data-filtered={!!selected}>
        <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="2" y="4" width="20" height="14" rx="2"/>
          <path d="M12 18v3m-4 0h8"/>
        </svg>
        <span aria-hidden="true">{devices.get(selected) ?? 'All devices'}</span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="m4 6 4 4 4-4"/>
        </svg>
        <select aria-label="Device" value={selected} onChange={event => setDevice(event.target.value)}>
          <option value="">All devices</option>
          {[...devices].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
      {data && <div className="au-ranges" role="group" aria-label="Time range">
        {ranges.map(range => <button key={range} type="button" aria-pressed={days === range}
          onClick={() => setDays(range)}>{range === 1 ? 'Today' : range + ' days'}</button>)}
        <button type="button" aria-haspopup="dialog" aria-pressed={custom} onClick={() => {
          setDraft(custom ? days : {start: dates[days - 1], end: dates[0]})
          dialog.current?.showModal()
        }}>Custom</button>
      </div>}
    </div>
    <dialog ref={dialog} aria-labelledby="au-title" aria-describedby="au-help">
      <form noValidate onSubmit={event => {
        event.preventDefault()
        if (error) return
        setDays(draft)
        dialog.current?.close()
      }}>
        <h2 id="au-title">Custom range</h2>
        <p id="au-help">Both dates included (UTC). Available from {dates[29]} to {dates[0]}.</p>
        {(['start', 'end'] as const).map(key => <label key={key}>
          {key === 'start' ? 'Start date' : 'End date'}
          <input type="date" required min={dates[29]} max={dates[0]} value={draft[key]}
            aria-describedby="au-error" onChange={event => setDraft({...draft, [key]: event.target.value})}/>
        </label>)}
        <div id="au-error" role="alert">{error}</div>
        <div className="au-actions">
          <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="submit" disabled={!!error}>Apply</button>
        </div>
      </form>
    </dialog>
    {data && custom && <div className="au-dates" role="status">{days.start}{days.start !== days.end && ' – ' + days.end} UTC</div>}
    {!data ? <article role="alert">Couldn’t load usage. {records === undefined && <button onClick={() => setData(load(read))}>Retry</button>}</article> :
      expired ? <article role="alert">{expired}</article> :
      <>
        {incomplete && <article role="status">Calls without unique IDs are excluded to avoid double counting. Choose a device above to see its full usage.</article>}
        {!rows.length && !incomplete && <article role="status">No calls in this time range.</article>}
        {rows.length > 0 &&
          <>
            <article className="au-overview">
              <div className="au-totals" aria-live="polite" aria-atomic="true">
                <div>Model calls<strong>{format(calls)}</strong></div>
                <div>Total tokens<strong>{format(tokens)}</strong></div>
              </div>
              <div className="au-rate">Cache hit rate <b>{rate === null ? '—' : rate.toFixed(2) + '%'}</b></div>
              <div className="au-track"><div style={{width: (rate ?? 0) + '%'}} /></div>
              <dl>{keys.map(key => <div key={key}><dt>{categories[key]}</dt><dd>{format(counts[key])}</dd></div>)}</dl>
            </article>
            <article className="au-models">
              <h2>Model breakdown</h2>
              <table aria-label="Model breakdown">
                <thead><tr><th scope="col">Model</th>{column('calls', 'Calls')}{column('tokens', 'Total tokens')}</tr></thead>
                <tbody>{rows.map(row => <tr key={JSON.stringify([row.provider, row.model, row.tier])}>
                  <th scope="row">{row.model}
                    <small>{row.provider} · <span className="au-tier" title="Reasoning tier">{row.tier}</span></small>
                  </th>
                  <td>{format(row.calls)}</td><td>{format(row.tokens)}</td>
                </tr>)}</tbody>
                <tfoot><tr><th scope="row">Total</th><td>{format(calls)}</td><td>{format(tokens)}</td></tr></tfoot>
              </table>
              <small className="au-note">Calls include subsessions. Tokens include cache reads and writes.</small>
            </article>
          </>}
      </>}
  </section>
}
