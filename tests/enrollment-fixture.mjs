// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import {deviceEnrollment} from '../src/main/desktop-auth.ts'
import {syntheticMac} from './mac-fixture.mjs'

export function installation(platform){
  const {record,signer}=syntheticMac()
  let saved,creates=0
  const native={async create(){creates++;return {publicKey:record.publicKey,handle:record.handle}},sign:signer}
  const binding=deviceEnrollment(record.url,platform,record.device,native,()=>saved,key=>saved=key)
  return {...binding,record,native,creates:()=>creates,lose:()=>saved=undefined}
}

// For projection tests only. Real challenge and signature checks run separately.
export async function mockPublisher({device},collect,send){
  const payload=await collect()
  await send({action:'publish',device,payload})
  return payload
}
