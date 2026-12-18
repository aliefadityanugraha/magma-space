<script setup>
import EduIcon from '../EduIcon.vue'

defineProps({
  rows: { type: Array, default: () => [] },
  staticNote: { type: String, default: '' },
  highlightId: { type: String, default: '' },
})

const emit = defineEmits(['row-action'])
</script>

<template>
  <section
    class="rounded-xl border border-slate-200/90 bg-white overflow-hidden"
    aria-label="Visual 3D saat ini berdasarkan data resmi"
    data-evidence-card
  >
    <!-- Header Ringkas: Visual 3D Saat Ini + Pill Status Resmi -->
    <div
      class="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2"
    >
      <p
        class="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-slate-800 uppercase"
      >
        <EduIcon name="view_in_ar" class="text-[15px] text-[#B45309]" />
        <span>Visual 3D Saat Ini</span>
      </p>
      <span
        class="inline-flex items-center rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]"
      >
        Sesuai data resmi
      </span>
    </div>

    <!-- Daftar Item Visual 3D Padat (1-2 Baris per Item) -->
    <ul class="divide-y divide-slate-100">
      <li
        v-for="row in rows"
        :key="row.id"
        :data-evidence-id="row.id"
        class="px-3 py-2 transition-colors duration-300"
        :class="
          highlightId === row.id ? 'bg-amber-100 ring-2 ring-inset ring-amber-400' : 'bg-white'
        "
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] font-bold text-slate-900">{{ row.part }}</span>
          <span
            class="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
            :class="
              row.tone === 'on'
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : row.tone === 'off'
                  ? 'bg-slate-100 text-slate-600'
                  : 'bg-[#FEF9E7] text-[#B45309]'
            "
          >
            {{ row.status }}
          </span>
        </div>
        <p class="mt-0.5 whitespace-normal break-words text-[10.5px] leading-snug text-slate-600">
          {{ row.quote }}
        </p>
        <button
          v-if="row.actionLabel"
          type="button"
          class="mt-1 inline-flex cursor-pointer items-center gap-0.5 text-[10.5px] font-semibold text-[#B45309] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#FEBC2C]"
          @click="emit('row-action', row)"
        >
          <span>{{ row.actionLabel }}</span>
        </button>
      </li>
    </ul>

    <p
      v-if="staticNote"
      class="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] leading-snug text-slate-500"
    >
      {{ staticNote }}
    </p>
  </section>
</template>
