// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

const root='https://platform.openai.com/settings/organization/billing/'
export const billingPages=[
  {label:'Billing overview',url:root+'overview'},
  {label:'Credit grants',url:root+'credit-grants'}
] as const

export function isBillingPage(value:unknown){
  return billingPages.some(page=>page.url===value)
}

export type Grant={
  received:string
  expires:string
  kind:'Purchased'|'Promotional'|'Unclassified'
  remaining:number
  granted:number
}
export type GrantPreview={at:number,grants:Grant[]}
export type GrantResult=GrantPreview|'pageError'|'cancelled'|'failed'|'unsupported'|'timeout'
