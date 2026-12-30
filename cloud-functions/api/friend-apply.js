import { createHash, randomUUID } from 'node:crypto'
import { getStore } from '@edgeone/pages-blob'
import { applyNotifyHtml, mailToOwner, sendMail } from './_mail.js'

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
  const screenshot = String(data.screenshot || '').trim()
  const email = String(data.email || '').trim()

  if (!name || name.length > 40) return json({ ok: false, message: '站名长度需为 1-40 字' }, 400)
  if (!isHttpUrl(url) || url.length > 200) return json({ ok: false, message: '请填写有效的网址' }, 400)
  if (!description || description.length > 200) return json({ ok: false, message: '简介长度需为 1-200 字' }, 400)
  if (avatar && (!isHttpUrl(avatar) || avatar.length > 200)) return json({ ok: false, message: '头像链接无效' }, 400)
  if (screenshot && (!isHttpUrl(screenshot) || screenshot.length > 200)) return json({ ok: false, message: '截图链接无效' }, 400)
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

  const record = { name, url, description, avatar, screenshot, email, createdAt: new Date(now).toISOString(), ipHash, status: 'pending' }
  await store.setJSON(`applications/${new Date(now).toISOString().slice(0, 10)}/${randomUUID()}.json`, record)
  const mail = await sendMail(env, mailToOwner(env), `新友链申请：${name}`, applyNotifyHtml(env, record, ipHash))

  return json({ ok: true, message: '申请已提交', mailSent: mail.ok, mailError: mail.ok ? undefined : mail.message })
}

export function onRequestOptions() {
  return new Response(null, { status: 204 })
}
