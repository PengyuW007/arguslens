// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {displayValue,formatters,translate,type Language,type Message} from '../shared/i18n'

export function display(lang:Language){
 return {
   lang,
   t:(key:Message)=>translate(lang,key),
   value:(code?:string)=>displayValue(lang,code),
   ...formatters(lang)
 }
}

export type Display=ReturnType<typeof display>
