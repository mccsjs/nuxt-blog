<script setup lang="ts">
interface ApplyItem {
  key: string
  name: string
  url: string
  description: string
  avatar?: string
  email: string
  createdAt: string
  status?: 'pending' | 'approved' | 'rejected'
}

usePageSeo({ title: '友链审核' })
useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }] })

const isDev = import.meta.dev
const TOKEN_KEY = 'friend-admin-token'
const token = ref('')
const authed = ref(false)
const loading = ref(false)
const items = ref<ApplyItem[]>([])
const mailTo = ref('')
const mailMissing = ref<string[]>([])
const filter = ref<'pending' | 'all' | 'approved' | 'rejected'>('pending')
const message = ref('')
const busyKey = ref('')
const showAdd = ref(false)
const adding = ref(false)
const addForm = reactive({ name: '', url: '', description: '', avatar: '', screenshot: '' })

const PAGE_SIZE = 10
const page = ref(1)

const visible = computed(() => filter.value === 'all' ? items.value : items.value.filter(i => (i.status || 'pending') === filter.value))
const totalPages = computed(() => Math.max(1, Math.ceil(visible.value.length / PAGE_SIZE)))
const paged = computed(() => visible.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const counts = computed(() => ({
  pending: items.value.filter(i => (i.status || 'pending') === 'pending').length,
  approved: items.value.filter(i => i.status === 'approved').length,
  rejected: items.value.filter(i => i.status === 'rejected').length,
}))

watch(filter, () => { page.value = 1 })
watch(totalPages, (max) => { if (page.value > max) page.value = max })

async function load() {
  if (import.meta.dev) {
    message.value = '本地开发不支持审核，请部署后访问线上 /admin'
    return
  }
  loading.value = true
  message.value = ''
  try {
    const res = await fetch('/api/friend-admin', {
      headers: { Authorization: `Bearer ${token.value}` },
    })
    const data = await res.json().catch(() => ({}))
    if (res.status === 401) {
      authed.value = false
      sessionStorage.removeItem(TOKEN_KEY)
      message.value = '口令不正确'
      return
    }
    if (!res.ok || !data.ok) throw new Error(data.message || '加载失败')
    items.value = data.items || []
    mailTo.value = data.mailTo || ''
    mailMissing.value = data.mailMissing || []
    authed.value = true
    sessionStorage.setItem(TOKEN_KEY, token.value)
  } catch (e) {
    message.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function act(item: ApplyItem, action: 'approve' | 'reject' | 'delete') {
  if (action === 'approve' && !confirm(`确认通过「${item.name}」并触发重新部署？`)) return
  if (action === 'delete' && !confirm(`确认删除「${item.name}」的申请记录？`)) return
  busyKey.value = item.key
  message.value = ''
  try {
    const res = await fetch('/api/friend-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.value}` },
      body: JSON.stringify({ action, key: item.key }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.message || '操作失败')
    if (action === 'delete') {
      message.value = '已删除'
    } else if (action === 'approve') {
      const assets = `（${data.avatar ? '头像已获取' : `头像未获取${data.avatarError ? `：${data.avatarError}` : ''}`}，${data.shot ? '截图已获取' : `截图未获取${data.shotError ? `：${data.shotError}` : ''}`}）`
      message.value = data.mailSent === false
        ? `已通过并触发重新部署${assets}，但通知邮件未送达（${data.mailError || '配置未完成'}）`
        : `已通过并触发重新部署${assets}，约 1 分钟后生效`
    } else {
      message.value = '已拒绝'
    }
    await load()
  } catch (e) {
    message.value = e.message || '操作失败'
  } finally {
    busyKey.value = ''
  }
}

async function addFriend() {
  if (adding.value) return
  if (!confirm(`确认添加友链「${addForm.name}」并触发重新部署？`)) return
  adding.value = true
  message.value = ''
  try {
    const res = await fetch('/api/friend-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.value}` },
      body: JSON.stringify({ action: 'add', ...addForm }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.ok) throw new Error(data.message || '添加失败')
    const assets = `（${data.avatar ? '头像已获取' : `头像未获取${data.avatarError ? `：${data.avatarError}` : ''}`}，${data.shot ? '截图已获取' : `截图未获取${data.shotError ? `：${data.shotError}` : ''}`}）`
    message.value = `已添加并触发重新部署${assets}，约 1 分钟后生效`
    Object.assign(addForm, { name: '', url: '', description: '', avatar: '', screenshot: '' })
    showAdd.value = false
    await load()
  } catch (e) {
    message.value = e.message || '添加失败'
  } finally {
    adding.value = false
  }
}

onMounted(() => {
  if (import.meta.dev) return
  const saved = sessionStorage.getItem(TOKEN_KEY)
  if (saved) {
    token.value = saved
    load()
  }
})
</script>

<template>
  <div class="mx-auto max-w-4xl">
    <h1 class="text-2xl font-bold text-slate-800 dark:text-slate-100">友链审核</h1>

    <p v-if="isDev" class="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
      本地开发不支持审核，请部署后访问线上 /admin
    </p>

    <p v-if="message && !authed" class="mt-4 text-sm font-medium text-teal-600 dark:text-teal-300">{{ message }}</p>

    <form v-if="!authed" class="mt-6 flex gap-3" @submit.prevent="load">
      <input
        v-model="token"
        type="password"
        placeholder="管理员口令"
        aria-label="管理员口令"
        class="input-field"
      />
      <button
        type="submit"
        :disabled="loading"
        class="shrink-0 rounded-full bg-gradient-to-r from-teal-500 to-sky-500 px-5 py-2 text-sm font-semibold text-white shadow-soft disabled:opacity-60"
      >{{ loading ? '验证中…' : '进入' }}</button>
    </form>

    <template v-else>
      <p class="mt-4 text-xs text-slate-500 dark:text-slate-400">
        新申请通知收件人：<span class="font-mono font-semibold text-teal-600 dark:text-teal-300">{{ mailTo || '未配置' }}</span>
        <span v-if="mailMissing.length" class="ml-2 text-amber-600 dark:text-amber-300">缺少变量：{{ mailMissing.join('、') }}</span>
      </p>

      <div class="mt-5 flex flex-wrap items-center gap-2">
        <button
          v-for="tab in (['pending', 'all', 'approved', 'rejected'] as const)"
          :key="tab"
          type="button"
          class="rounded-full px-3 py-1 text-xs font-semibold transition"
          :class="filter === tab ? 'bg-teal-500 text-white' : 'bg-white/80 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300'"
          @click="filter = tab"
        >
          {{ { pending: '待审核', all: '全部', approved: '已通过', rejected: '已拒绝' }[tab] }}
          <span v-if="tab === 'pending'" class="ml-1 opacity-80">{{ counts.pending }}</span>
        </button>
        <button
          type="button"
          class="ml-auto text-xs font-medium text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-300"
          @click="load"
        >刷新</button>
        <button
          type="button"
          class="rounded-full border border-teal-500/60 px-3 py-1 text-xs font-semibold text-teal-600 hover:bg-teal-50 dark:border-teal-400/40 dark:text-teal-300 dark:hover:bg-teal-900/30"
          @click="showAdd = !showAdd"
        >{{ showAdd ? '收起' : '手动添加' }}</button>
      </div>

      <form
        v-if="showAdd"
        class="mt-4 rounded-2xl border border-slate-200/80 bg-white/85 p-5 shadow-soft dark:border-slate-700/70 dark:bg-slate-900/80"
        @submit.prevent="addFriend"
      >
        <h2 class="text-sm font-bold text-slate-800 dark:text-slate-100">手动添加友链</h2>
        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <input v-model="addForm.name" type="text" required maxlength="40" placeholder="站名 *" aria-label="站名" class="input-field" />
          <input v-model="addForm.url" type="url" required maxlength="200" placeholder="网址 *" aria-label="网址" class="input-field" />
          <input v-model="addForm.description" type="text" required maxlength="200" placeholder="简介 *" aria-label="简介" class="input-field sm:col-span-2" />
          <input v-model="addForm.avatar" type="url" maxlength="200" placeholder="头像链接" aria-label="头像链接" class="input-field" />
          <input v-model="addForm.screenshot" type="url" maxlength="200" placeholder="截图链接（留空自动截图）" aria-label="截图链接" class="input-field" />
          <div class="flex items-center gap-3 sm:col-span-2">
            <button
              type="submit"
              :disabled="adding"
              class="rounded-full bg-teal-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-60"
            >{{ adding ? '添加中…' : '添加并部署' }}</button>
            <span class="text-xs text-slate-500 dark:text-slate-400">头像/截图会下载转 WebP 提交到仓库</span>
          </div>
        </div>
      </form>

      <p v-if="message" class="mt-4 text-sm font-medium text-teal-600 dark:text-teal-300">{{ message }}</p>

      <div class="mt-4 space-y-3">
        <div
          v-for="item in paged"
          :key="item.key"
          class="rounded-2xl border border-slate-200/80 bg-white/85 p-5 shadow-soft dark:border-slate-700/70 dark:bg-slate-900/80"
        >
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-bold text-slate-800 dark:text-slate-100">{{ item.name }}</span>
            <span
              class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
              :class="item.status === 'approved' ? 'bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' : item.status === 'rejected' ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'"
            >{{ { pending: '待审核', approved: '已通过', rejected: '已拒绝' }[item.status || 'pending'] }}</span>
            <span class="text-xs text-slate-500 dark:text-slate-400">{{ item.createdAt?.slice(0, 16).replace('T', ' ') }}</span>
          </div>
          <p class="mt-2 text-sm text-slate-600 dark:text-slate-300">{{ item.description }}</p>
          <div class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <a :href="item.url" target="_blank" rel="noopener noreferrer" class="font-mono text-teal-600 hover:underline dark:text-teal-300">{{ item.url }}</a>
            <span>邮箱：{{ item.email }}</span>
            <span v-if="item.avatar">头像：{{ item.avatar }}</span>
          </div>
          <div class="mt-4 flex flex-wrap gap-2">
            <template v-if="!item.status || item.status === 'pending'">
              <button
                type="button"
                :disabled="busyKey === item.key"
                class="rounded-full bg-teal-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-600 disabled:opacity-60"
                @click="act(item, 'approve')"
              >通过并部署</button>
              <button
                type="button"
                :disabled="busyKey === item.key"
                class="rounded-full border border-slate-300 px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
                @click="act(item, 'reject')"
              >拒绝</button>
            </template>
            <button
              type="button"
              :disabled="busyKey === item.key"
              class="rounded-full border border-rose-300 px-4 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-700/70 dark:text-rose-300 dark:hover:bg-rose-900/30"
              @click="act(item, 'delete')"
            >删除</button>
          </div>
        </div>
        <p v-if="!visible.length" class="py-10 text-center text-sm text-slate-500 dark:text-slate-400">暂无记录</p>
      </div>

      <div v-if="totalPages > 1" class="mt-6 flex items-center justify-center gap-3 text-xs">
        <button
          type="button"
          :disabled="page <= 1"
          class="rounded-full border border-slate-300 px-3 py-1 font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
          @click="page--"
        >上一页</button>
        <span class="text-slate-500 dark:text-slate-400">第 {{ page }} / {{ totalPages }} 页</span>
        <button
          type="button"
          :disabled="page >= totalPages"
          class="rounded-full border border-slate-300 px-3 py-1 font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
          @click="page++"
        >下一页</button>
      </div>
    </template>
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
}
.input-field:focus {
  border-color: rgb(45 212 191);
}
.dark .input-field {
  border-color: rgb(51 65 85 / 0.8);
  background: rgb(30 41 59 / 0.8);
  color: rgb(226 232 240);
}
</style>
