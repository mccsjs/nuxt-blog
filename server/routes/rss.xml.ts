import { queryCollection } from '@nuxt/content/nitro'
import { defineEventHandler, setHeader } from 'h3'
import { siteConfig } from '#shared/site'

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function cdata(text: string): string {
  return `<![CDATA[${text.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`
}

const SAFE_ATTRS = new Set(['href', 'src', 'alt', 'title', 'id', 'class'])
const VOID_TAGS = new Set(['img', 'br', 'hr', 'input', 'source'])

function renderNode(node: unknown, siteUrl: string): string {
  if (typeof node === 'string') return escapeXml(node)
  if (!Array.isArray(node) || node.length < 2) return ''

  const [tag, props, ...children] = node as [string, Record<string, unknown>, ...unknown[]]
  const attrs = props && typeof props === 'object' ? props : {}

  if (tag === 'pre' && typeof attrs.code === 'string') {
    const lang = typeof attrs.language === 'string' ? attrs.language : ''
    return `<pre><code${lang ? ` class="language-${escapeXml(lang)}"` : ''}>${escapeXml(attrs.code)}</code></pre>`
  }
  if (!/^[a-z][a-z0-9-]*$/.test(tag)) return children.map(c => renderNode(c, siteUrl)).join('')

  const attrStr = Object.entries(attrs)
    .filter(([key, val]) => SAFE_ATTRS.has(key) && typeof val === 'string')
    .map(([key, val]) => {
      let v = val as string
      if (key === 'src' && v.startsWith('/')) v = `${siteUrl}${v}`
      if (key === 'href' && v.startsWith('/')) v = `${siteUrl}${v}`
      return ` ${key}="${escapeXml(v)}"`
    })
    .join('')

  if (VOID_TAGS.has(tag)) return `<${tag}${attrStr}>`
  return `<${tag}${attrStr}>${children.map(c => renderNode(c, siteUrl)).join('')}</${tag}>`
}

function renderContent(body: unknown, siteUrl: string): string {
  const root = body as { value?: unknown[] } | null
  if (!root || !Array.isArray(root.value)) return ''
  return root.value.map(node => renderNode(node, siteUrl)).join('')
}

export default defineEventHandler(async (event) => {
  const siteUrl = useRuntimeConfig(event).public.siteUrl
  const posts = await queryCollection(event, 'posts')
    .where('draft', '=', false)
    .order('date', 'DESC')
    .all()

  const lastBuild = posts?.[0]?.date ? new Date(posts[0].date).toUTCString() : new Date().toUTCString()

  const items = (posts || [])
    .map((post) => {
      const link = `${siteUrl}${post.path}`
      const categories = [post.category, ...(post.tags || [])]
        .filter(Boolean)
        .map(c => `      <category>${escapeXml(String(c))}</category>`)
        .join('\n')
      const content = renderContent(post.body, siteUrl)
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <description>${escapeXml(post.description || '')}</description>${categories ? `\n${categories}` : ''}
      <pubDate>${new Date(post.date).toUTCString()}</pubDate>
      <content:encoded>${cdata(content)}</content:encoded>
    </item>`
    })
    .join('\n')

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${escapeXml(siteConfig.name)}</title>
    <link>${siteUrl}</link>
    <description>${escapeXml(siteConfig.description)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <atom:link href="${siteUrl}/rss.xml" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>`

  setHeader(event, 'Content-Type', 'application/rss+xml; charset=utf-8')
  return rss
})
