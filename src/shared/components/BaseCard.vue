<script setup>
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
</script>

<template>
  <section class="rounded-xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xs">
    <header
      v-if="title || subtitle || $slots['header-extra']"
      class="mb-3 flex items-start justify-between gap-3"
    >
      <div>
        <h3 v-if="title" class="text-base font-semibold text-slate-900">{{ title }}</h3>
        <p v-if="subtitle" class="mt-0.5 text-sm text-slate-600">{{ subtitle }}</p>
      </div>
      <div v-if="$slots['header-extra']" class="shrink-0">
        <slot name="header-extra" />
      </div>
    </header>

    <div>
      <slot />
    </div>

    <footer v-if="$slots.footer" class="mt-3 border-t border-slate-200 pt-3">
      <slot name="footer" />
    </footer>
  </section>
</template>
