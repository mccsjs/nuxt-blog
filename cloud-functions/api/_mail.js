function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c])
}

export function mailCredentials(env) {
  const token = env.TWIKOO_SMTP_BRIDGE_TOKEN
  const user = env.FRIEND_APPLY_SMTP_USER || env.SMTP_USER || env.BLOGGER_EMAIL
  const pass = env.FRIEND_APPLY_SMTP_PASS || env.SMTP_PASS
  const missing = []
  if (!token) missing.push('TWIKOO_SMTP_BRIDGE_TOKEN')
  if (!user) missing.push('BLOGGER_EMAIL')
  if (!pass) missing.push('FRIEND_APPLY_SMTP_PASS')
  return { token, user, pass, missing }
}

export async function sendMail(env, to, subject, html) {
  const { token, user, pass, missing } = mailCredentials(env)
  if (missing.length) return { ok: false, message: `缺少环境变量：${missing.join('、')}` }

  const body = {
    action: 'send',
    host: env.FRIEND_APPLY_SMTP_HOST || env.SMTP_HOST || 'smtp.163.com',
    port: Number(env.FRIEND_APPLY_SMTP_PORT || env.SMTP_PORT || 465),
    secure: String(env.FRIEND_APPLY_SMTP_SECURE || env.SMTP_SECURE || 'true') !== 'false',
    user,
    pass,
    from: env.FRIEND_APPLY_SENDER_EMAIL || user,
    to,
    subject,
    html,
  }

  try {
    const res = await fetch(env.TWIKOO_SMTP_BRIDGE_URL || 'https://pl.mccsjs.cn/smtp', {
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

export function mailToOwner(env) {
  return env.FRIEND_APPLY_TO || env.BLOGGER_EMAIL || env.FRIEND_APPLY_SMTP_USER || env.SMTP_USER
}

export function applyNotifyHtml(env, record, ipHash) {
  return `<h3>新友链申请</h3>
<p>站名：${escapeHtml(record.name)}</p>
<p>网址：${escapeHtml(record.url)}</p>
<p>简介：${escapeHtml(record.description)}</p>
<p>头像：${escapeHtml(record.avatar || '无')}</p>
<p>截图：${escapeHtml(record.screenshot || '无')}</p>
<p>联系邮箱：${escapeHtml(record.email)}</p>
<p>时间：${escapeHtml(record.createdAt)}</p>
<p>IP 标记：${escapeHtml(ipHash)}</p>
<p><a href="${escapeHtml(env.FRIEND_APPLY_ADMIN_URL || 'https://nuxt.mccsjs.cn/admin')}">前往审核</a></p>`
}

export function approvedNotifyHtml(env, record) {
  return `<h3>友链申请已通过</h3>
<p>你好 ${escapeHtml(record.name)}，你的友链申请已通过并上线。</p>
<p>站名：${escapeHtml(record.name)}</p>
<p>网址：${escapeHtml(record.url)}</p>
<p><a href="${escapeHtml(env.SITE_URL || 'https://nuxt.mccsjs.cn/link')}">查看友链页</a></p>`
}
