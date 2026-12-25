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
