import { readFileSync, writeFileSync } from 'node:fs'
const html = readFileSync('wordmaster.html', 'utf8')
const data = readFileSync('words_all.json', 'utf8')
const out = html.replace('/*__DATA__*/', data)
writeFileSync('index.html', out)
const kb = (Buffer.byteLength(out)/1024).toFixed(0)
console.log('已生成 index.html（', kb+'KB', '），词条数:', JSON.parse(data).length)
