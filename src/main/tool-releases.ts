// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Release checksums from the vendors' manifests and npm dist.integrity.
// Update these pins alongside the matching native release versions below.
const digests:Record<string,string>={
  'agy-darwin-arm64':'09abca1355013b26cc7a711bd058c5a21318e4ba1a2f29dcef569bb3901e576088f3bcdcc30a0d680e43ce419aad9db336d89226582b897930c570ea68a75852',
  'agy-darwin-x64':'82f23d448283f92bc55569731d0359e24e7fae4124fda866a28785f86b832ab2c68206b0227d46fdab07190d3b20f7ce9855b994ee0f98f7deaa0d7665f49144',
  'agy-win32-arm64':'993ec08f5e94b532322a163f1ce8ea65c94d8329d0aa5265e27db668d4e8d92362328c21279f60bc1dfb30d913de496969889e76b9f78c83cb2d7c78164a5f9f',
  'agy-win32-x64':'59bcd55817b88e2a499e709ee45aafe8fcd79e29f5f81c160ccf292e1229e027e25923e715b7b53ac0453b1b8580a5e7ea7312ba5c6455a3018cd072d7e9f11a',
  'aihubmix-darwin-arm64':'059d73b2779c3cb968b42415c64b767302ffb740572ab5744a5da58eda2658b9',
  'aihubmix-darwin-x64':'9f9d6cace126cfbd01f872fe591d1c11b88c58e6436a6cd9d74982d22cc6b2be',
  'aihubmix-win32-x64':'42404f11a22c01d0beae58da7fdff7906f2ef2dde35fd35104d2086dcce83c5a',
  'arkcli-darwin-arm64':'a7b7afc3ae859a5c93068aeabb8bcaa620fee67caaee542d2108368038679fb88f0a1719a76ec8bb72753af23dbd14ac9b9bd19eb63a3ebb28444ea128bdc1fc',
  'arkcli-darwin-x64':'80ee1f4584c7c4268770e6bd65c6a8fc13d27be01fbf6135ba1868ac5fc6b8e8414a968030d42b5b2b611eb2c316f2f9a534c76648b33ed224c12824ae8e2063',
  'arkcli-win32-arm64':'ee96891614022e2b122634bb787dfd38e8b3b43f3472f31b3ba70f602c58187e7d8bcb3d641eb680c57ab96d4f96f4cc7252af771cebb30b844966d1febe2ac0',
  'arkcli-win32-x64':'997b10d6a815a09c208c1162ec1e53d662e0eb1dbcab2e40145a9ffc30fa4838a9908e03f180093bf18c6910f52e91bb6e21996060eb0015d1d1c1223102c052',
  'claude-darwin-arm64':'ca00069f604f4a5aebde40028ae3c6e4fde47886f830425a50555621daae1f663eddc4eb23058a0a8c29d47a817d08b75144beab460230ad2fdcbaae70cd10d8',
  'claude-darwin-x64':'e3e285877f51c69e6b5137ed194652e1a6cc6f4aed7f286f45577fe8d5a892d201b04fa599f30c54c9868a9ab534a4bea14211472be9a9f901339e0f600f6abb',
  'claude-win32-arm64':'fb8f65d98901a2028b27c051243e15aa5108cafa271bbbe105bbe737838cd3d3e377c5e2228dff68f2fe9ea148246e135bd635f1bae0a7af801fc1f834d5f421',
  'claude-win32-x64':'6fdc92e6012741319b36cbb714885baa5810f60ed8a6573d542656b8e1d1d98e1673df7a899feef3edc113c5b62243c69f4fa2aa7697ffb810f8d65b2f738718',
  'codex-darwin-arm64':'d7d206f1f3469b034fa9d90ff44bac7c324a08fd627b1afe5aaa6050c4810f97d2b2d2b6e69e06fa0e30e371b5325bb6f3a3c8fa71440d6c80d5b8d5493c4024',
  'codex-darwin-x64':'01cb5ac96899d6c395402664644305cd1079784622f016a27ac6aff902d94a4c231fc6533cc45554cffd991907457bf42d876c8d8ac4afca242923cd8aa98708',
  'codex-win32-arm64':'5e09bfc8bfda5e8c8fdc018c3ca0867fb9f430aeacbc08c4afd2990a3a1d6c69e11124cb129c60c35dd0a2d738b30c9c6ea99154b39332f02babf8eb54e15b73',
  'codex-win32-x64':'77696f2fcf4f1b622a50ea05eba11e18e50ff6cc215dc5c3ae370452a7f4a04c1aea35166c61a98baa67656ba0af852caac1cd70f80c940e499c720d447ea0d1',
  'copilot-darwin-arm64':'7c7f5fdf2e8d1431c96e8cbf1b2d019a5ad5d7dbc2d80abcdc7c070660e16c75032a0654456bb6341bb8b7b497a49818c97fd324aff6b3024ea3731d98df124a',
  'copilot-darwin-x64':'89eca74db1bf4093275ef796095469b114bdd8d63db0956a66b8eee30667310504ccf17dc0ed30b42dcaa0625e002929c157980691fe34218b08eb20589e1e71',
  'copilot-win32-arm64':'59bad38f4fd10f1ec88bb4574bfa8c408e741eeaa0d2c60602d682b00527324b37b05e440721dc7e813aea75079c2693196466217a2fe6f6fab9b23cd3868b71',
  'copilot-win32-x64':'8fef388f8a6c312d37d0325e722a23b79f580775df1113f5ec5f727c11e872a620119a1a98a7fc69c31e2c55547b7f86dc3ce2c5df9827b885a52f8bcdc2fdeb',
  'grok-darwin-arm64':'f2bcda2e0fa5c9a0606d3e52f75ffe0956ee2c999265bbe5273b42c9e0cbf5c0',
  'grok-darwin-x64':'456d45b25db31e9e6ff8213c37c5d1bf81b79467b6ac039e38d57063c8ffa830',
  'grok-win32-arm64':'e42c4e4d68a630a8d5f3c4b2f7d48c91ef500de628cc41dde4a2cdb1d0a125a5',
  'grok-win32-x64':'05e6f2b609831c107df3080af30abc94e72127b340158f7c35efe2a61218d872',
  'kimi-darwin-arm64':'91671eeb96fc967b845aa7b9b6ce5b4d152679fbbaba3b12fc7a84e6b15f5740',
  'kimi-darwin-x64':'03fbd628a7fac75b88c00ffe3de2af8729d77566f041425d0fc56f134bdb85b5',
  'kimi-win32-arm64':'d6c39fc22d1f4137b530f6e2a222a8a18f0db0f6a0f179a03a92560df2424283',
  'kimi-win32-x64':'33ab8c69d03ac2674cf97ae3dd7be84e792a037210c9e6c2eca0fbc7bbf40a98',
  'kiro-cli-darwin-arm64':'743bd98c0a19eb3cc2f07ce22b732116c9cb48cd9ed4f8a2f497d8dad8c7d04d',
  'kiro-cli-darwin-x64':'743bd98c0a19eb3cc2f07ce22b732116c9cb48cd9ed4f8a2f497d8dad8c7d04d',
  'muse-darwin-arm64':'5912277c370f588216b182d2df9b747cf0cfe019cb68d4b3ea5b4a4642bde272',
  'muse-darwin-x64':'090887eea7ddd74cad650fb4974d35492e21fcb2daabfda57f93570dcdfec41e',
  'muse-win32-arm64':'6bb607ab39453283252582034f504776dbd9116da3563954b7ce68f1aedf8019',
  'muse-win32-x64':'99312f8592c9cc94ff487e289b81b4828487a3832cbc926ccb214e3dec9445a4'
}

