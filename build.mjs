import { readFileSync, writeFileSync } from 'node:fs'

/* ===== 1) 解析 ECDICT（权威字段源）===== */
console.log('解析 ECDICT CSV...')
const csv = readFileSync('ecdict.csv', 'utf8')
function parseCsv(text){
  const rows=[]; let row=[], field='', inQ=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(inQ){
      if(c==='"'){ if(text[i+1]==='"'){field+='"';i++} else inQ=false }
      else field+=c
    } else {
      if(c==='"') inQ=true
      else if(c===','){ row.push(field); field='' }
      else if(c==='\n'){ row.push(field); rows.push(row); row=[]; field='' }
      else if(c!=='\r') field+=c
    }
  }
  return rows
}
const rows = parseCsv(csv)
const ecd = new Map()
for(const r of rows){
  if(!r[0] || ecd.has(r[0])) continue
  ecd.set(r[0], { ph:r[1]||'', trans:r[3]||'', pos:r[4]||'' })
}
console.log('ECDICT 词条:', ecd.size)

/* ===== 2) 词性/释义清洗 ===== */
const POSMAP = { a:'adj', ad:'adv', adj:'adj', adv:'adv', n:'n', v:'v', vt:'vt', vi:'vi',
  prep:'prep', conj:'conj', pron:'pron', num:'num', art:'art', int:'int',
  aux:'aux', modal:'modal', det:'det', link:'link' }
function normPos(p){
  if(!p) return ''
  const out=[], seen=new Set()
  for(const raw of p.split(/[;,\/\s]+/)){
    const k=POSMAP[raw.toLowerCase().replace(/\.$/,'')]
    if(k && !seen.has(k)){ seen.add(k); out.push(k) }
  }
  return out.length? out.join(' ') : ''
}
const POSRE = /^(?:adj|adv|vt|vi|prep|conj|pron|modal|aux|num|art|int|det|link|ad|a|n|v)\.?\s*/
function cleanCn(t){
  if(!t) return ''
  const line = (t.split('\n').map(x=>x.trim()).find(x=>x && !x.includes('[网络]'))) || ''
  return line.replace(POSRE,'').trim()
}

/* ===== 3) 解析 3500.txt（单词清单源）===== */
console.log('解析 3500.txt...')
const lines = readFileSync('3500.txt','utf8').split(/\r?\n/).map(l=>l.trim()).filter(l=>l)
function isWordLike(l){
  if(!/^[a-zA-Z]/.test(l)) return false
  if(/[\u4e00-\u9fa5]/.test(l)) return false
  if(/[.()\[\]]/.test(l)) return false
  return true
}
function cleanMeaning(means){
  let txt = means.join('；').replace(/\s+/g,' ').trim()
  txt = txt.replace(/^[a-z]{1,3}\s+(?=(?:ad|prep|conj|a|n|v|vt|vi|adv|art|int|aux|pron|num|modal|det)\.)/i,'').trim()
  let prev
  do{
    prev = txt
    txt = txt.replace(/^(?:adj|adv|vt|vi|prep|conj|pron|modal|aux|num|art|int|det|link|ad|a|n|v)\.\s*&?\s*/i,'').trim()
  }while(txt!==prev && txt.length>0)
  return txt
}
// 从释义开头提取词性序列：如 "n. 能力" → n；"a. & ad. n." → a ad n
function extractPos(means){
  const head = means.join(' ').slice(0,80)
  const set=[], seen=new Set()
  const re = /([a-z]{1,4})\.(?![a-z])/gi
  let m
  while((m=re.exec(head))){
    const k=m[1].toLowerCase()
    if(POSMAP[k] && !seen.has(k)){ seen.add(k); set.push(k) }
  }
  return set.join(' ')
}
const words=[]
let i=0
while(i<lines.length){
  const w=lines[i]
  if(w.startsWith('[') || !isWordLike(w)){ i++; continue }
  const pm = w.match(/^(\S+)\s*\((\S+)\)$/)
  let word = (pm?pm[1]:w).toLowerCase()
  i++
  let ph=''
  if(i<lines.length && lines[i].startsWith('[')){
    ph = lines[i].replace(/^\[|\]$/g,'').split(',')[0].trim()
    i++
  }
  const means=[]
  while(i<lines.length && !lines[i].startsWith('[') && !isWordLike(lines[i])){ means.push(lines[i]); i++ }
  const def = cleanMeaning(means)
  const posRaw = extractPos(means)
  if(!/^[a-z][a-z -']*$/.test(word) || word.length>30) continue
  words.push({ word, ph, def, pos:posRaw })
}
console.log('3500.txt 解析出候选词:', words.length)

/* ===== 4) 合并：word 经 ECDICT 校验，字段取自 ECDICT ===== */
const cap = w => w[0].toUpperCase()+w.slice(1)
// 原文错乱修正：w=单词名修正，ph=音标修正
const FIX = { 'cance':{w:'cancer'}, 'woo':{w:'wool'}, 'wood':{ph:'wʊd'} }
const final=[], seen=new Set()
let dropped=0, phMiss=0, defMiss=0, posMiss=0
const cleanPh = p => p.replace(/^'+|'+$/g,'')
for(const w of words){
  const fx = FIX[w.word] || {}
  const word = fx.w || w.word
  const e = ecd.get(word) || ecd.get(cap(word)) || ecd.get(word.toUpperCase())
  if(!e){ dropped++; continue }                    // ECDICT 查不到 → 拼写存疑，丢弃
  if(seen.has(word)) continue
  seen.add(word)
  const ph = fx.ph || w.ph || cleanPh(e.ph)
  const pos = normPos(w.pos) || normPos(e.pos)
  const def = cleanCn(w.def) || cleanCn(e.trans)
  if(!ph) phMiss++
  if(!def) defMiss++
  if(!pos) posMiss++
  final.push({ word, ph, pos, def, unit:'' })
}
console.log('丢弃(ECDICT未收录):', dropped)
console.log('最终词数:', final.length, '| 缺音标:', phMiss, '缺词性:', posMiss, '缺释义:', defMiss)

writeFileSync('words_final.json', JSON.stringify(final))
const kb = (Buffer.byteLength(JSON.stringify(final))/1024).toFixed(0)
console.log('JSON 大小:', kb+'KB')
