// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useId, useRef, useState} from 'react'
import {LanguageSwitch, useLabels} from './language'
import {CalendarIcon} from './CalendarIcon'
import './time-picker.css'

type Dates = {start: string, end: string}

type Props<T> = {
  presets: readonly T[]
  value: T | Dates
  label: (preset: T) => string
  initialDates: Dates
  min?: string
  max: string
  help: string
  validate: (dates: Dates) => string
  onChange: (value: T | Dates) => void
}

export function TimePicker<T extends string | number>({
  presets, value, label, initialDates, min, max, help, validate, onChange
}: Props<T>) {
  const {t, locale} = useLabels()
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(initialDates)
  const error = editing ? validate(draft) : ''
  const current = typeof value === 'object' ? t('Custom') : label(value)
  return <>
    <button className="time-trigger" type="button" aria-haspopup="dialog"
      aria-label={t('Time range') + ', ' + current} onClick={() => {
        setEditing(typeof value === 'object')
        setDraft(initialDates)
        dialog.current?.showModal()
      }}>
      <CalendarIcon/>
      <span>{current}</span>
    </button>
    <dialog className="time-dialog" ref={dialog} aria-labelledby={id}>
      <form noValidate onSubmit={event => {
        event.preventDefault()
        if (!editing || error) return
        onChange(draft)
        dialog.current?.close()
      }}>
        <div className="time-dialog-title">
          <h2 id={id}>{t('Time range')}</h2>
          <LanguageSwitch/>
        </div>
        <div className="time-ranges" role="group" aria-label={t('Time range')}>
          {presets.map(range => <button key={range} type="button" aria-pressed={!editing && value === range}
            onClick={() => {
              onChange(range)
              dialog.current?.close()
            }}>{label(range)}</button>)}
          <button type="button" aria-expanded={editing} aria-controls={id + '-custom'} aria-pressed={editing}
            onClick={() => setEditing(true)}>{t('Custom')}</button>
        </div>
        <div id={id + '-custom'} className="time-custom" hidden={!editing} role="group" aria-label={t('Custom range')} aria-describedby={id + '-help'}>
          <p id={id + '-help'}>{help}</p>
          {(['start', 'end'] as const).map(key => <label key={key}>
            {t(key === 'start' ? 'Start date' : 'End date')}
            <input type="date" lang={locale} required min={min} max={max} value={draft[key]}
              aria-describedby={id + '-error'} onChange={event => setDraft({...draft, [key]: event.target.value})}/>
          </label>)}
          <div className="time-error" id={id + '-error'} role="alert">{t(error)}</div>
        </div>
        <div className="time-actions">
          <button type="button" onClick={() => dialog.current?.close()}>{t('Cancel')}</button>
          {editing && <button type="submit" disabled={!!error}>{t('Apply')}</button>}
        </div>
      </form>
    </dialog>
  </>
}
