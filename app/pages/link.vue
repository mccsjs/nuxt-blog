<script setup lang="ts">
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

function pillInfo(link: LinkItem) {
  const raw = link.speedtest as string | boolean | null | undefined
  if (raw === false || String(raw) === 'false') return { text: '在线', cls: 'bg-green-500/90 text-white' }
  if (raw == null || raw === '') return null
  const num = Number(raw)
  if (!Number.isFinite(num) || num <= 0) return null
  return { text: `${num.toFixed(2)}s`, cls: num < 3 ? 'bg-green-500/90 text-white' : 'bg-yellow-400/90 text-yellow-900' }
}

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

    <section class="mt-8 rounded-3xl border border-white/70 bg-white/85 p-7 text-center shadow-soft backdrop-blur dark:border-slate-700/70 dark:bg-slate-900/80">
      <h2 class="text-lg font-bold text-slate-800 dark:text-slate-100">申请友链</h2>
      <p class="mt-2 text-sm text-slate-500 dark:text-slate-400">欢迎独立博客互换链接，附上站名与地址发邮件给我。</p>
      <a
        :href="`mailto:${siteConfig.email}`"
        class="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-teal-500 to-sky-500 px-5 py-2 text-sm font-semibold text-white shadow-soft transition hover:-translate-y-0.5"
      >
        <Icon name="email" class="h-4 w-4" />
        {{ siteConfig.email }}
      </a>
    </section>

    <PostComments />
  </div>
</template>
