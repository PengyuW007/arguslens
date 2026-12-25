// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {useLabels} from './language'
export default function Placeholder({title}: {title: string}) {
  const {t} = useLabels()
  return <section style={{padding: 16}}><h1>{title}</h1>{t('This page is not included in this preview.')}</section>
}
