import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import subsetFont from 'subset-font'

const ROOT = path.resolve(import.meta.dirname, '..')
const SOURCE = path.join(ROOT, 'public/fonts/b.woff2')
const TARGET = path.join(ROOT, 'public/fonts/a.woff2')
const REMOTE_URLS = ['https://pl.mccsjs.cn', 'https://nuxt.mccsjs.cn']
const LOCAL_DIRS = ['content', 'app', 'shared', 'server', 'scripts']
const LOCAL_FILES = ['nuxt.config.ts', 'content.config.ts', 'edgeone.json', 'README.md', 'package.json', 'public/owo.json']
const TEXT_EXT = new Set(['.md', '.csv', '.vue', '.ts', '.mjs', '.js', '.json', '.css', '.html'])

const ranges = [
  [0x0020, 0x007e],
  [0x00a0, 0x00ff],
  [0x0100, 0x017f],
  [0x2000, 0x206f],
  [0x20a0, 0x20cf],
  [0x3000, 0x303f],
  [0x3040, 0x309f],
  [0x30a0, 0x30ff],
  [0x31f0, 0x31ff],
  [0x3300, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xf900, 0xfaff],
  [0xff00, 0xffef],
]

const allowed = cp => ranges.some(([a, b]) => cp >= a && cp <= b)

function collectLocal() {
  const texts = []
  const walk = dir => {
    if (!fs.existsSync(dir)) return
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (TEXT_EXT.has(path.extname(e.name))) texts.push(fs.readFileSync(p, 'utf8'))
    }
  }
  for (const d of LOCAL_DIRS) walk(path.join(ROOT, d))
  for (const f of LOCAL_FILES) {
    const p = path.join(ROOT, f)
    if (fs.existsSync(p)) texts.push(fs.readFileSync(p, 'utf8'))
  }
  return texts
}

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  let html = await res.text()
  html = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  return html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ')
}

async function fetchTwikooComments(url) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'GET_COMMENTS', url: 'https://nuxt.mccsjs.cn/' }),
    signal: AbortSignal.timeout(15000),
  })
  const json = await res.json()
  const out = []
  const walk = node => {
    if (!node || typeof node !== 'object') return
    if (typeof node.nick === 'string') out.push(node.nick)
    if (typeof node.content === 'string') out.push(node.content)
    if (Array.isArray(node.comments)) node.comments.forEach(walk)
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v)
  }
  walk(json.data || json)
  return out.join(' ')
}

function charsOf(texts) {
  const set = new Set()
  for (const t of texts) {
    for (const ch of t) {
      const cp = ch.codePointAt(0)
      if (allowed(cp)) set.add(ch)
    }
  }
  return [...set].sort()
}

const dryRun = process.argv.includes('--dry-run')
const outIdx = process.argv.indexOf('--out')
const output = outIdx !== -1 && process.argv[outIdx + 1]
  ? path.resolve(ROOT, process.argv[outIdx + 1])
  : TARGET
const urls = process.argv.filter(a => /^https?:\/\//.test(a))
const remoteList = urls.length ? urls : REMOTE_URLS

const texts = collectLocal()
console.log('local chars:', charsOf(texts).length)

for (const url of remoteList) {
  try {
    const part = await fetchText(url)
    texts.push(part)
    console.log('remote ok:', url, 'chars:', charsOf([part]).length)
  } catch (e) {
    console.log('remote skip:', url, e.message)
  }
}

for (const url of remoteList) {
  try {
    const part = await fetchTwikooComments(url)
    if (part) {
      texts.push(part)
      console.log('comments ok:', url, 'chars:', charsOf([part]).length)
    }
  } catch {}
}

const chars = charsOf(texts)
console.log('total unique chars:', chars.length)

const source = fs.readFileSync(SOURCE)
const subset = await subsetFont(source, chars.join(''), { targetFormat: 'woff2' })
console.log('font size:', source.length, '->', subset.length, `(${(100 - subset.length / source.length * 100).toFixed(1)}% smaller)`)

if (!dryRun) {
  if (fs.existsSync(output)) {
    const backup = path.join(os.tmpdir(), `a-font-${Date.now()}.woff2.bak`)
    fs.copyFileSync(output, backup)
    console.log('backup:', backup)
  }
  fs.writeFileSync(output, subset)
  console.log('written:', output)
}
