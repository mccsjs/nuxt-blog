<script setup lang="ts">
import { IconCheck, IconChevronDown, IconChevronUp, IconCopy } from '@tabler/icons-vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  code?: string
  language?: string | null
  filename?: string | null
  highlights?: Array<number>
  meta?: string | null
  class?: string | null
}>(), {
  code: '',
  language: null,
  class: '',
})

const preRef = ref<HTMLElement | null>(null)
const copied = ref(false)
const expanded = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const lineCount = computed(() => {
  if (!props.code) return 1
  return props.code.replace(/\n$/, '').split('\n').length
})
const isCollapsible = computed(() => lineCount.value > 9)
const langLabel = computed(() => (props.language || 'code').toUpperCase())

type LineFlag = '' | 'highlight' | 'add' | 'remove' | 'error' | 'warning' | 'info' | 'focus'

const lineFlags = computed<LineFlag[]>(() => {
  const lines = props.code ? props.code.replace(/\n$/, '').split('\n') : []
  const flags: LineFlag[] = lines.map((line) => {
    if (/\[!code\s+\+\+\]/.test(line)) return 'add'
    if (/\[!code\s+--\]/.test(line)) return 'remove'
    if (/\[!code\s+(?:highlight|hl)\]/.test(line)) return 'highlight'
    if (/\[!code\s+error\]/.test(line)) return 'error'
    if (/\[!code\s+warning\]/.test(line)) return 'warning'
    if (/\[!code\s+info\]/.test(line)) return 'info'
    if (/\[!code\s+focus\]/.test(line)) return 'focus'
    return ''
  })
  for (const n of props.highlights || []) {
    const idx = Number(n) - 1
    if (idx >= 0 && idx < flags.length && !flags[idx]) flags[idx] = 'highlight'
  }
  return flags
})

function lineFlag(n: number): LineFlag {
  return lineFlags.value[n - 1] || ''
}

const bodyStyle = computed(() => {
  if (!isCollapsible.value) return undefined
  return { maxHeight: expanded.value ? `${lineCount.value * 24 + 28}px` : '240px' }
})

async function copyCode() {
  const text = props.code || preRef.value?.innerText || ''
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    copied.value = true
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { copied.value = false }, 2000)
  } catch {}
}

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <div class="code-card not-prose my-5 overflow-hidden rounded-xl border">
    <div class="code-header flex items-center justify-between px-4 py-2.5">
      <span class="code-title flex min-w-0 items-center gap-2">
        <span v-if="props.filename" class="truncate text-xs font-bold">{{ props.filename }}</span>
        <span class="text-xs font-bold tracking-wide" :class="{ 'code-lang-badge': props.filename }">{{ langLabel }}</span>
      </span>
      <button type="button" class="code-copy flex cursor-pointer items-center gap-1.5 text-xs transition" :class="{ 'is-copied': copied }" @click="copyCode">
        <IconCheck v-if="copied" :size="14" :stroke="2" />
        <IconCopy v-else :size="14" :stroke="1.8" />
        <span>{{ copied ? '已复制' : '复制' }}</span>
      </button>
    </div>

    <div class="code-body relative overflow-hidden transition-[max-height] duration-300 ease-out" :style="bodyStyle">
      <div class="code-inner flex items-start">
        <div class="code-gutter shrink-0 select-none" aria-hidden="true">
          <span v-for="n in lineCount" :key="n" class="code-ln" :class="lineFlag(n) ? `ln-${lineFlag(n)}` : ''">{{ n }}</span>
        </div>
        <div class="code-main min-w-0 flex-1">
          <pre ref="preRef" :class="props.class"><slot /></pre>
        </div>
      </div>
      <div v-if="isCollapsible && !expanded" class="code-fade pointer-events-none absolute inset-x-0 bottom-0 h-16" />
    </div>

    <button
      v-if="isCollapsible"
      type="button"
      class="code-toggle relative z-[1] flex w-full cursor-pointer items-center justify-center gap-1 text-xs transition"
      :class="expanded ? 'is-expanded' : 'is-overlap'"
      @click="expanded = !expanded"
    >
      <IconChevronUp v-if="expanded" :size="14" />
      <IconChevronDown v-else :size="14" />
      <span>{{ expanded ? '收起' : '展开' }}</span>
    </button>
  </div>
</template>

