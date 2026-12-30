export type SocialIcon = 'github' | 'email' | 'bilibili' | 'qq' | 'x' | 'rss' | 'wechat' | 'zhihu'

export interface SocialLink {
  name: string
  url: string
  icon: SocialIcon
}

export const siteConfig = {
  name: 'mccsjs',
  author: 'mccsjs',
  siteStartDate: '2023-01-22',
  avatar: '/avatar.webp',
  slogan: '记录生活',
  description: '记录前端技术、阅读笔记与生活片段，愿文字如清风拂面。',
  friendCircleApi: 'https://fc.mccsjs.cn/',
  announcementLinks: [
    { label: '主域名', url: 'https://mccsjs.cn' },
    { label: '博客1.0', url: 'https://sych.eu.org' },
    { label: '博客2.0', url: 'https://hexo.seln.cn' },
  ],
  friendLink: {
    name: 'mccsjs',
    url: 'https://mccsjs.cn/',
    description: '点一盏灯，等待一个迷路的夜🍁',
    avatar: 'https://mccsjs.cn/img/ico.jpg',
    screenshot: 'https://mccsjs.cn/img/a.jpg',
    rss: 'https://mccsjs.cn/rss.xml',
  },
  email: '3505591664@qq.com',
  footerNote: ' Powered by Nuxt · 手植于 2026',
  interests: ['前端开发', '阅读', '徒步', '摄影', '咖啡'],
  socials: [
    { name: 'GitHub', url: 'https://github.com/mccsjs', icon: 'github' },
    { name: 'QQ', url: 'https://qm.qq.com/q/OgwOvLXbSc', icon: 'qq' },
    { name: 'Bilibili', url: 'https://space.bilibili.com/209190096', icon: 'bilibili' },
    { name: 'Email', url: 'mailto:3505591664@qq.com', icon: 'email' },
  ] as SocialLink[],
}

export type SiteConfig = typeof siteConfig
