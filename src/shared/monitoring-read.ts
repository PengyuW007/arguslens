// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Reserved wire types only. The current desktop snapshot is not this API.
// Instants are UTC ISO 8601 strings. Decimal strings preserve integer and money precision.
type Instant=string
type Decimal=string
type Id=string
type Identity={id:Id,version:Decimal}
type Device=Identity & {
 name:string,platform:string,clientType:'desktop'|'reader',clientVersion:string,
 lastOnlineAt:Instant|null,revokedAt:Instant|null
}
type SyncStatus=Identity & {
 deviceId:Id,module:'usage'|'accounts'|'quotas'|'intelligence'|'alerts',
 state:'current'|'stale'|'offline'|'failed'|'revoked',lastSuccessfulSyncAt:Instant|null
}
type Usage=Identity & {
 deviceId:Id|null,sourceId:Id|null,providerId:Id|null,start:Instant,end:Instant,timeZone:string,
 calls:Decimal,totalTokens:Decimal,input:Decimal,output:Decimal,reasoning:Decimal,
 cacheRead:Decimal,cacheWrite:Decimal,cacheHitRate:Decimal|null,usd:Decimal|null
}
type Account=Identity & {
 providerId:Id,maskedName:string|null,plan:string|null,type:string,status:string,
 association:'verified'|'device'
}
type Quota=Identity & {
 quotaId:Id,accountId:Id,deviceId:Id,windowName:string,windowType:string,durationSeconds:number|null,
 scope:'account'|'model-group'|'model'|'unknown',total:Decimal|null,used:Decimal|null,
 remaining:Decimal|null,remainingPercent:Decimal|null,unit:string,currency:string|null,
 officialResetAt:Instant|null,collectedAt:Instant,syncedAt:Instant,validUntil:Instant|null,
 lastSuccessAt:Instant|null,lastErrorAt:Instant|null,errorCode:string|null,status:'fresh'|'stale'|'failed'|'unknown'
}
type Intelligence=Identity & {
 type:'reset-forecast'|'quota-alert'|'model-release'|'product-update',
 providerIds:Id[],modelIds:Id[],accountIds:Id[],quotaIds:Id[],
 title:string,summary:string,sourceUrl:string|null,publishedAt:Instant,updatedAt:Instant,
 expiresAt:Instant|null,severity:string,status:'active'|'revised'|'canceled'|'expired'|'confirmed'|'resolved',
 replaces:Id|null,dedupKey:string
}
type Resources={
 getCurrentUser:{id:Id}
 getDevices:Device
 getSyncStatus:SyncStatus
 getUsageSummary:Usage
 getModelBreakdown:Usage & {modelId:Id|null,variant:string|null}
 getProviderAccounts:Account
 getQuotaSnapshots:Quota
 getQuotaModelMappings:Identity & {quotaId:Id,modelId:Id}
 getResetForecasts:Intelligence & {type:'reset-forecast',predictedAt:Instant,deadline:boolean}
 getQuotaAlerts:Intelligence & {type:'quota-alert',condition:'low'|'exhausted'|'recovered',
   threshold:Decimal,value:Decimal,unit:string,currency:string|null,triggeredAt:Instant,
   lastObservedAt:Instant,resolvedAt:Instant|null}
 getIntelligenceEvents:Intelligence
}
type Change={resource:keyof Resources,id:Id,version:Decimal,operation:'upsert'|'delete'|'invalidate'}
type Query={
 deviceId?:Id,providerId?:Id,accountId?:Id,type?:string,status?:string,
 from?:Instant,to?:Instant,range?:'today'|'7d'|'30d'|'all',timeZone?:string,
 order?:'asc'|'desc',cursor?:string,limit?:number
}
type Page<T>={
 schemaVersion:1,serverTime:Instant,lastSuccessfulSyncAt:Instant|null,
 cursor:string|null,hasMore:boolean,items:T[]
}
type ReadResult<T>=Page<T>|{error:'device_required'|'cursor_expired'|'forbidden'|'unsupported'}
export type MonitoringReader={
 [K in keyof Resources]:(query?:Query)=>Promise<ReadResult<Resources[K]>>
} & {getChangesSince:(query:Pick<Query,'cursor'|'limit'>)=>Promise<ReadResult<Change>>}
