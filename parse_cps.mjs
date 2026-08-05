import { readFileSync, writeFileSync } from 'node:fs'

const BOOKS = [
  { file:'data/cps_741.html', label:'必修一' },
  { file:'data/cps_742.html', label:'必修二' },
  { file:'data/cps_743.html', label:'必修三' },
  { file:'data/cps_744.html', label:'选必一' },
  { file:'data/cps_745.html', label:'选必二' },
  { file:'data/cps_746.html', label:'选必三' },
  { file:'data/cps_747.html', label:'选必四' },
]

const clean = t => t.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&')
  .replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
  .replace(/[\u200b\ufeff]/g,'').replace(/[\r\n]+/g,' ').trim()

// 带音标词条: [□*]word (ph[/或[]]) [pos.] def（词性后允许无空格）
const RE_ITEM = /^[□*\s]*([A-Za-z][A-Za-z0-9\-'() ]*?)\s*(?:\/([^\/]+?)\/|\[([^\]]+?)\])\s*(?:([A-Za-z]{1,6}(?:\s*&\s*[A-Za-z]{1,6})?\.?)\s*)?([\u4e00-\u9fa5].*)$/
// 无音标短语: word [.] def(汉字开头)
const RE_PHRASE = /^[□*\s]*([A-Za-z][A-Za-z0-9\-'() ]*?)(?:\s*\.\s*)?([\u4e00-\u9fa5].*)$/

// 长段落流式解析：一段内提取多个带音标词条
function parseLong(t, unit, book){
  const out = []
  let rest = t
  const RE_STREAM = /[□*\s]*([A-Za-z][A-Za-z0-9\-'() ]*?)\s*(?:\/([^\/]+?)\/|\[([^\]]+?)\])\s*(?:([A-Za-z]{1,6}(?:\s*&\s*[A-Za-z]{1,6})?\.?)\s*)?([\u4e00-\u9fa5][^□*]*?)(?=\s*(?:[□*]*[A-Za-z][A-Za-z0-9\-'() ]*)\s*(?:\/|\[)|\s*(?:[□*]*[A-Za-z][A-Za-z0-9\-'() ]*)\s*[\u4e00-\u9fa5]|$)/
  while(rest && rest.length){
    rest = rest.replace(/^\s+/, '')
    if(/^▲Unit/.test(rest)||!rest) break
    const m = rest.match(RE_STREAM)
    if(!m){ // 尝试短语
      const pm = rest.match(/^[□*\s]*([A-Za-z][A-Za-z0-9\-'() ]*?)(?:\s*\.\s*)?([\u4e00-\u9fa5][^□*]*?)(?=\s*(?:[□*]*[A-Za-z][A-Za-z0-9\-'() ]*)\s*(?:\/|\[)|\s*(?:[□*]*[A-Za-z][A-Za-z0-9\-'() ]*)\s*[\u4e00-\u9fa5]|$)/)
      if(pm && pm[1] && pm[2]){ out.push({word:pm[1].trim().toLowerCase(), ph:'', pos:'phrase', def:pm[2].trim(), unit:unit?`${book} Unit${unit}`:'', book}); rest = rest.slice(pm[0].length) }
      else rest = rest.slice(1)
      continue
    }
    out.push({ word:m[1].trim().toLowerCase(), ph:(m[2]||m[3]||'').trim(), pos:(m[4]||'').trim(), def:m[5].trim(), unit:unit?`${book} Unit${unit}`:'', book })
    rest = rest.slice(m[0].length)
  }
  return out
}

const all = []
for(const B of BOOKS){
  const s = readFileSync(B.file,'utf8')
  // 正文起始: 找 ▲Unit,向前找最近的 <p 确保第一个词条 p 完整
  const mk = s.indexOf('▲Unit')
  if(mk<0){ console.log('跳过', B.label); continue }
  let start = s.lastIndexOf('<p', mk)
  if(start<0) start = mk
  let body = s.slice(start)
  const e = body.indexOf('你可能感兴趣')
  if(e>0) body = body.slice(0,e)
  const ps = body.match(/<p[^>]*>([\s\S]*?)<\/p>/g) || []
  let unit = 0, n=0
  for(const p of ps){
    let t = clean(p)
    if(!t) continue
    const um = t.match(/^(?:▲Unit|Unit)\s*(\d+)/)
    if(um){ unit = +um[1]; continue }
    if(/^注[:：]/.test(t)) continue
    t = t.replace(/^\d+[.、]?\s*/,'') // 去掉行首序号（如 "1 artificial"）
    const book = B.label
    const long = (t.match(/[□*\s]*[A-Za-z][A-Za-z0-9\-'() ]*?\s*(?:\/|\[)/g)||[]).length
    if(t.length>120 && long>1){
      const arr = parseLong(t, unit, book)
      for(const w of arr){ if(w.word && w.def){ w.word = w.word.replace(/\s*[.·]+\s*$/,''); all.push(w); n++ } }
      continue
    }
    let w
    if(t.includes('/') || t.includes('[')){
      const m = t.match(RE_ITEM)
      if(m){
        w = { word:m[1].trim().toLowerCase(), ph:(m[2]||m[3]||'').trim(), pos:(m[4]||'').trim(), def:m[5].trim().replace(/^[\s.，,、；;·]+/,''), unit:unit?`${book} Unit${unit}`:'', book }
      }
    }
    if(!w){
      const m = t.match(RE_PHRASE)
      if(m && /[A-Za-z]/.test(m[1])){ w = { word:m[1].trim().toLowerCase(), ph:'', pos:'phrase', def:m[2].trim(), unit:unit?`${book} Unit${unit}`:'', book } }
    }
    if(w && w.word && w.def){
      w.word = w.word.replace(/\s*[.·]+\s*$/,'')
      all.push(w); n++
    }
  }
  console.log(`${B.label}: ${n} 词条, 末单元 ${unit}`)
}

const seen = new Set()
const uniq = []
for(const w of all){ const k=w.word+'|'+w.def; if(!seen.has(k)){ seen.add(k); uniq.push(w) } }
writeFileSync('words_wyb.json', JSON.stringify(uniq))
console.log('总词条:', uniq.length)
const byUnit = {}
uniq.forEach(w=>{ byUnit[w.unit]=(byUnit[w.unit]||0)+1 })
Object.entries(byUnit).sort((a,b)=>a[0].localeCompare(b[0],'zh')).forEach(([u,c])=>console.log(' ', u||'(未分组)', c))
