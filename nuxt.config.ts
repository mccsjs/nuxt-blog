import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { siteConfig } from './shared/site'

function findPkgRoot(entry: string): string {
  let dir = dirname(entry)
  while (dir !== dirname(dir)) {
    if (existsSync(join(dir, 'package.json'))) return dir
    dir = dirname(dir)
  }
  throw new Error(`Package root not found for ${entry}`)
}

export default defineNuxtConfig({
  compatibilityDate: '2026-11-15',
  modules: [
    '@nuxt/content',
    '@nuxt/image',
    '@nuxtjs/robots',
    '@nuxtjs/sitemap',
    'nuxt-schema-org',
  ],

  site: {
    url: 'https://mccsjs.cn',
    name: siteConfig.name,
    description: siteConfig.description,
    defaultLocale: 'zh-CN',
  },

  schemaOrg: {
    // 开启响应式
    reactive: true,
  },

  sitemap: {
    xsl: false,
  },
  features: {
    inlineStyles: true,
  },
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  devtools: { enabled: false },

  features: {
    inlineStyles: true,
  },

  runtimeConfig: {
    public: {
      siteUrl: 'https://mccsjs.cn',
      twikooEnvId: 'https://pl.mccsjs.cn',
      buildTime: new Date().toISOString(),
    },
  },

  experimental: {
    defaults: {
      nuxtLink: {
        prefetchOn: { visibility: false, interaction: true },
      },
    },
  },

  routeRules: {
    '/_nuxt/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/fonts/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    '/covers/**': { headers: { 'cache-control': 'public, max-age=604800' } },
    '/friends/**': { headers: { 'cache-control': 'public, max-age=604800' } },
    '/img/**': { headers: { 'cache-control': 'public, max-age=604800' } },
    '/badges/**': { headers: { 'cache-control': 'public, max-age=604800' } },
  },

  prerender: {
    crawlLinks: true,
    routes: ['/rss.xml', '/sitemap.xml', '/robots.txt', '/search-index.json', '/friend.json'],
  },

  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      title: siteConfig.name,
      htmlAttrs: { lang: 'zh-CN' },
      meta: [
        { name: 'description', content: '一个清新风格的个人博客，记录技术与生活。' },
      ],
      link: [
        { rel: 'icon', type: 'image/webp', href: '/favicon.webp' },
        { rel: 'alternate', type: 'application/rss+xml', title: siteConfig.name, href: '/rss.xml' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/a.woff2?v=2', crossorigin: 'anonymous' },
      ],
      script: [
        {
          // 暗色模式无闪烁初始化
          innerHTML: `(function(){try{var t=localStorage.getItem('theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})()`,
          tagPosition: 'head',
        },
      ],
    },
  },

  hooks: {
    'vite:configResolved': (config) => {
      // 映射配置兼容
      const cssOpts = config.css as Record<string, unknown> | undefined
      if (cssOpts && cssOpts.devSourcemap !== undefined) {
        const devSourcemap = Boolean(cssOpts.devSourcemap)
        delete cssOpts.devSourcemap
        const viteCfg = config as typeof config & { dev?: { sourcemap?: boolean | { css?: boolean } } }
        viteCfg.dev ||= {}
        if (typeof viteCfg.dev.sourcemap === 'object') {
          viteCfg.dev.sourcemap.css ??= devSourcemap
        } else {
          viteCfg.dev.sourcemap = { css: devSourcemap }
        }
      }

      // 预构建兼容
      const include = config.optimizeDeps?.include
      if (include?.length) {
        const nested = include.filter(id => id.split(' > ').length > 2)
        if (nested.length) {
          const req = createRequire(import.meta.url)
          const contentRoot = findPkgRoot(req.resolve('@nuxt/content'))
          const mdcRequire = createRequire(join(contentRoot, '../../__resolve__.js'))
          for (const id of nested) {
            const pkg = id.slice(id.lastIndexOf('>') + 1).trim()
            try {
              include[include.indexOf(id)] = mdcRequire.resolve(pkg).replace(/\\/g, '/')
            } catch {
              // 保留原值
            }
          }
        }
      }
    },
    'content:file:afterParse': (ctx) => {
      const content = ctx.content as Record<string, unknown>
      const path = content.path as string | undefined
      if (path?.startsWith('/posts/')) {
        const slug = (content.slug as string | undefined) || path.split('/').filter(Boolean).pop()
        content.path = `/posts/${slug}`
        if (!content.image && slug) {
          const cover = resolve(process.cwd(), 'public', 'covers', `${slug}.webp`)
          if (existsSync(cover)) content.image = `/covers/${slug}.webp`
        }
      }
    },
  },

  content: {
    build: {
      markdown: {
        highlight: {
          theme: { light: 'github-light', dark: 'github-dark' },
          langs: [
            'ts', 'js', 'mjs', 'vue', 'css', 'scss', 'html', 'bash', 'shell',
            'json', 'yaml', 'md', 'python', 'sql', 'diff', 'go', 'rust', 'java',
          ],
        },
      },
    },
  },
})
