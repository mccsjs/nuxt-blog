import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'

const ROOT = process.cwd()
const CSV_PATH = path.join(ROOT, 'content', 'links.csv')
const AV_DIR = path.join(ROOT, 'public', 'friends', 'avatars')
const SH_DIR = path.join(ROOT, 'public', 'friends', 'shots')
const EDGE_EXE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

function parseCsv(text) {
  const rows = []
  let row = ['']
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        row[row.length - 1] += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      row.push('')
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++
      if (row.length > 1 || row[0].trim()) rows.push(row)
      row = ['']
    } else {
      row[row.length - 1] += ch
    }
  }
  if (row.length > 1 || row[0].trim()) rows.push(row)
  return rows
}

function serializeCsv(rows) {
  return rows.map(row => row.map((field) => {
    const s = field ?? ''
    return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s
  }).join(',')).join('\n') + '\n'
}

function shortHash(input) {
  return createHash('sha1').update(input).digest('hex').slice(0, 10)
}

async function mapPool(items, limit, fn) {
  let index = 0
  const workers = Array.from({ length: limit }, async () => {
    while (index < items.length) {
      const current = index++
      await fn(items[current], current)
    }
  })
  await Promise.all(workers)
}

function unwrapIco(buf) {
  if (buf.length > 8 && buf[0] === 0 && buf[1] === 0 && buf[2] === 1) {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const idx = buf.indexOf(pngSig)
    if (idx !== -1) {
      return buf.subarray(idx)
    }
  }
  return buf
}

async function fetchBuffer(url, timeoutMs = 12000) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'user-agent': UA, accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

async function downloadAvatar(url, dest) {
  const buf = unwrapIco(await fetchBuffer(url))
  await sharp(buf).resize(80, 80, { fit: 'cover' }).webp({ quality: 80 }).toFile(dest)
}

async function downloadShot(url, dest) {
  const buf = await fetchBuffer(url, 15000)
  const img = sharp(buf)
  const meta = await img.metadata()
  if ((meta.width || 0) < 300 || (meta.height || 0) < 150) throw new Error('image too small')
  await img.resize(400, 300, { fit: 'cover', position: 'top' }).webp({ quality: 80 }).toFile(dest)
}

class EdgeBrowser {
  constructor() {
    this.wsUrl = null
    this.proc = null
  }

  async start() {
    const port = 9345 + Math.floor(Math.random() * 200)
    this.port = port
    this.userData = path.join(os.tmpdir(), `edge-friends-${Date.now()}`)
    this.proc = spawn(EDGE_EXE, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--ignore-certificate-errors', '--mute-audio', '--hide-scrollbars',
      `--remote-debugging-port=${port}`, `--user-data-dir=${this.userData}`, 'about:blank',
    ], { stdio: 'ignore' })
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/version`)
        const j = await r.json()
        this.wsUrl = j.webSocketDebuggerUrl
        return
      } catch {}
      await new Promise(r => setTimeout(r, 300))
    }
    throw new Error('Edge CDP not ready')
  }

  async captureShot(url) {
    const created = await (await fetch(`http://127.0.0.1:${this.port}/json/new?about:blank`, { method: 'PUT' })).json()
    const targetId = created.id
    const ws = new WebSocket(created.webSocketDebuggerUrl)
    try {
      await new Promise((resolve, reject) => {
        ws.onopen = resolve
        ws.onerror = reject
      })
      let nextId = 1
      const pending = new Map()
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data)
        if (msg.id && pending.has(msg.id)) {
          pending.get(msg.id)(msg)
          pending.delete(msg.id)
        }
      }
      const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = nextId++
        pending.set(id, (m) => m.error ? reject(new Error(m.error.message)) : resolve(m))
        ws.send(JSON.stringify({ id, method, params }))
      })
      await send('Page.enable')
      await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false })
      await Promise.race([
        send('Page.navigate', { url }),
        new Promise(r => setTimeout(r, 8000)),
      ])
      await new Promise(r => setTimeout(r, 3500))
      const loc = await send('Runtime.evaluate', { expression: 'location.href', returnByValue: true })
      const finalUrl = loc.result?.result?.value || ''
      if (!finalUrl.startsWith('http')) throw new Error('navigation failed: ' + finalUrl)
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })
      return Buffer.from(shot.result.data, 'base64')
    } finally {
      try { ws.close() } catch {}
      await fetch(`http://127.0.0.1:${this.port}/json/close/${targetId}`).catch(() => {})
    }
  }

  async close() {
    if (this.proc) this.proc.kill('SIGKILL')
    try { await fs.rm(this.userData, { recursive: true, force: true }) } catch {}
  }
}

