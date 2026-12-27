// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

export const publishers = {
  OpenAI: 'https://openai.com/news/rss.xml',
  Cursor: 'https://cursor.com/changelog/rss.xml',
  Gemini: 'https://blog.google/products-and-platforms/products/gemini/rss/',
}

export const publicAuthors = ['thsottiaux','OpenAIDevs','sama'] as const

// Recheck links at both boundaries. The reader can receive snapshots from other clients.
export function originalLink(author:string, value:unknown):string|undefined {
  if(typeof value!=='string'||value.length>360)return
  const social=/^https:\/\/x\.com\/(\w+)\/status\/\d{15,20}$/.exec(value)
  if(social && social[1]===author)return value
  if(author==='thsottiaux'&&/^https:\/\/bsky\.app\/profile\/did:plc:rcelwndiefenpjvnm6uood4t\/post\/[a-z0-9]+$/.test(value))return value
  const match=/^https:\/\/([a-z.]+)\/([a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)$/.exec(value)
  if(!match)return
  const [,host,path]=match
  if(author==='OpenAI'&&host==='openai.com'&&path.startsWith('index/')||
     author==='Cursor'&&host==='cursor.com'&&path.startsWith('changelog/')||
     author==='Gemini'&&host==='blog.google'&&/^(products-and-platforms|innovation-and-ai|technology|products)\//.test(path))return value
}
