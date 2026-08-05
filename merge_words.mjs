import { readFileSync, writeFileSync } from 'node:fs'

const wyb = JSON.parse(readFileSync('words_wyb.json', 'utf8'))
const base = JSON.parse(readFileSync('words_final.json', 'utf8'))

const normPos = p => String(p||'').replace(/\./g,'').replace(/\s+/g,' ').trim()

// 外研版词条优先（带 unit）
const out = []
const seen = new Set()
for(const w of wyb){
  const key = w.word.toLowerCase()
  if(seen.has(key)) continue
  seen.add(key)
  out.push({ word:key, ph:w.ph||'', pos:normPos(w.pos)||'', def:w.def||'', unit:w.unit||'' })
}

// 3500 词补充：不在外研版词库中的（单词本体不在即可）
const wybWords = new Set(wyb.map(w=>w.word.toLowerCase()))
let added = 0
for(const w of base){
  const key = (w.word||'').toLowerCase()
  if(!key || seen.has(key) || wybWords.has(key)) continue
  seen.add(key)
  out.push({ word:key, ph:w.ph||'', pos:normPos(w.pos)||'', def:w.def||'', unit:'' })
  added++
}

writeFileSync('words_all.json', JSON.stringify(out))
const kb = (Buffer.byteLength(JSON.stringify(out))/1024).toFixed(0)
console.log('外研版:', wyb.length, '| 3500补充:', added, '| 合并总词:', out.length, '|', kb+'KB')