<style>
.code-card {
  --code-bg: #f8fafc;
  --code-header-bg: #f1f5f9;
  --code-header-fg: #475569;
  --code-border: rgb(148 163 184 / 0.28);
  background-color: var(--code-bg);
  border-color: var(--code-border);
}
.dark .code-card {
  --code-bg: #24292e;
  --code-header-bg: #2a3038;
  --code-header-fg: #cbd5e1;
  --code-border: rgb(148 163 184 / 0.2);
}
.code-header {
  background-color: var(--code-header-bg);
  color: var(--code-header-fg);
  border-bottom: 1px solid var(--code-border);
}
.code-copy {
  color: var(--code-header-fg);
}
.code-copy:hover,
.code-copy.is-copied {
  color: var(--color-primary-600);
}
.dark .code-copy:hover,
.dark .code-copy.is-copied {
  color: var(--color-primary-300);
}
.code-gutter {
  width: 2.75rem;
  padding: 12px 0.625rem 12px 0.5rem;
  border-right: 1px solid var(--code-border);
  font-family: var(--font-mono);
  font-size: 12px;
}
.code-ln {
  display: block;
  height: 24px;
  line-height: 24px;
  text-align: right;
  color: #94a3b8;
  font-variant-numeric: tabular-nums;
}
.dark .code-ln {
  color: rgb(148 163 184 / 0.7);
}
.code-ln.ln-highlight,
.code-ln.ln-focus {
  color: var(--color-primary-600);
  font-weight: 700;
}
.dark .code-ln.ln-highlight,
.dark .code-ln.ln-focus {
  color: var(--color-primary-300);
}
.code-ln.ln-add {
  color: #16a34a;
  font-weight: 700;
}
.dark .code-ln.ln-add {
  color: #4ade80;
}
.code-ln.ln-remove,
.code-ln.ln-error {
  color: #dc2626;
  font-weight: 700;
}
.dark .code-ln.ln-remove,
.dark .code-ln.ln-error {
  color: #f87171;
}
.code-ln.ln-warning {
  color: #d97706;
  font-weight: 700;
}
.dark .code-ln.ln-warning {
  color: #fbbf24;
}
.code-lang-badge {
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10px;
  background-color: rgb(148 163 184 / 0.16);
  opacity: 0.75;
}
.code-card pre.shiki {
  margin: 0;
  padding: 12px 20px 12px 16px;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  font-size: 14px;
  font-weight: 400;
  line-height: 24px;
}
.code-card pre.shiki code {
  display: block;
  width: max-content;
  min-width: 100%;
  padding: 0;
  border-radius: 0;
  background-color: transparent;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
}
.code-card pre.shiki code > .line {
  display: block;
  min-height: 24px;
}
.code-card pre.shiki code > .line.highlight,
.code-card pre.shiki code > .line.highlighted,
.code-card pre.shiki code > .line.focused {
  background-color: rgb(20 184 166 / 0.1);
  box-shadow: inset 3px 0 0 var(--color-primary-500);
}
.dark .code-card pre.shiki code > .line.highlight,
.dark .code-card pre.shiki code > .line.highlighted,
.dark .code-card pre.shiki code > .line.focused {
  background-color: rgb(45 212 191 / 0.12);
}
.code-card pre.shiki code > .line.diff.add {
  background-color: rgb(34 197 94 / 0.15);
  box-shadow: inset 3px 0 0 #22c55e;
}
.code-card pre.shiki code > .line.diff.remove {
  background-color: rgb(244 63 94 / 0.15);
  box-shadow: inset 3px 0 0 #f43f5e;
}
.code-card pre.shiki code > .line.error {
  background-color: rgb(244 63 94 / 0.18);
  box-shadow: inset 3px 0 0 #f43f5e;
}
.code-card pre.shiki code > .line.warning {
  background-color: rgb(245 158 11 / 0.18);
  box-shadow: inset 3px 0 0 #f59e0b;
}
.code-card pre.shiki code > .line.info {
  background-color: rgb(56 189 248 / 0.14);
  box-shadow: inset 3px 0 0 #38bdf8;
}
.code-card pre.shiki:has(.focused) code > .line:not(.focused) {
  opacity: 0.45;
}
.code-fade {
  background: linear-gradient(to bottom, rgb(248 250 252 / 0), var(--code-bg));
}
.code-toggle {
  height: 34px;
  color: var(--code-header-fg);
  background-color: var(--code-bg);
}
.code-toggle:hover {
  color: var(--color-primary-600);
}
.dark .code-toggle:hover {
  color: var(--color-primary-300);
}
.code-toggle.is-overlap {
  margin-top: -34px;
  background-color: transparent;
}
.code-toggle.is-expanded {
  border-top: 1px solid var(--code-border);
}
</style>