async function main() {
  await fs.mkdir(AV_DIR, { recursive: true })
  await fs.mkdir(SH_DIR, { recursive: true })
  const raw = await fs.readFile(CSV_PATH, 'utf8')
  await fs.copyFile(CSV_PATH, path.join(os.tmpdir(), `links.csv.bak-${Date.now()}`))
  const parsed = parseCsv(raw)
  const header = parsed[0]
  const rows = parsed.slice(1).map(cols => Object.fromEntries(header.map((k, i) => [k, cols[i] ?? ''])))
  const active = rows.filter(r => !/失联/.test(r.type || ''))
  console.log(`活跃友链: ${active.length}`)

  const avStats = { ok: 0, local: 0, failed: 0 }
  await mapPool(active, 10, async (link) => {
    if (link.avatar.startsWith('/')) {
      if (existsSync(path.join(ROOT, 'public', link.avatar))) avStats.local++
      return
    }
    if (!link.avatar) {
      avStats.failed++
      return
    }
    const fileName = `${shortHash(link.url)}.webp`
    const dest = path.join(AV_DIR, fileName)
    try {
      await downloadAvatar(link.avatar, dest)
      link.avatar = `/friends/avatars/${fileName}`
      avStats.ok++
    } catch (e) {
      link.avatar = ''
      avStats.failed++
      console.log(`[头像失败] ${link.name}: ${e.message}`)
    }
  })
  console.log('头像结果:', avStats)

  const browser = new EdgeBrowser()
  await browser.start()
  const shotStats = { downloaded: 0, localKeep: 0, captured: 0, fallback: 0 }
  try {
    await mapPool(active, 4, async (link) => {
      const fileName = `${shortHash(link.url)}.webp`
      const dest = path.join(SH_DIR, fileName)
      if (link.screenshot.startsWith('/')) {
        shotStats.localKeep++
        return
      }
      const remote = link.screenshot
      const skipDirect = /thum\.io|mshots/.test(remote)
      if (remote && !skipDirect) {
        try {
          await downloadShot(remote, dest)
          link.screenshot = `/friends/shots/${fileName}`
          shotStats.downloaded++
          return
        } catch (e) {
          console.log(`[截图下载失败转实截] ${link.name}: ${e.message}`)
        }
      }
      try {
        const jpeg = await Promise.race([
          browser.captureShot(link.url),
          new Promise((_, reject) => setTimeout(() => reject(new Error('capture timeout')), 20000)),
        ])
        await sharp(jpeg).resize(400, 300, { fit: 'cover', position: 'top' }).webp({ quality: 80 }).toFile(dest)
        link.screenshot = `/friends/shots/${fileName}`
        shotStats.captured++
      } catch (e) {
        link.screenshot = ''
        shotStats.fallback++
        console.log(`[实截失败走头像兜底] ${link.name}: ${e.message}`)
      }
    })
  } finally {
    await browser.close()
  }
  console.log('截图结果:', shotStats)

  const outRows = [header, ...rows.map(r => header.map(k => r[k]))]
  await fs.writeFile(CSV_PATH, serializeCsv(outRows), 'utf8')
  console.log('links.csv 已更新')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
