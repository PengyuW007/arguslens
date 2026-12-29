// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {formatNumber} from '../shared/count'
import {Count,Money,Percent} from '../shared/NumberDetail'
import {useLabels} from './language'
import type {Connection} from './direct/client'
import {labels} from './direct/labels'

type Props = {data:Connection['reading'], at:number, now:number, historical:boolean}

export function ProviderReading({data,at,now,historical}:Props) {
  const {language,fullStamp,zone} = useLabels()
  const t = labels[language]
  const caption = historical ? t.lastSeen : t.left
  return <>
    <small>{t.metrics[data.provider]}</small>
    {data.provider === 'go' && data.windows.map(({remaining,reset},i) =>
      <div key={i} className="direct-window">
        <span>{t.windows[i]}</span>
        {reset <= now ? <small>{t.refreshDue}</small> : <>
          <b>{language==='zh' && caption+' '}<Percent value={remaining}/>{language==='en' && ' '+caption}</b>
          <progress aria-valuetext={formatNumber(remaining,'percent','detail')} value={remaining} max={100} aria-label={t.windows[i]}/>
          <small>{t.resets} · {fullStamp(reset)}</small>
        </>}
      </div>)}
    {data.provider === 'xai' && <strong><Money value={data.cents/100}/></strong>}
    {data.provider === 'copilot' && <>
      <strong>{data.used === null ? t.noUsage : <Count value={data.used}/>}</strong>
      <small>{data.period} · UTC</small>
    </>}
    <small>{historical ? t.stale : t.ago} · {fullStamp(at)} · {zone}</small>
  </>
}
