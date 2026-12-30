import { createHash } from 'node:crypto'

async function getSharp() {
  try {
    return (await import('sharp')).default
  } catch {
    return null
  }
}

export const urlHash = url => createHash('sha1').update(String(url || '').trim()).digest('hex').slice(0, 10)

async function githubPut(env, path, content, message) {
  const repo = env.GITHUB_REPO || 'mccsjs/nuxt-blog'
  const branch = env.GITHUB_BRANCH || 'main'
  const headers = {
    'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'friend-apply',
  }
  let sha
  try {
    const exist = await fetch(`https://api.github.com/repos/${repo}/contents/${path}?ref=${branch}`, {
      headers, signal: AbortSignal.timeout(10000),
    })
    if (exist.ok) sha = (await exist.json()).sha
  } catch {}
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ message, content, sha, branch }),
    signal: AbortSignal.timeout(15000),
  })
  return res.ok
}

async function download(url, timeout = 8000) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeout),
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', 'Accept': 'image/*,*/*;q=0.8' },
  })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return Buffer.from(await res.arrayBuffer())
}

export async function localizeAvatar(env, avatarUrl, hash) {
  if (!avatarUrl) return null
  try {
    const sharp = await getSharp()
    if (!sharp) return null
    const buf = await download(avatarUrl)
    const webp = await sharp(buf).resize(72, 72, { fit: 'cover' }).webp({ quality: 80 }).toBuffer()
    const ok = await githubPut(env, `public/friends/avatars/${hash}.webp`, webp.toString('base64'), `chore: 添加友链头像 ${hash}`)
    return ok ? `/friends/avatars/${hash}.webp` : null
  } catch {
    return null
  }
}

export async function localizeShot(env, siteUrl, hash) {
  try {
    const sharp = await getSharp()
    if (!sharp) return null
    const endpoint = `https://s0.wp.com/mshots/v1/${encodeURIComponent(siteUrl)}?w=400&h=300`
    const buf = await download(endpoint, 10000)
    if (buf.length <= 3000) return null
    const meta = await sharp(buf).metadata()
    if (!meta.width || meta.width < 300 || !meta.height || meta.height < 200) return null
    const webp = await sharp(buf).resize(360, 270, { fit: 'cover', position: 'top' }).webp({ quality: 78 }).toBuffer()
    const ok = await githubPut(env, `public/friends/shots/${hash}.webp`, webp.toString('base64'), `chore: 添加友链截图 ${hash}`)
    return ok ? `/friends/shots/${hash}.webp` : null
  } catch {
    return null
  }
}
