<script setup lang="ts">
import { IconCheck, IconCopy } from '@tabler/icons-vue'

const siteConfig = useBlogConfig()

const { data: links } = await useAsyncData('links', () =>
  queryCollection('links').all(),
)

type LinkItem = NonNullable<typeof links.value>[number]

const groups = computed(() => {
  const map = new Map<string, NonNullable<typeof links.value>>()
  for (const link of links.value || []) {
    if (!link.name) continue
    const key = link.type || '其他'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(link)
  }
  return [...map.entries()].map(([name, items]) => ({
    name,
    items: [...items].sort((a, b) => (Number(a.sort) || 999) - (Number(b.sort) || 999)),
  }))
})

const isLostGroup = (name: string) => /失联/.test(name)
const activeCount = computed(() =>
  (links.value || []).filter(link => link.name && !isLostGroup(link.type || '')).length,
)

const coverStage = ref<Record<string, number>>({})
const failedAvatars = ref(new Set<string>())

function safeUrl(url: string | null | undefined) {
  return (url || '').replace(/^http:\/\//, 'https://')
}

function coverFor(link: LinkItem) {
  return safeUrl(link.screenshot) || safeUrl(link.avatar) || ''
}

function stage(id: string) {
  return coverStage.value[id] || 0
}

function nextCover(id: string) {
  coverStage.value = { ...coverStage.value, [id]: stage(id) + 1 }
}

function onAvatarError(id: string) {
  failedAvatars.value = new Set([...failedAvatars.value, id])
}

function firstChar(name: string) {
  return Array.from(name || '')[0] || ''
}

interface SpeedItem {
  reachable: boolean
  latency: number | null
}

const SPEED_TTL = 5 * 60 * 1000
const speedMap = ref<Record<string, SpeedItem>>({})

function normLinkUrl(url: string) {
  return String(url || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
}

async function loadSpeed() {
  const cacheKey = 'friend-speed-v1'
  let data: { link_data?: (SpeedItem & { name?: string, link?: string })[] } | null = null
  try {
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      const parsed = JSON.parse(cached) as { t: number, d: typeof data }
      if (Date.now() - parsed.t < SPEED_TTL) data = parsed.d
    }
  } catch {}
  if (!data) {
    try {
      const res = await fetch(`${siteConfig.friendCircleApi}link.json`, { credentials: 'omit' })
      if (!res.ok) return
      data = await res.json()
      sessionStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), d: data }))
    } catch {
      return
    }
  }
  const map: Record<string, SpeedItem> = {}
  for (const item of data?.link_data || []) {
    const value = { reachable: !!item.reachable, latency: item.latency ?? null }
    if (item.name) map[item.name] = value
    if (item.link) map[`u:${normLinkUrl(item.link)}`] = value
  }
  speedMap.value = map
}

onMounted(loadSpeed)

function pillInfo(link: LinkItem) {
  const raw = link.speedtest as string | boolean | null | undefined
  if (raw === false || String(raw) === 'false') return { text: '在线', cls: 'bg-green-500/90 text-white' }
  if (raw != null && raw !== '') {
    const num = Number(raw)
    if (Number.isFinite(num) && num > 0) {
      return { text: `${num.toFixed(2)}s`, cls: num < 3 ? 'bg-green-500/90 text-white' : 'bg-yellow-400/90 text-yellow-900' }
    }
  }
  const item = speedMap.value[link.name] || speedMap.value[`u:${normLinkUrl(link.url)}`]
  if (!item) return null
  if (!item.reachable) return { text: '！', cls: 'bg-red-500/90 text-white' }
  const lat = item.latency && item.latency > 0 ? item.latency : 0
  return {
    text: lat > 0 ? `${lat.toFixed(2)}s` : '可达',
    cls: lat < 3 ? 'bg-green-500/90 text-white' : 'bg-yellow-400/90 text-yellow-900',
  }
}

const friendFields = computed(() => {
  const f = siteConfig.friendLink
  return [
    { key: 'name', label: '站名', value: f.name },
    { key: 'url', label: '网址', value: f.url },
    { key: 'description', label: '简介', value: f.description },
    { key: 'avatar', label: '头像', value: f.avatar },
    { key: 'screenshot', label: '截图', value: f.screenshot },
    { key: 'rss', label: 'RSS', value: f.rss },
  ]
})
const friendConfigText = computed(() => friendFields.value.map(f => `${f.key}: ${f.value}`).join('\n'))
const copiedKey = ref('')
let copyTimer: ReturnType<typeof setTimeout> | null = null

async function copyFriend(value: string, key: string) {
  let ok = false
  try {
    if (navigator.clipboard?.writeText) {
      await Promise.race([
        navigator.clipboard.writeText(value),
        new Promise((_, reject) => setTimeout(reject, 600)),
      ])
      ok = true
    }
  } catch {}
  if (!ok) {
    try {
      const ta = document.createElement('textarea')
      ta.value = value
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      ok = document.execCommand('copy')
      document.body.removeChild(ta)
    } catch {}
  }
  if (!ok) return
  copiedKey.value = key
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => { copiedKey.value = '' }, 2000)
}

