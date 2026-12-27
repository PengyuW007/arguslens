// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {identity} from '../identity.ts'
import type {Account, WindowReading} from './mock.ts'

export function subscriptions(accounts: Account[], now: number) {
  const pools = new Map<string | symbol, {account: Account, readings: Map<string | symbol, WindowReading>}>()
  for (const account of accounts) {
    const key = identity(account.provider, account.accountId, account.poolId) ?? Symbol()
    for (const reading of account.windows) {
      const at = reading.at ?? account.synced
      if (!Number.isFinite(at) || at <= 0 || at > now) continue
      if (reading.balance ? !Number.isFinite(reading.remaining ?? reading.balance.spent) : !Number.isFinite(reading.remaining) ||
          reading.remaining < 0 || reading.remaining > 100 || (!reading.unknownReset && (reading.reset <= 0 ||
          !Number.isFinite(new Date(reading.reset).getTime())))) continue
      const group = pools.get(key) ?? {account: {...account, synced: at}, readings: new Map()}
      const window = identity(reading.windowId) ?? Symbol()
      if ((group.readings.get(window)?.at ?? -Infinity) >= at) continue
      group.readings.set(window, {...reading, at, stale: reading.stale ?? account.stale ?? false})
      if (at > group.account.synced) group.account = {...account, synced: at}
      pools.set(key, group)
    }
  }
  return Array.from(pools.values(), ({account, readings}) => ({...account, windows: [...readings.values()]}))
}
