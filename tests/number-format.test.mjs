// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import test from 'node:test'
import {compactCount,formatMoney,percentage,unitPrice} from '../src/shared/count.ts'

test('USD and CNY distinguish cents, signed sub-cent readings, zero and missing prices',()=>{
  for (const currency of ['USD','CNY']) {
    for (const [input,expected] of [
      [66.8559872,'66.86'],[117.7122044,'117.71'],[1.005,'1.01'],['-1.005','-1.01'],
      [4,'4.00'],['0.010','0.01'],[0.00999,'<0.01'],[1e-24,'<0.01'],[-1e-24,'−(<0.01)'],
      [0,'0.00'],[-0,'0.00'],['0.0000','0.00'],[null,'—'],[undefined,'—'],
      [NaN,'—'],[Infinity,'—'],['','—'],['  ','—'],['0x40','—'],['12 credits','—']
    ]) assert.equal(formatMoney(input,currency),expected,String(input))
  }
  assert.equal(formatMoney('1234.56780','KWD'),'1234.56780')
})

test('Money and counts promote rounded suffixes without dropping decimal text precision',()=>{
  for (const [value,expected] of [
    [1000,'1K'],[1234567,'1.23M'],[999994,'999.99K'],[999995,'1M'],
    [999995000,'1B'],[-999995000000,'-1T'],[1200000000000,'1.2T'],
    ['10000004999999999','10,000T'],['10000005000000000','10,000.01T']
  ]) {
    assert.equal(compactCount(value),expected)
    assert.equal(formatMoney(value),expected)
  }
  assert.equal(formatMoney('999.99499999999999999'),'999.99')
  assert.equal(formatMoney(999.995),'1K')
  assert.equal(formatMoney('999994.9999999999999'),'999.99K')
  assert.equal(formatMoney(-999.995),'-1K')
  assert.equal(formatMoney(1000.01),'1K')
})

test('Unit rates keep small quotes distinct and percentages preserve partial windows',()=>{
  assert.equal(compactCount(0.00004),'<0.01')
  assert.equal(unitPrice(0.00004),'0.00004')
  assert.equal(unitPrice(0.141953125),'0.141953')
  assert.equal(unitPrice(0.000000012345),'1.23E-8')
  assert.equal(unitPrice(0),'0')
  assert.equal(unitPrice(12345),'12.35K')
  assert.equal(unitPrice(null),'—')
  assert.equal(percentage(undefined),'—')
  assert.equal(percentage(0),'0%')
  assert.equal(percentage(0.0001),'<0.01%')
  assert.equal(percentage(62.555),'62.56%')
  assert.equal(percentage(99.99999),'>99.99%')
  assert.equal(percentage(100),'100%')
  assert.equal(percentage(25,true),'25.00%')
})