const applyForm = reactive({ name: '', url: '', description: '', avatar: '', email: '', company: '' })
const applyState = ref<'idle' | 'sending' | 'success' | 'warn' | 'error'>('idle')
const applyMessage = ref('')

async function submitApply() {
  if (applyState.value === 'sending') return
  applyState.value = 'sending'
  applyMessage.value = ''
  try {
    const res = await fetch('/api/friend-apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(applyForm),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.message || '提交失败，请稍后重试')
    applyState.value = data.mailSent === false ? 'warn' : 'success'
    applyMessage.value = data.mailSent === false
      ? `申请已提交，但通知邮件未送达（${data.mailError || '配置未完成'}）`
      : '申请已提交，我会尽快处理～'
    Object.assign(applyForm, { name: '', url: '', description: '', avatar: '', email: '', company: '' })
  } catch (e) {
    applyState.value = 'error'
    applyMessage.value = import.meta.dev ? '本地开发不支持提交，请部署后使用' : (e.message || '提交失败，请稍后重试')
  }
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})

usePageSeo({ title: `友链 - ${siteConfig.name}`, description: `与 ${siteConfig.name} 交换链接的朋友们` })
</script>

<template>
  <div class="mx-auto w-full">
    <section class="fade-up mb-10 text-center">
      <h1 class="text-3xl font-extrabold text-slate-800 dark:text-slate-100">友情链接</h1>
      <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">
        共 {{ activeCount }} 位朋友
      </p>
    </section>

    <section v-for="group in groups" :key="group.name" class="mb-12">
      <div class="mb-5 flex items-center gap-3">
        <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">{{ group.name }}</h2>
        <span class="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-600 dark:bg-teal-900/40 dark:text-teal-300">{{ group.items.length }}</span>
        <span class="h-px flex-1 bg-slate-200 dark:bg-slate-700"></span>
      </div>

      <div v-if="isLostGroup(group.name)" class="flex flex-wrap items-center gap-x-6 gap-y-2 opacity-70">
        <span v-for="link in group.items" :key="link.id" class="text-sm text-slate-500 dark:text-slate-400">{{ link.name }}</span>
      </div>

      <div v-else class="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <a
          v-for="link in group.items"
          :key="link.id"
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          class="group block w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-soft transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-soft-lg [contain-intrinsic-size:auto_184px] [content-visibility:auto] dark:border-slate-700/70 dark:bg-slate-800/80"
        >
          <div class="relative h-32 w-full shrink-0 overflow-hidden bg-slate-100 dark:bg-slate-800">
            <img
              v-if="stage(link.id) === 0 && coverFor(link)"
              :src="coverFor(link)"
              :alt="link.name"
              width="400"
              height="300"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
              referrerpolicy="no-referrer"
              class="relative h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              @error="nextCover(link.id)"
            />
            <img
              v-else-if="stage(link.id) === 1 && link.avatar"
              :src="safeUrl(link.avatar)"
              :alt="link.name"
              width="400"
              height="300"
              loading="lazy"
              decoding="async"
              fetchpriority="low"
              referrerpolicy="no-referrer"
              class="relative h-full w-full object-cover"
              @error="nextCover(link.id)"
            />
            <div
              v-else
              class="flex h-full w-full items-center justify-center bg-gradient-to-br"
              :class="gradientFor(link.name)"
            >
              <span class="text-3xl font-bold text-teal-800 dark:text-white">{{ firstChar(link.name) }}</span>
            </div>
            <div class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 to-transparent"></div>
            <span
              v-if="pillInfo(link)"
              class="absolute left-1 top-1 flex items-center gap-0.5 rounded-full px-1 py-px text-[9px] font-medium shadow-sm"
              :class="pillInfo(link)!.cls"
            >{{ pillInfo(link)!.text }}</span>
          </div>

          <div class="flex h-[54px] items-start gap-2.5 px-2 py-1">
            <span class="relative h-9 w-9 shrink-0 -ml-1 overflow-hidden rounded-full border border-slate-200/80 bg-slate-100 dark:border-slate-600/70 dark:bg-slate-700">
              <img
                v-if="link.avatar && !failedAvatars.has(link.id)"
                :src="safeUrl(link.avatar)"
                :alt="link.name"
                width="36"
                height="36"
                loading="lazy"
                decoding="async"
                fetchpriority="low"
                referrerpolicy="no-referrer"
                class="h-full w-full rounded-full object-cover"
                @error="onAvatarError(link.id)"
              />
              <span
                v-else
                class="flex h-full w-full items-center justify-center rounded-full text-[10px] font-bold text-teal-800 dark:text-white"
                :class="gradientFor(link.name)"
              >
                {{ firstChar(link.name) }}
              </span>
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate text-xs font-semibold leading-4 text-slate-800 transition-colors duration-200 group-hover:text-teal-600 dark:text-slate-100 dark:group-hover:text-teal-300">{{ link.name }}</span>
              <span class="mt-0 line-clamp-2 h-[30px] text-xs leading-[15px] text-slate-500 dark:text-slate-400">{{ link.description || link.url }}</span>
            </span>
          </div>
        </a>
      </div>
    </section>

    <section class="mt-8 rounded-3xl border border-white/70 bg-white/85 p-7 shadow-soft backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/80">
      <div class="grid gap-6 md:grid-cols-2">
        <div class="min-w-0">
          <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">申请友链</h2>
          <div class="mt-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50/80 dark:border-slate-700/70 dark:bg-slate-800/60">
          <div class="flex items-center justify-between border-b border-slate-200/80 px-4 py-2 dark:border-slate-700/70">
            <span class="text-xs font-semibold text-slate-500 dark:text-slate-400">本站友链信息</span>
            <button
              type="button"
              class="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition hover:bg-teal-50 hover:text-teal-600 dark:hover:bg-teal-900/30 dark:hover:text-teal-300"
              :class="copiedKey === 'all' ? 'text-teal-600 dark:text-teal-300' : 'text-slate-500 dark:text-slate-400'"
              @click="copyFriend(friendConfigText, 'all')"
            >
              <IconCheck v-if="copiedKey === 'all'" class="h-3.5 w-3.5" />
              <IconCopy v-else class="h-3.5 w-3.5" />
              {{ copiedKey === 'all' ? '已复制' : '复制全部' }}
            </button>
          </div>
          <div class="divide-y divide-slate-100 dark:divide-slate-700/60">
            <div v-for="field in friendFields" :key="field.key" class="flex items-center gap-3 px-4 py-2 text-xs">
              <span class="w-12 shrink-0 font-semibold text-slate-400 dark:text-slate-500 sm:w-16">{{ field.label }}</span>
              <span class="min-w-0 flex-1 truncate font-mono text-slate-600 dark:text-slate-300">{{ field.value }}</span>
              <button
                type="button"
                :title="`复制${field.label}`"
                :aria-label="`复制${field.label}`"
                class="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-teal-50 hover:text-teal-600 dark:text-slate-500 dark:hover:bg-teal-900/30 dark:hover:text-teal-300"
                :class="copiedKey === field.key ? 'text-teal-600 dark:text-teal-300' : ''"
                @click="copyFriend(field.value, field.key)"
              >
                <IconCheck v-if="copiedKey === field.key" class="h-3.5 w-3.5" />
                <IconCopy v-else class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
        </div>

        <div class="min-w-0">
          <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">在线申请</h2>

          <form class="mt-4 grid min-w-0 gap-3" @submit.prevent="submitApply">
          <input
            v-model="applyForm.name"
            type="text"
            required
            maxlength="40"
            placeholder="站名 *"
            aria-label="站名"
            class="input-field"
          />
          <input
            v-model="applyForm.url"
            type="url"
            required
            maxlength="200"
            placeholder="网址 *"
            aria-label="网址"
            class="input-field"
          />
          <input
            v-model="applyForm.description"
            type="text"
            required
            maxlength="200"
            placeholder="简介 *"
            aria-label="简介"
            class="input-field"
          />
          <input
            v-model="applyForm.avatar"
            type="url"
            maxlength="200"
            placeholder="头像"
            aria-label="头像"
            class="input-field"
          />
          <input
            v-model="applyForm.email"
            type="email"
            required
            maxlength="120"
            placeholder="联系邮箱 *"
            aria-label="联系邮箱"
            class="input-field"
          />
          <input
            v-model="applyForm.company"
            type="text"
            tabindex="-1"
            autocomplete="off"
            aria-hidden="true"
            class="hidden"
          />

          <div class="flex items-center gap-3">
            <button
              type="submit"
              :disabled="applyState === 'sending'"
              class="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-500 to-sky-500 px-5 py-2 text-sm font-semibold text-white shadow-soft transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 disabled:opacity-60"
            >
              {{ applyState === 'sending' ? '提交中…' : '提交申请' }}
            </button>
            <span
              v-if="applyMessage"
              class="text-xs font-medium"
              :class="applyState === 'success' ? 'text-teal-600 dark:text-teal-300' : applyState === 'warn' ? 'text-amber-600 dark:text-amber-300' : 'text-rose-600 dark:text-rose-300'"
            >{{ applyMessage }}</span>
          </div>
          </form>
        </div>
      </div>
    </section>

    <PostComments />
  </div>
</template>

<style scoped>
.input-field {
  width: 100%;
  border-radius: 0.75rem;
  border: 1px solid rgb(226 232 240 / 0.9);
  background: rgb(255 255 255 / 0.8);
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  color: rgb(51 65 85);
  outline: none;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.input-field::placeholder {
  color: rgb(100 116 139);
}
.input-field:focus {
  border-color: rgb(45 212 191);
  box-shadow: 0 0 0 3px rgb(45 212 191 / 0.18);
}
.dark .input-field {
  border-color: rgb(51 65 85 / 0.8);
  background: rgb(30 41 59 / 0.8);
  color: rgb(226 232 240);
}
.dark .input-field::placeholder {
  color: rgb(148 163 184);
}
</style>
