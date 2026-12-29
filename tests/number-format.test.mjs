// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

import assert from 'node:assert/strict'
import test from 'node:test'
import {compactCount,formatMoney,formatNumber,percentage,unitPrice} from '../src/shared/count.ts'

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

test('Compact labels and bounded details never replace the raw clipboard value',()=>{
  for (const [kind,input,short,detail] of [
    ['money',66.8559872,'66.86','66.86'],
    ['money',117.7122044,'117.71','117.71'],
    ['money',1234567.891234,'1.23M','1,234,567.89'],
    ['money',999.995,'1K','1,000.00'],
    ['money',0.1+0.2,'0.30','0.30'],
    ['money','0.01000000','0.01','0.01'],
    ['money',-0.000125365,'−(<0.01)','−(<0.01)'],
    ['money',1.234e-10,'<0.01','<0.01'],
    ['money',0,'0.00','0.00'],
    ['money','-1.005','-1.01','-1.01'],
    ['money','10000004999999999.995','10,000T','10,000,005,000,000,000.00'],
    ['duration',1.234567,'1.23','1.23'],
    ['duration',0.0001,'<0.01','<0.01'],
    ['duration',1234.555,'1.23K','1,234.56'],
    ['count',0.000125365,'<0.01','0.00012537'],
    ['count',1823,'1.82K','1,823'],
    ['count',120263891,'120.26M','120,263,891'],
    ['count','10000004999999999','10,000T','10,000,004,999,999,999'],
    ['price',0.141953125,'0.141953','0.14195313'],
    ['price',0.00012536,'0.000125','0.00012536'],
    ['percent',86.563245,'86.56%','86.5632%'],
    ['percent',99.99999,'>99.99%','>99.9999%'],
    ['percent',0.00001,'<0.01%','1E-5%'],
    ['change',-0.0009,'−(<0.01%)','-0.0009%'],
    ['change',0.005,'+<0.01%','+0.005%'],
    ['change',16432.30567,'+16,432.31%','+16,432.3057%'],
    ['change',0,'0%','0%'],
    ['hitRate',99.99999,'>99.99%','>99.9999%'],
    ['hitRate',25,'25.00%','25%']
  ]) {
    for (const currency of ['USD','CNY']) {
      assert.equal(formatNumber(input,kind,'compact',currency),short)
      assert.equal(formatNumber(input,kind,'detail',currency),detail)
      assert.equal(formatNumber(input,kind,'raw',currency),String(input))
    }
  }
  for (const mode of ['compact','detail','raw']) {
    for (const missing of [null,undefined,NaN,Infinity,'']) assert.equal(formatNumber(missing,'money',mode),'—')
    assert.equal(formatNumber('1234.56780','money',mode,'KWD'),'1234.56780')
  }
})
