<script setup>
import { ref, computed, watch } from 'vue'
import { useInformationStore } from '../store/useInformationStore'

const store = useInformationStore()
const expandedAnalysis = ref(false)

const eq = computed(() => store.selectedEarthquake)

watch(
  () => eq.value?.id,
  () => {
    expandedAnalysis.value = false
  },
)

const magStyle = computed(() => {
  const m = Number(eq.value?.magnitude)
  if (Number.isFinite(m) && m >= 6.0) {
    return {
      bg: '#FEF3F2',
      color: '#B42318',
      border: 'rgba(180, 35, 24, 0.25)',
    }
  }
  if (Number.isFinite(m) && m >= 5.0) {
    return {
      bg: '#FFFBEB',
      color: '#D97706',
      border: 'rgba(217, 119, 6, 0.28)',
    }
  }
  return {
    bg: '#F0F9FF',
    color: '#0284C7',
    border: 'rgba(2, 132, 199, 0.25)',
  }
})

const hasLongAnalysis = computed(() => (eq.value?.geologicalAnalysis?.length || 0) > 190)

const coordsText = computed(() => {
  if (!eq.value || !Number.isFinite(eq.value.lat) || !Number.isFinite(eq.value.lng)) return ''
  return `${eq.value.lat.toFixed(3)}, ${eq.value.lng.toFixed(3)}`
})
</script>

<template>
  <Transition name="eq-card">
    <div
      v-if="eq"
      role="region"
      aria-label="Detail Kejadian Gempa Bumi"
      class="absolute bottom-14 left-3 z-30 w-[380px] max-w-[calc(100%-2rem)] rounded-2xl bg-white/98 backdrop-blur-md border border-hairline shadow-float overflow-hidden text-ink"
    >
      <!-- Header -->
      <div class="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[10px] font-mono font-bold uppercase tracking-wide text-slatex">
            Episenter Gempa Bumi
          </div>
          <h3 class="text-sm font-extrabold text-ink leading-snug truncate mt-0.5">
            {{ eq.area || eq.lokasi || eq.title }}
          </h3>
        </div>
        <button
          type="button"
          aria-label="Tutup detail gempa"
          title="Tutup"
          class="w-7 h-7 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          @click="store.clearSelectedEarthquake()"
        >
          <svg
            class="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Metrics Row -->
      <div class="px-4 pb-3 flex flex-wrap items-center gap-2 text-[11px]">
        <span
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono font-bold tabular-nums border"
          :style="{
            background: magStyle.bg,
            color: magStyle.color,
            borderColor: magStyle.border,
          }"
        >
          <svg
            class="w-3.5 h-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path d="M2 12h4l2.5-6 4 12 3-7 2 1h4.5" />
          </svg>
          <span>{{ eq.magnitude !== null ? `M ${eq.magnitude}` : 'Gempa' }}</span>
        </span>

        <span
          v-if="eq.depthKm !== null"
          class="font-mono tabular-nums text-ink font-semibold bg-paper border border-hairline px-2 py-0.5 rounded-md"
        >
          {{ eq.depthKm }} km
        </span>

        <span
          v-if="eq.intensity"
          class="font-mono tabular-nums text-basalt font-semibold bg-basalt-soft border border-basalt/20 px-2 py-0.5 rounded-md"
        >
          {{ eq.intensity }}
        </span>

        <div
          class="w-full flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] font-mono tabular-nums text-slatex"
        >
          <span v-if="eq.datetime">{{ eq.datetime }}</span>
          <span v-if="eq.datetime && coordsText" class="text-hairline">·</span>
          <span v-if="coordsText">{{ coordsText }}</span>
        </div>
      </div>

      <!-- Body -->
      <div
        class="px-4 py-3 border-t border-hairline space-y-2.5 max-h-[34vh] overflow-y-auto thin-scroll"
      >
        <!-- Ringkasan Kejadian -->
        <div class="space-y-1.5 text-xs leading-relaxed text-ink">
          <p>
            <template v-if="eq.magnitude !== null">
              Gempa dengan magnitudo
              <strong class="font-mono tabular-nums">{{ eq.magnitude }}</strong> terjadi di wilayah
              <strong>{{ eq.keterangan || eq.area }}</strong>.
            </template>
            <template v-else>
              Gempa bumi tercatat di wilayah <strong>{{ eq.keterangan || eq.area }}</strong>.
            </template>
          </p>

          <div
            v-if="eq.nearestVolcano && eq.nearestVolcano.distanceKm < 300"
            class="flex items-center justify-between gap-2 text-[11.5px] text-slatex"
          >
            <span>
              Dekat dengan <strong class="text-ink">G. {{ eq.nearestVolcano.name }}</strong> (<span
                class="font-mono tabular-nums"
                >± {{ eq.nearestVolcano.distanceKm }} km</span
              >)
            </span>
            <button
              type="button"
              class="text-basalt font-bold hover:underline shrink-0 cursor-pointer"
              @click="store.selectVolcano(eq.nearestVolcano.code, true)"
            >
              Lihat gunung →
            </button>
          </div>

          <p class="font-bold text-xs" :class="eq.tsunamiPotential ? 'text-lvl4' : 'text-ink'">
            {{ eq.tsunamiStatus || 'Tidak berpotensi tsunami.' }}
          </p>
        </div>

        <!-- Blok Analisis Geologi PVMBG -->
        <div class="space-y-1">
          <div class="text-[10px] font-mono font-bold uppercase tracking-wide text-slatex">
            Analisis Geologi PVMBG
          </div>
          <div
            v-if="eq.geologicalAnalysis"
            class="bg-paper border border-hairline rounded-xl p-2.5 text-[11.5px] leading-relaxed text-ink"
          >
            <p
              class="whitespace-pre-line"
              :class="!expandedAnalysis && hasLongAnalysis ? 'line-clamp-3' : ''"
            >
              {{ eq.geologicalAnalysis }}
            </p>
            <button
              v-if="hasLongAnalysis"
              type="button"
              class="mt-1.5 text-[11px] font-bold text-basalt hover:underline cursor-pointer"
              @click="expandedAnalysis = !expandedAnalysis"
            >
              {{ expandedAnalysis ? 'Ringkas ↑' : 'Baca selengkapnya ↓' }}
            </button>
          </div>
          <p v-else class="text-[11.5px] italic text-slatex">
            Analisis geologi belum tersedia untuk kejadian ini.
          </p>
        </div>
      </div>

      <!-- Footer Atribusi -->
      <div class="px-4 py-2 bg-paper border-t border-hairline font-mono text-[10px] text-slatex">
        Sumber: MAGMA Indonesia, PVMBG · Bukan kanal peringatan resmi PVMBG.
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.eq-card-enter-active,
.eq-card-leave-active {
  transition:
    opacity 200ms ease,
    transform 200ms ease;
}

.eq-card-enter-from,
.eq-card-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .eq-card-enter-active,
  .eq-card-leave-active {
    transition: none;
  }
}
</style>
