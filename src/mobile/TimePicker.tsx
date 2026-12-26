// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {AccountIcon} from './AccountIcon'
import {useEffect, useId, useRef, useState} from 'react'
import {useLabels} from './language'
import {CalendarIcon} from './CalendarIcon'
import './time-picker.css'

type Dates = {start: string, end: string}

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
  // Both supported locales use month/day. Leave other years explicit in the picker.
  const shortDate = (date:string) => Number(date.slice(5, 7)) + '/' + Number(date.slice(8))
  const compact = typeof value === 'object' && [value.start, value.end].every(date => date.slice(0, 4) === max.slice(0, 4))
    ? shortDate(value.start) + (value.start === value.end ? '' : '–' + shortDate(value.end))
    : current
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
      <span>{compact}</span>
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
