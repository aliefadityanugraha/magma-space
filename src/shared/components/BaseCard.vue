<script setup>
import { useSystemStore } from '@/shared/stores/useSystemStore'

defineProps({
  title: {
    type: String,
    default: '',
  },
  subtitle: {
    type: String,
    default: '',
  },
})

const systemStore = useSystemStore()
</script>

<template>
  <section
    class="rounded-xl border p-4 shadow-xs"
    :class="
      systemStore.isTacticalMode
        ? 'border-slate-800 bg-slate-900 text-slate-100'
        : 'border-slate-200 bg-white text-slate-900'
    "
  >
    <header v-if="title || subtitle || $slots['header-extra']" class="mb-3 flex items-start justify-between gap-3">
      <div>
        <h3 v-if="title" class="text-base font-semibold">{{ title }}</h3>
        <p v-if="subtitle" class="mt-0.5 text-sm text-slate-500">{{ subtitle }}</p>
      </div>
      <div v-if="$slots['header-extra']" class="shrink-0">
        <slot name="header-extra" />
      </div>
    </header>

    <div>
      <slot />
    </div>

    <footer
      v-if="$slots.footer"
      class="mt-3 border-t pt-3"
      :class="systemStore.isTacticalMode ? 'border-slate-800' : 'border-slate-200'"
    >
      <slot name="footer" />
    </footer>
  </section>
</template>