const clients={
  codex:'codex','claude-code':'claude',copilot:'copilot',grok:'grok','meta-muse':'muse',
  'kimi-code':'kimi',kiro:'kiro-cli',antigravity:'agy','ark-coding-plan':'arkcli',aihubmix:'aihubmix'
} as const
export type SetupID=keyof typeof clients
export function setupID(value:unknown):value is SetupID{
  return typeof value==='string'&&Object.hasOwn(clients,value)
}

export function releaseFor(id:unknown,platform=process.platform,arch=process.arch){
  if(!setupID(id)||!['darwin','win32'].includes(platform)||!['x64','arm64'].includes(arch))return
  const name=clients[id]
  const target=platform+'-'+arch
  const digest=digests[name+'-'+target]
  if(!digest)return
  const win=platform==='win32',arm=arch==='arm64',ext=win?'.exe':''
  const os=win?'windows':'darwin',cpu=arm?'arm64':'amd64'
  const vendor=win?'windows':'macos',machine=arm?'aarch64':'x86_64'
  const build=(version:string,url:string,member?:string)=>({name,version,url,member,digest})
  function npm(pkg:string,version:string,member:string){
    const dependency=pkg==='@openai/codex'?pkg:pkg+'-'+target
    const tag=version+(pkg==='@openai/codex'?'-'+target:'')
    return build(version,'https://registry.npmjs.org/'+dependency+'/-/'+dependency.split('/')[1]+'-'+tag+'.tgz','package/'+member+ext)
  }
  switch(name){
    case 'grok':return build('2.0.31','https://x.ai/cli/unified/agent-host-2.0.31-'+vendor+'-'+machine+ext)
    case 'muse':return build('1.5.5-R11585.1','https://lookaside.facebook.com/lookaside/muse/download/?channel=muse&version=1.5.5-R11585.1&file=muse-'+(arm?'aarch64':'x86')+'-'+vendor+ext)
    case 'kimi':return build('2.12.0','https://cdn.kimi.ai/kimi-code/binaries/2.12.0/kimi-code-'+target+ext)
    case 'agy':return build('1.6.7','https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.7-6098544143237120/'+os+'-'+(arm?'arm':'x64')+'/cli_'+(win?'windows':'mac')+'_'+arch+(win?'.exe':'.tar.gz'),win?undefined:'antigravity')
    case 'kiro-cli':return build('3.14.0','https://prod.download.cli.kiro.dev/stable/3.14.0/kirocli-universal-darwin.zip','kirocli/bin/kiro-cli')
    case 'aihubmix':return build('0.4.0','https://github.com/AIhubmix/platfrom-cli/releases/download/v0.4.0/aihubmix_'+os+'_'+cpu+ext)
    case 'codex':return npm('@openai/codex','0.180.0','vendor/'+machine+(win?'-pc-windows-msvc':'-apple-darwin')+'/bin/codex')
    case 'claude':return npm('@anthropic-ai/claude-code','2.1.358','claude')
    case 'copilot':return npm('@github/copilot','1.0.129','copilot')
    case 'arkcli':return npm('@volcengine/ark-cli','1.0.115','bin/arkcli-'+os+'-'+cpu)
  }
}
