import React, {useState} from 'react'
import {categories, keys, readUsage, summarize, type Usage} from './data'
import './usage.css'

const format = (value: number) => value.toLocaleString('en-US')
type Metric = 'calls' | 'tokens'

function load(read: () => Usage[]) {
  try {
    return read()
  } catch {
    return null
  }
}

export default function UsagePage({read = readUsage}: {read?: () => Usage[]}) {
  const [data, setData] = useState(() => load(read))
  const [device, setDevice] = useState('')
  const [days, setDays] = useState(1)
  const [sort, setSort] = useState<Metric>('calls')
  const [descending, setDescending] = useState(true)
  const {counts, calls, tokens, rate, rows} = summarize(data ?? [], device, days)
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
    <h1>Task usage</h1>
    {!data ? <article role="alert">Couldn’t load usage. <button onClick={() => setData(load(read))}>Retry</button></article> :
      <>
        <div className="au-pair">
          <select aria-label="Device" value={device} onChange={event => setDevice(event.target.value)}>
            <option value="">All devices</option>
            {[...new Set(data.map(row => row.device))].map(name => <option key={name}>{name}</option>)}
          </select>
          <select aria-label="Time range" value={days} onChange={event => setDays(Number(event.target.value))}>
            <option value="1">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </div>
        {!rows.length ? <article role="status">No calls for this device and time range.</article> :
          <>
            <div className="au-pair">
              <article>Model calls<strong>{format(calls)}</strong><small>Includes subsessions</small></article>
              <article>Total tokens<strong>{format(tokens)}</strong><small>Includes cache reads and writes</small></article>
            </div>
            <article>
              <div className="au-rate">Cache hit rate <b>{rate === null ? '—' : rate.toFixed(2) + '%'}</b></div>
              <div className="au-track"><div style={{width: (rate ?? 0) + '%'}} /></div>
              <dl>{keys.map(key => <div key={key}><dt>{categories[key]}</dt><dd>{format(counts[key])}</dd></div>)}</dl>
            </article>
            <article className="au-models">
              <h2>Model breakdown</h2>
              <table aria-label="Model breakdown">
                <thead><tr><th scope="col">Provider / model</th>{column('calls', 'Calls')}{column('tokens', 'Total tokens')}</tr></thead>
                <tbody>{rows.map(row => <tr key={JSON.stringify([row.provider, row.model, row.tier])}>
                  <th scope="row"><small>{row.provider}</small>{row.model}
                    <small className="au-tier">{row.tier} reasoning</small>
                  </th>
                  <td>{format(row.calls)}</td><td>{format(row.tokens)}</td>
                </tr>)}</tbody>
                <tfoot><tr><th scope="row">Total</th><td>{format(calls)}</td><td>{format(tokens)}</td></tr></tfoot>
              </table>
            </article>
          </>}
      </>}
  </section>
}
