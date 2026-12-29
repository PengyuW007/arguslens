// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountIcon} from './AccountIcon'
import {useEffect, useId, useLayoutEffect, useRef, useState} from 'react'
import {useLabels} from './language'
import {CalendarIcon} from './CalendarIcon'
import './time-picker.css'

type Dates = {start: string, end: string}

function CustomDates({start, end, max}: Dates & {max: string}) {
  const {t, language} = useLabels()
  const label = useRef<HTMLSpanElement>(null)
  const crossYear = start.slice(0, 4) !== end.slice(0, 4)
  const single = start === end
  // These are calendar dates, not instants. Keep the year for older ranges.
  const showYear = crossYear || start.slice(0, 4) !== max.slice(0, 4)
  const display = (date: string) => showYear
    ? date.replaceAll('-', '/') : Number(date.slice(5, 7)) + '/' + Number(date.slice(8))
  const from = display(start)
  const to = display(end)

  useLayoutEffect(() => {
    const text = label.current
    const tools = text?.closest<HTMLElement>('.monitor-tools')
    const toolbar = tools?.parentElement
    const heading = toolbar?.querySelector('h1')
    if (single || crossYear || !text || !tools || !toolbar || !heading) return
    const fit = () => {
      // Measure the single line even after stacking so a wider toolbar can restore it.
      text.removeAttribute('data-stacked')
      const device = tools.querySelector('.au-device span')
      const tight = text.scrollWidth > text.clientWidth || tools.scrollWidth > tools.clientWidth ||
        (showYear && device !== null && device.scrollWidth > device.clientWidth) ||
        tools.offsetTop >= heading.offsetTop + heading.offsetHeight
      text.toggleAttribute('data-stacked', tight)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(toolbar)
    observer.observe(heading)
    observer.observe(tools)
    return () => observer.disconnect()
  }, [from, to, language, single, crossYear, showYear])

  if (single) return <span>{from}</span>
  return <span ref={label} className="time-dates" data-stacked={crossYear || undefined}>
    {!crossYear && <bdi className="time-inline">{from}–{to}</bdi>}
    <bdi className="time-pair">
      <small>{t('From')}</small><time dateTime={start}>{from}</time>
      <small>{t('To')}</small><time dateTime={end}>{to}</time>
    </bdi>
  </span>
}

type Props<T> = {
  presets: readonly T[]
  value: T | Dates
  label: (preset: T) => string
  applied?: Dates
  initialDates: Dates
  min?: string
  max: string
  description?: string
  help: string
  validate: (dates: Dates) => string
  onChange: (value: T | Dates) => void
}

export function TimePicker<T extends string | number>({
  presets, value, label, applied, initialDates, min, max, help, description, validate, onChange
}: Props<T>) {
  const {t, locale, calendarDate, zone} = useLabels()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const returning = useRef(false)

  function dismiss() {
    dialog.current?.close()
    trigger.current?.focus()
    if (history.state?.timePicker) {
      returning.current = true
      history.back()
    }
  }

  useEffect(() => {
    function back() {
      // A quick tap can reopen the picker before history.back() completes.
      if (returning.current) {
        returning.current = false
        if (dialog.current?.open) history.pushState({timePicker:true}, '')
      } else if (dialog.current?.open) {
        dialog.current.close()
        trigger.current?.focus()
      }
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(initialDates)
  const error = editing ? validate(draft) : ''
  const current = typeof value === 'object' ? t('Custom') : label(value)
  const period = applied ? calendarDate(applied.start) +
    (applied.start === applied.end ? '' : ' – ' + calendarDate(applied.end)) : t('All available history')
  return <>
    <button ref={trigger} className="time-trigger" type="button" aria-haspopup="dialog"
      aria-label={t('Time range') + ', ' + current + ', ' + period + ', ' + zone} onClick={() => {
        setEditing(typeof value === 'object')
        setDraft(initialDates)
        dialog.current?.showModal()
        if (!history.state?.timePicker) history.pushState({timePicker:true}, '')
      }}>
      <CalendarIcon/>
      {typeof value === 'object' ? <CustomDates {...value} max={max}/> : <span>{current}</span>}
    </button>
    <dialog className="time-dialog" ref={dialog} aria-labelledby={id}
      onCancel={event => { event.preventDefault(); dismiss() }}>
      <form noValidate onSubmit={event => {
        event.preventDefault()
        if (!editing || error) return
        onChange(draft)
        dismiss()
      }}>
        <div className="time-dialog-title">
          <h2 id={id}>{t('Time range')}</h2>
          <button className="account-close" type="button" aria-label={t('Close')} onClick={dismiss}>
            <AccountIcon name="close"/>
          </button>
        </div>
        <div className="time-context">
          {!editing && <strong>{period}</strong>}
          <bdi>{zone}</bdi>
        </div>
        <div className="time-ranges" role="group" aria-label={t('Time range')}>
          {presets.map(range => <button key={range} type="button" aria-pressed={!editing && value === range}
            onClick={() => {
              onChange(range)
              dismiss()
            }}>{label(range)}</button>)}
          <button type="button" aria-expanded={editing} aria-controls={id + '-custom'} aria-pressed={editing}
            onClick={() => {
              // The day or zone may have changed while the presets were open.
              if (!editing) setDraft(initialDates)
              setEditing(true)
            }}>{t('Custom')}</button>
        </div>
        <div id={id + '-custom'} className="time-custom" hidden={!editing} role="group" aria-label={t('Custom range')} aria-describedby={id + (description ? '-description' : '-help')}>
          <p id={id + '-help'}>{help}</p>
          {description && <span hidden id={id + '-description'}>{description}</span>}
          {(['start', 'end'] as const).map(key => <label key={key}>
            {t(key === 'start' ? 'Start date' : 'End date')}
            <input type="date" lang={locale} required min={min} max={max} value={draft[key]}
              aria-describedby={id + '-error'} onChange={event => setDraft({...draft, [key]: event.target.value})}/>
          </label>)}
          <div className="time-error" id={id + '-error'} role="alert">{t(error)}</div>
        </div>
        {editing && <button type="submit" disabled={!!error}>{t('Apply')}</button>}
      </form>
    </dialog>
  </>
}
