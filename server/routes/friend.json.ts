import { queryCollection } from '@nuxt/content/nitro'
import { defineEventHandler, setHeader } from 'h3'

export default defineEventHandler(async (event) => {
  const siteUrl = (useRuntimeConfig(event).public.siteUrl as string) || ''
  const links = await queryCollection(event, 'links').all()

  const friends = (links || [])
    .filter(link => link.name && link.url && !/失联/.test(link.type || ''))
    .sort((a, b) => (Number(a.sort) || 999) - (Number(b.sort) || 999))
    .map((link) => {
      const avatar = link.avatar || ''
      return [
        link.name,
        link.url,
        avatar.startsWith('/') ? `${siteUrl}${avatar}` : avatar,
      ]
    })

  setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  return JSON.stringify({ friends }, null, 2)
})
