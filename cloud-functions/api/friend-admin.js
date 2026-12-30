import { getStore } from '@edgeone/pages-blob'
import { approvedNotifyHtml, mailCredentials, mailToOwner, sendMail } from './_mail.js'
import { getSharp, localizeAvatar, localizeShot, localizeShotFromUrl, urlHash } from './_assets.js'

const HEADER = 'name,url,description,avatar,type,screenshot,recommended,sort,speedtest'

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
})

function envOf(context) {
  return { ...process.env, ...(context?.env || {}) }
}

function checkAuth(context, env) {
  const expected = env.FRIEND_APPLY_ADMIN_TOKEN
  if (!expected) return false
  const auth = context.request.headers.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (context.request.headers.get('x-admin-token') || '').trim()
  return token === expected
}

function parseCsv(text) {
  const rows = []
  let row = ['']
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { row[row.length - 1] += '"'; i++ }
      else quoted = !quoted
    } else if (c === ',' && !quoted) row.push('')
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++
      if (row.length > 1 || row[0].trim()) rows.push(row)
      row = ['']
    } else row[row.length - 1] += c
  }
  if (row.length > 1 || row[0].trim()) rows.push(row)
  return rows
}

function esc(value) {
  const s = String(value ?? '')
  return /[",\n\r]/.test(s) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s
}

function normUrl(url) {
  return String(url || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
}

function isHttpUrl(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

async function githubGet(env, path) {
  const repo = env.GITHUB_REPO || 'mccsjs/nuxt-blog'
  const branch = env.GITHUB_BRANCH || 'main'
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}?ref=${branch}`, {
    headers: { 'Authorization': `Bearer ${env.GITHUB_TOKEN}`, 'Accept': 'application/vnd.github+json', 'User-Agent': 'friend-apply' },
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`GitHub 读取失败：${res.status}`)
  return res.json()
}

async function githubPut(env, path, content, message, sha) {
  const repo = env.GITHUB_REPO || 'mccsjs/nuxt-blog'
  const branch = env.GITHUB_BRANCH || 'main'
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'friend-apply',
    },
    body: JSON.stringify({ message, content, sha, branch }),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || `GitHub 提交失败：${res.status}`)
  }
  return res.json()
}

export async function onRequestGet(context) {
  const env = envOf(context)
  if (!checkAuth(context, env)) return json({ ok: false, message: '未授权' }, 401)
  try {
    const store = getStore('friend-applications')
    const { blobs } = await store.list({ prefix: 'applications/', consistency: 'strong' })
    const items = await Promise.all(blobs.map(async (b) => {
      const data = await store.get(b.key, { type: 'json', consistency: 'strong' })
      return data ? { key: b.key, ...data } : null
    }))
    const list = items.filter(Boolean).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return json({ ok: true, items: list, mailTo: mailToOwner(env), mailMissing: mailCredentials(env).missing })
  } catch (e) {
    return json({ ok: false, message: e.message || '读取失败' }, 500)
  }
}

export async function onRequestPost(context) {
  const env = envOf(context)
  if (!checkAuth(context, env)) return json({ ok: false, message: '未授权' }, 401)

  let body
  try {
    body = await context.request.json()
  } catch {
    return json({ ok: false, message: '请求格式错误' }, 400)
  }
  const { action, key } = body || {}

  if (action === 'diagnose') {
    const sharp = await getSharp()
    let mshots = ''
    try {
      const r = await fetch(`https://s0.wp.com/mshots/v1/${encodeURIComponent('https://example.com')}?w=400&h=300`, { signal: AbortSignal.timeout(10000) })
      mshots = 'HTTP ' + r.status
    } catch (e) {
      mshots = 'ERR ' + (e.message || '')
    }
    return json({ ok: true, sharpOk: !!sharp, mshots, github: !!env.GITHUB_TOKEN })
  }

  if (action === 'add') {
    if (!env.GITHUB_TOKEN) return json({ ok: false, message: 'GITHUB_TOKEN 未配置' }, 500)
    const name = String(body.name || '').trim()
    const url = String(body.url || '').trim()
    const description = String(body.description || '').trim()
    const avatar = String(body.avatar || '').trim()
    const screenshot = String(body.screenshot || '').trim()
    if (!name || name.length > 40) return json({ ok: false, message: '站名长度需为 1-40 字' }, 400)
    if (!isHttpUrl(url) || url.length > 200) return json({ ok: false, message: '请填写有效的网址' }, 400)
    if (!description || description.length > 200) return json({ ok: false, message: '简介长度需为 1-200 字' }, 400)
    if (avatar && (!isHttpUrl(avatar) || avatar.length > 200)) return json({ ok: false, message: '头像链接无效' }, 400)
    if (screenshot && (!isHttpUrl(screenshot) || screenshot.length > 200)) return json({ ok: false, message: '截图链接无效' }, 400)
    try {
      const file = await githubGet(env, 'content/links.csv')
      const csv = Buffer.from(String(file.content).replace(/\n/g, ''), 'base64').toString('utf8')
      const rows = parseCsv(csv)
      if (rows[0].join(',') !== HEADER) throw new Error('CSV 表头不匹配')
      const dataRows = rows.slice(1)
      if (dataRows.some(r => normUrl(r[1]) === normUrl(url))) {
        return json({ ok: false, message: '该网址已在友链列表中' }, 409)
      }
      const maxSort = dataRows.reduce((m, r) => Math.max(m, Number(r[7]) || 0), 0)
      const hash = urlHash(url)
      const [avatarRes, shotRes] = await Promise.all([
        localizeAvatar(env, avatar, hash),
        screenshot ? localizeShotFromUrl(env, screenshot, hash) : localizeShot(env, url, hash),
      ])
      const line = [name, url, description, avatarRes.path || '', '一些好朋友~', shotRes.path || '', 'false', String(maxSort + 1), ''].map(esc).join(',')
      const nextCsv = csv.replace(/\r?\n?$/, '') + '\n' + line + '\n'
      await githubPut(env, 'content/links.csv', Buffer.from(nextCsv, 'utf8').toString('base64'), `chore: 添加友链 ${name}`, file.sha)
      return json({
        ok: true,
        message: '已添加并触发重新部署',
        avatar: avatarRes.path,
        shot: shotRes.path,
        avatarError: avatarRes.error,
        shotError: shotRes.error,
      })
    } catch (e) {
      return json({ ok: false, message: e.message || '添加失败' }, 500)
    }
  }

  if (!key || !String(key).startsWith('applications/')) return json({ ok: false, message: '无效的申请' }, 400)

  const store = getStore('friend-applications')
  const record = await store.get(key, { type: 'json', consistency: 'strong' })
  if (!record) return json({ ok: false, message: '申请不存在' }, 404)

  if (action === 'delete') {
    await store.delete(key)
    return json({ ok: true, message: '已删除' })
  }

  if (action === 'reject') {
    record.status = 'rejected'
    record.reviewedAt = new Date().toISOString()
    await store.setJSON(key, record)
    return json({ ok: true, message: '已拒绝' })
  }

  if (action !== 'approve') return json({ ok: false, message: '未知操作' }, 400)
  if (!env.GITHUB_TOKEN) return json({ ok: false, message: 'GITHUB_TOKEN 未配置' }, 500)
  if (record.status === 'approved') return json({ ok: true, message: '已通过，无需重复操作' })

  try {
    const file = await githubGet(env, 'content/links.csv')
    const csv = Buffer.from(String(file.content).replace(/\n/g, ''), 'base64').toString('utf8')
    const rows = parseCsv(csv)
    if (rows[0].join(',') !== HEADER) throw new Error('CSV 表头不匹配')
    const dataRows = rows.slice(1)
    if (dataRows.some(r => normUrl(r[1]) === normUrl(record.url))) {
      return json({ ok: false, message: '该网址已在友链列表中' }, 409)
    }
    const maxSort = dataRows.reduce((m, r) => Math.max(m, Number(r[7]) || 0), 0)
    const hash = urlHash(record.url)
    const [avatarRes, shotRes] = await Promise.all([
      localizeAvatar(env, record.avatar, hash),
      localizeShot(env, record.url, hash),
    ])
    const line = [record.name, record.url, record.description, avatarRes.path || '', '一些好朋友~', shotRes.path || '', 'false', String(maxSort + 1), ''].map(esc).join(',')
    const nextCsv = csv.replace(/\r?\n?$/, '') + '\n' + line + '\n'
    await githubPut(env, 'content/links.csv', Buffer.from(nextCsv, 'utf8').toString('base64'), `chore: 添加友链 ${record.name}`, file.sha)
    record.status = 'approved'
    record.reviewedAt = new Date().toISOString()
    await store.setJSON(key, record)
    const mail = await sendMail(env, record.email, `友链申请已通过：${record.name}`, approvedNotifyHtml(env, record))
    return json({
      ok: true,
      message: '已通过并触发重新部署',
      avatar: avatarRes.path,
      shot: shotRes.path,
      avatarError: avatarRes.error,
      shotError: shotRes.error,
      mailSent: mail.ok,
      mailError: mail.ok ? undefined : mail.message,
    })
  } catch (e) {
    return json({ ok: false, message: e.message || '通过失败' }, 500)
  }
}

export function onRequestOptions() {
  return new Response(null, { status: 204 })
}
