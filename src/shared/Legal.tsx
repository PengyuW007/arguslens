// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import React from 'react'

declare const ARGUS_LEGAL:{url:string|null, license:string, notice:string, thirdParty:string}

export function Legal({mobile=false}:{mobile?:boolean}) {
  const {url,license,notice,thirdParty} = ARGUS_LEGAL
  return <div className="legal" lang="en">
    <strong>Copyright 2026 PengyuW007</strong>
    <details><summary>Mozilla Public License 2.0</summary><pre tabIndex={0}>{notice + '\n' + license}</pre></details>
    <details><summary>Third-party notices</summary><pre tabIndex={0}>{thirdParty}</pre></details>
    <details><summary>Source code</summary>
      {!url ? 'Local build. Ask the builder for the matching source.' :
        mobile ? <a href={url} target="_blank" rel="noopener noreferrer">{url}</a> :
        <label>Copy this address into your browser<input readOnly value={url} onFocus={e=>e.target.select()}/></label>}
    </details>
  </div>
}
