import { createHash, randomUUID } from 'node:crypto'
import { getStore } from '@edgeone/pages-blob'

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
})

function envOf(context) {
  return { ...process.env, ...(context?.env || {}) }
}

function isHttpUrl(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c])
}

async function sendMail(env, data, ipHash) {
  const token = env.TWIKOO_SMTP_BRIDGE_TOKEN
  const host = env.FRIEND_APPLY_SMTP_HOST || env.SMTP_HOST || 'smtp.163.com'
  const user = env.FRIEND_APPLY_SMTP_USER || env.SMTP_USER || env.BLOGGER_EMAIL
  const pass = env.FRIEND_APPLY_SMTP_PASS || env.SMTP_PASS
  if (!token || !user || !pass) return { ok: false, message: '邮件环境变量未配置' }

  const bridge = env.TWIKOO_SMTP_BRIDGE_URL || 'https://pl.mccsjs.cn/smtp'
  const to = env.FRIEND_APPLY_TO || env.BLOGGER_EMAIL || user
  const body = {
    action: 'send',
    host,
    port: Number(env.FRIEND_APPLY_SMTP_PORT || env.SMTP_PORT || 465),
    secure: String(env.FRIEND_APPLY_SMTP_SECURE || env.SMTP_SECURE || 'true') !== 'false',
    user,
    pass,
    from: env.FRIEND_APPLY_SENDER_EMAIL || user,
    to,
    subject: `新友链申请：${data.name}`,
    html: `<h3>新友链申请</h3>
<p>站名：${escapeHtml(data.name)}</p>
<p>网址：${escapeHtml(data.url)}</p>
<p>简介：${escapeHtml(data.description)}</p>
<p>头像：${escapeHtml(data.avatar || '无')}</p>
<p>联系邮箱：${escapeHtml(data.email)}</p>
<p>时间：${escapeHtml(data.createdAt)}</p>
<p>IP 标记：${escapeHtml(ipHash)}</p>
<p><a href="${escapeHtml(env.FRIEND_APPLY_ADMIN_URL || 'https://nuxt.mccsjs.cn/admin')}">前往审核</a></p>`,
  }

  try {
    const res = await fetch(bridge, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    })
    const result = await res.json().catch(() => ({}))
    return res.ok && result.ok ? { ok: true } : { ok: false, message: result.message || '桥接返回失败' }
  } catch (e) {
    return { ok: false, message: e.message || '桥接请求失败' }
  }
}

export async function onRequestPost(context) {
  const env = envOf(context)
  let raw
  try {
    raw = await context.request.text()
  } catch {
    return json({ ok: false, message: '请求读取失败' }, 400)
  }
  if (raw.length > 8192) return json({ ok: false, message: '内容过长' }, 413)

  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return json({ ok: false, message: '请求格式错误' }, 400)
  }
  if (data.company || data.website) return json({ ok: true, message: '申请已提交' })

  const name = String(data.name || '').trim()
  const url = String(data.url || '').trim()
  const description = String(data.description || '').trim()
  const avatar = String(data.avatar || '').trim()
  const email = String(data.email || '').trim()

  if (!name || name.length > 40) return json({ ok: false, message: '站名长度需为 1-40 字' }, 400)
  if (!isHttpUrl(url) || url.length > 200) return json({ ok: false, message: '请填写有效的网址' }, 400)
  if (!description || description.length > 200) return json({ ok: false, message: '简介长度需为 1-200 字' }, 400)
  if (avatar && (!isHttpUrl(avatar) || avatar.length > 200)) return json({ ok: false, message: '头像链接无效' }, 400)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return json({ ok: false, message: '请填写有效的邮箱' }, 400)
  }

  const ip = context.clientIp || context.request.headers.get('x-forwarded-for') || 'unknown'
  const ipHash = createHash('sha256').update(ip + ':' + (env.TWIKOO_SMTP_BRIDGE_TOKEN || 'friend-apply')).digest('hex').slice(0, 16)
  const store = getStore('friend-applications')
  const now = Date.now()
  const rateKey = `rate/${ipHash}.json`
  const rate = await store.get(rateKey, { type: 'json', consistency: 'strong' }) || { start: now, count: 0 }
  if (now - rate.start > 300000) {
    rate.start = now
    rate.count = 0
  }
  if (rate.count >= 3) return json({ ok: false, message: '提交太频繁，请稍后再试' }, 429)
  rate.count++
  await store.setJSON(rateKey, rate)

  const record = { name, url, description, avatar, email, createdAt: new Date(now).toISOString(), ipHash, status: 'pending' }
  await store.setJSON(`applications/${new Date(now).toISOString().slice(0, 10)}/${randomUUID()}.json`, record)
  const mail = await sendMail(env, record, ipHash)

  return json({ ok: true, message: '申请已提交', mailSent: mail.ok, mailError: mail.ok ? undefined : mail.message })
}

export function onRequestOptions() {
  return new Response(null, { status: 204 })
}
