// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React from 'react'
import type {Display} from '../display'

const tiers=['low','medium','high','xhigh']
export function Tier({ui,variant,requested}:{ui:Display,variant?:string,requested?:string}){
 if(!variant)return <span role="img" title={ui.t('variantMissing')} aria-label={ui.t('variantMissing')}>—</span>
 const level=tiers.indexOf(variant)
 if(level<0)return <span className="event-value" title={variant}>{variant}</span>
 const label=ui.value(variant)
 const help=ui.t('variant')+' · '+label+(label.toLowerCase()===variant?'':' ('+variant+')')+
   (requested&&requested!==variant?' · '+ui.t('requestedTier')+' '+ui.value(requested):'')
 return <span className="tier-bars" title={help} role="img" aria-label={help}>
   <svg width="21" height="16" viewBox="0 0 21 16" fill="currentColor" aria-hidden="true">
     {tiers.map((tier,i)=><rect key={tier} x={1+i*5} y={10-i*3} width="4" height={5+i*3} rx="1" opacity={i<=level?1:.19}/>)}
   </svg>
 </span>
}
