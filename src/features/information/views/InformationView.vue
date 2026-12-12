<script setup>
import { ref, computed, onMounted } from 'vue'
import '../styles/information.css'
import { useInformationStore } from '../store/useInformationStore'
import StatusTickerBar from '../components/StatusTickerBar.vue'
import InformationLeftPanel from '../components/InformationLeftPanel.vue'
import InformationMapCanvas from '../components/InformationMapCanvas.vue'
import VolcanoProfileTray from '../components/VolcanoProfileTray.vue'

const store = useInformationStore()
const mapBounds = ref(null)

const freshnessLabel = computed(() => {
  if (store.dataSource === 'fallback' || store.isStale) {
    return 'Data Fallback / Cache Lama (Bukan Data Terkini)'
  }
  const ts = store.lastFetchedAt
    ? new Date(store.lastFetchedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-'
  return store.dataSource === 'cache'
    ? `Cache MAGMA API (${ts} WIB)`
    : `Diperbarui Live ${ts} WIB`
})

onMounted(() => {
  store.fetchLiveMagmaData()
})
</script>

<template>
  <div
    class="information-workspace flex-1 min-h-0 w-full overflow-hidden flex flex-col font-sans text-ink selection:bg-basalt-soft selection:text-basalt"
  >
    <!-- Shared SVG Radial Gradients for Map & Radar Overlays -->
    <svg width="0" height="0" style="position: absolute" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="psRadSoft4">
          <stop offset="0" stop-color="#B42318" stop-opacity=".30" />
          <stop offset=".7" stop-color="#B42318" stop-opacity=".16" />
          <stop offset="1" stop-color="#B42318" stop-opacity=".09" />
        </radialGradient>
        <radialGradient id="psRadF4">
          <stop offset="0" stop-color="#B42318" stop-opacity=".46" />
          <stop offset=".6" stop-color="#B42318" stop-opacity=".24" />
          <stop offset="1" stop-color="#B42318" stop-opacity=".12" />
        </radialGradient>
        <radialGradient id="psRadSoft3">
          <stop offset="0" stop-color="#B54708" stop-opacity=".30" />
          <stop offset=".7" stop-color="#B54708" stop-opacity=".16" />
          <stop offset="1" stop-color="#B54708" stop-opacity=".09" />
        </radialGradient>
        <radialGradient id="psRadF3">
          <stop offset="0" stop-color="#B54708" stop-opacity=".46" />
          <stop offset=".6" stop-color="#B54708" stop-opacity=".24" />
          <stop offset="1" stop-color="#B54708" stop-opacity=".12" />
        </radialGradient>
        <radialGradient id="psRadSoft2">
          <stop offset="0" stop-color="#A16207" stop-opacity=".30" />
          <stop offset=".7" stop-color="#A16207" stop-opacity=".16" />
          <stop offset="1" stop-color="#A16207" stop-opacity=".09" />
        </radialGradient>
        <radialGradient id="psRadF2">
          <stop offset="0" stop-color="#A16207" stop-opacity=".46" />
          <stop offset=".6" stop-color="#A16207" stop-opacity=".24" />
          <stop offset="1" stop-color="#A16207" stop-opacity=".12" />
        </radialGradient>
        <radialGradient id="psRadSoft1">
          <stop offset="0" stop-color="#067647" stop-opacity=".30" />
          <stop offset=".7" stop-color="#067647" stop-opacity=".16" />
          <stop offset="1" stop-color="#067647" stop-opacity=".09" />
        </radialGradient>
        <radialGradient id="psRadF1">
          <stop offset="0" stop-color="#067647" stop-opacity=".46" />
          <stop offset=".6" stop-color="#067647" stop-opacity=".24" />
          <stop offset="1" stop-color="#067647" stop-opacity=".12" />
        </radialGradient>
      </defs>
    </svg>

    <!-- Sub-bar + Calm Status Ticker -->
    <StatusTickerBar />

    <!-- Full-Viewport Map-First Workspace (Map fills 100% behind floating glass panels) -->
    <main class="relative flex-1 min-h-0 overflow-hidden bg-[#AAD3DF]">
      <div class="absolute inset-0 z-10 flex flex-col">
        <InformationMapCanvas @bounds-change="mapBounds = $event" />
      </div>

      <InformationLeftPanel :map-bounds="mapBounds" />
      <VolcanoProfileTray />
    </main>

    <!-- Single Unified Attribution, API Record & Disclaimer Bar -->
    <footer
      class="shrink-0 z-30 bg-white/95 backdrop-blur-sm border-t border-black/5 px-3.5 sm:px-5 py-1.5 flex items-center justify-between gap-3 text-[11px] text-slatex overflow-hidden"
    >
      <div class="flex items-center gap-2 min-w-0 truncate">
        <strong class="text-ink font-semibold shrink-0">Sumber: MAGMA Indonesia, PVMBG</strong>
        <span class="text-hairline shrink-0">|</span>
        <template v-if="store.selectedVolcano && store.trayMode !== 'closed'">
          <span class="font-mono tabular-nums text-[10.5px] text-ink truncate">
            G. {{ store.selectedVolcano.ga_nama_gapi }}
            <template v-if="store.selectedVolcano.laporan_terakhir?.noticenumber">
              · VAR #{{ store.selectedVolcano.laporan_terakhir.noticenumber }}
            </template>
          </span>
          <span class="text-hairline hidden md:inline shrink-0">|</span>
          <span
            class="font-mono tabular-nums text-[10.5px] hidden md:inline truncate"
            :class="store.isStale ? 'text-lvl3 font-semibold' : ''"
          >
            {{ freshnessLabel }}
          </span>
        </template>
        <template v-else>
          <span
            class="font-mono tabular-nums text-[10.5px] truncate"
            :class="store.isStale ? 'text-lvl3 font-semibold' : ''"
          >
            {{ freshnessLabel }}
          </span>
          <span class="text-hairline hidden xl:inline shrink-0">|</span>
          <span class="font-mono tabular-nums text-[10.5px] hidden xl:inline shrink-0">
            {{ store.stats.var || 127 }} VAR · {{ store.stats.ven || 15 }} VEN ·
            {{ store.stats.vona || 11 }} VONA
          </span>
        </template>
      </div>

      <div class="flex items-center gap-2 shrink-0 whitespace-nowrap">
        <span class="font-medium text-ink hidden sm:inline">
          Aplikasi ini bukan kanal peringatan resmi PVMBG
        </span>
        <span class="text-hairline hidden lg:inline">·</span>
        <span class="font-mono text-[10px] hidden lg:inline">
          Peta © OpenStreetMap contributors
        </span>
        <span class="text-hairline hidden sm:inline">·</span>
        <button
          type="button"
          class="font-semibold text-basalt hover:underline cursor-pointer"
          @click="store.openAboutModal()"
        >
          Info API
        </button>
      </div>
    </footer>
  </div>
</template>
