<script setup lang="ts">
import { IconAlertTriangle, IconBulb, IconCircleX, IconInfoCircle, IconPencil } from '@tabler/icons-vue'

type AlertType = 'info' | 'tip' | 'warning' | 'danger' | 'note'

const props = withDefaults(defineProps<{
  type?: AlertType
  title?: string
}>(), {
  type: 'info',
  title: '',
})

const presets: Record<AlertType, {
  label: string
  icon: typeof IconInfoCircle
  box: string
  iconColor: string
  title: string
}> = {
  info: {
    label: '说明',
    icon: IconInfoCircle,
    box: 'border-teal-200/80 bg-teal-50/75 dark:border-teal-800/60 dark:bg-teal-950/40',
    iconColor: 'text-teal-600 dark:text-teal-300',
    title: 'text-teal-800 dark:text-teal-200',
  },
  tip: {
    label: '提示',
    icon: IconBulb,
    box: 'border-emerald-200/80 bg-emerald-50/75 dark:border-emerald-800/60 dark:bg-emerald-950/40',
    iconColor: 'text-emerald-600 dark:text-emerald-300',
    title: 'text-emerald-800 dark:text-emerald-200',
  },
  warning: {
    label: '注意',
    icon: IconAlertTriangle,
    box: 'border-amber-200/90 bg-amber-50/80 dark:border-amber-800/60 dark:bg-amber-950/40',
    iconColor: 'text-amber-600 dark:text-amber-300',
    title: 'text-amber-800 dark:text-amber-200',
  },
  danger: {
    label: '警告',
    icon: IconCircleX,
    box: 'border-rose-200/90 bg-rose-50/80 dark:border-rose-800/60 dark:bg-rose-950/40',
    iconColor: 'text-rose-600 dark:text-rose-300',
    title: 'text-rose-800 dark:text-rose-200',
  },
  note: {
    label: '笔记',
    icon: IconPencil,
    box: 'border-sky-200/80 bg-sky-50/75 dark:border-sky-800/60 dark:bg-sky-950/40',
    iconColor: 'text-sky-600 dark:text-sky-300',
    title: 'text-sky-800 dark:text-sky-200',
  },
}

const preset = computed(() => presets[props.type] || presets.info)
</script>

<template>
  <div class="callout my-6 flex gap-3 rounded-2xl border px-4 py-3.5 text-sm leading-relaxed" :class="preset.box">
    <component :is="preset.icon" :size="18" :stroke="2" class="mt-0.5 shrink-0" :class="preset.iconColor" />
    <div class="min-w-0 flex-1">
      <div class="mb-1 text-sm font-bold" :class="preset.title">{{ title || preset.label }}</div>
      <div class="callout-body text-slate-700 dark:text-slate-200"><slot /></div>
    </div>
  </div>
</template>

<style scoped>
.callout-body :deep(> :first-child) {
  margin-top: 0;
}
.callout-body :deep(> :last-child) {
  margin-bottom: 0;
}
.callout-body :deep(p) {
  margin: 0.3em 0;
}
.callout-body :deep(ul),
.callout-body :deep(ol) {
  margin: 0.35em 0;
  padding-left: 1.3em;
}
.callout-body :deep(li) {
  margin: 0.15em 0;
}
.callout-body :deep(li p) {
  margin: 0;
}
.callout-body :deep(blockquote) {
  margin: 0.5em 0;
}
</style>
