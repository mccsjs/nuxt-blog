import { queryCollection } from '@nuxt/content/nitro'
import { defineEventHandler, setHeader } from 'h3'

export default defineEventHandler(async (event) => {
  const posts = await queryCollection(event, 'posts')
    .where('draft', '=', false)
    .select('path', 'title', 'description', 'category', 'tags', 'date')
    .order('date', 'DESC')
    .all()

  const index = (posts || []).map(post => ({
    path: post.path,
    title: post.title,
    description: post.description || '',
    category: post.category || '',
    tags: post.tags || [],
    date: post.date || '',
  }))

  setHeader(event, 'Content-Type', 'application/json; charset=utf-8')
  return JSON.stringify(index)
})
