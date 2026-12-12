<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useInformationStore } from '@/features/information/store/useInformationStore'
import { searchLocationId } from '@/shared/api/modules/nominatimApi'

const route = useRoute()
const router = useRouter()
const store = useInformationStore()

const searchQuery = ref('')
const showDropdown = ref(false)
const searchWrapRef = ref(null)
const nomResults = ref([])
const nomLoading = ref(false)
let nomTimer = null
let nomSeq = 0

async function runHeaderNominatim(q) {
  const clean = q.trim()
  if (clean.length < 3) {
    nomResults.value = []
    nomLoading.value = false
    return
  }
  const reqId = ++nomSeq
  nomLoading.value = true
  const list = await searchLocationId(clean)
  if (reqId !== nomSeq) return
  nomResults.value = list
  nomLoading.value = false
}

function onSearchInput() {
  const clean = searchQuery.value.trim()
  showDropdown.value = !!clean
  if (nomTimer) clearTimeout(nomTimer)
  if (clean.length < 3) {
    nomResults.value = []
    nomLoading.value = false
    return
  }
  nomLoading.value = true
  nomTimer = setTimeout(() => {
    runHeaderNominatim(clean)
  }, 600)
}

function onSearchEnter() {
  const clean = searchQuery.value.trim()
  if (clean.length < 3) return
  if (nomTimer) clearTimeout(nomTimer)
  showDropdown.value = true
  runHeaderNominatim(clean)
}

const searchMatches = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return { areas: [], volcanoes: [] }
  return {
    areas: store.areas.filter(
      (a) => a.name.toLowerCase().includes(q) || a.regency.toLowerCase().includes(q),
    ),
    volcanoes: store.volcanoes.filter(
      (v) => v.ga_nama_gapi.toLowerCase().includes(q) || v.ga_kab_gapi.toLowerCase().includes(q),
    ),
  }
})

async function ensureInformationRoute() {
  if (route.name !== 'information') {
    await router.push({ name: 'information' })
  }
}

async function pickArea(a) {
  showDropdown.value = false
  await ensureInformationRoute()
  store.setPanelTab('desa')
  store.selectArea(a.id, true)
}

async function pickVolcano(v) {
  showDropdown.value = false
  await ensureInformationRoute()
  store.selectVolcano(v.ga_code, true)
}

async function pickNominatim(item) {
  showDropdown.value = false
  searchQuery.value = item.name
  await ensureInformationRoute()
  await store.selectSearchLocation(item)
}

function goHome() {
  router.push({ name: 'information' })
}

function goEducation() {
  router.push({ name: 'education-home' })
}

function goEvacuation() {
  router.push({ name: 'evacuation' })
}

function onDocClick(e) {
  if (searchWrapRef.value && !searchWrapRef.value.contains(e.target)) {
    showDropdown.value = false
  }
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  if (nomTimer) clearTimeout(nomTimer)
})
</script>

<template>
  <header
    class="h-14 shrink-0 z-40 bg-white/95 backdrop-blur-md border-b border-black/5 px-3.5 sm:px-5 flex items-center justify-between gap-3 font-sans text-ink"
  >
    <!-- Brand Identity (No Agency Logos) -->
    <button
      type="button"
      class="flex items-center gap-2.5 shrink-0 text-left cursor-pointer group"
      @click="goHome"
    >
      <div
        class="w-9 h-9 rounded-xl bg-basalt group-hover:bg-basalt-dark flex items-center justify-center text-white shadow-xs transition-colors"
      >
        <svg
          class="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" />
          <circle cx="12" cy="11" r="2.2" />
          <path d="M4 21h16" stroke-opacity="0.6" />
        </svg>
      </div>
      <div class="leading-tight">
        <span class="font-extrabold text-[15px] tracking-tight text-ink block">Peta Siaga</span>
        <span class="font-mono text-[10px] tracking-wide text-slatex hidden sm:block">
          INFO GEOLOGI INDONESIA
        </span>
      </div>
    </button>

    <!-- Unified Quick Search (Gunung / Desa / Kabupaten) -->
    <div ref="searchWrapRef" class="relative flex-1 max-w-md hidden md:block">
      <svg
        class="w-4 h-4 text-slatex absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
      >
        <circle cx="11" cy="11" r="8"></circle>
        <path d="m21 21-4.3-4.3"></path>
      </svg>
      <input
        v-model="searchQuery"
        type="text"
        placeholder="Cari gunung, desa, atau kabupaten..."
        autocomplete="off"
        class="w-full h-9 pl-9 pr-3.5 text-xs bg-paper/90 border border-hairline/80 rounded-xl focus:outline-none focus:border-basalt focus:bg-white focus:ring-2 focus:ring-basalt/15 transition-all"
        @input="onSearchInput"
        @focus="showDropdown = !!searchQuery.trim()"
        @keydown.enter.prevent="onSearchEnter"
      />
      <div
        v-if="showDropdown"
        class="absolute left-0 right-0 top-11 bg-white border border-black/5 rounded-2xl shadow-float overflow-hidden z-50 max-h-72 overflow-y-auto thin-scroll"
      >
        <template
          v-if="searchMatches.areas.length || searchMatches.volcanoes.length || nomResults.length"
        >
          <button
            v-for="a in searchMatches.areas"
            :key="'nav-a-' + a.id"
            type="button"
            class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs cursor-pointer"
            @click="pickArea(a)"
          >
            <div class="min-w-0 pr-2">
              <strong class="text-ink block truncate">{{ a.name }}</strong>
              <div class="text-[11px] text-slatex truncate">{{ a.regency }}</div>
            </div>
            <span class="font-mono text-[10px] font-bold text-basalt shrink-0">DESA</span>
          </button>
          <button
            v-for="item in nomResults"
            :key="'nav-n-' + item.id"
            type="button"
            class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs cursor-pointer"
            @click="pickNominatim(item)"
          >
            <div class="min-w-0 pr-2">
              <strong class="text-ink block truncate">{{ item.name }}</strong>
              <div class="text-[11px] text-slatex truncate">{{ item.regency }}</div>
            </div>
            <span class="font-mono text-[10px] font-bold text-slatex shrink-0">WILAYAH</span>
          </button>
          <button
            v-for="v in searchMatches.volcanoes"
            :key="'nav-v-' + v.ga_code"
            type="button"
            class="w-full text-left px-3 py-2 hover:bg-paper border-b border-hairline flex items-center justify-between text-xs cursor-pointer"
            @click="pickVolcano(v)"
          >
            <div class="min-w-0 pr-2">
              <strong class="text-ink block truncate">Gunung {{ v.ga_nama_gapi }}</strong>
              <div class="text-[11px] text-slatex truncate">{{ v.ga_prov_gapi }}</div>
            </div>
            <span class="font-mono text-[10px] font-bold text-lvl3 shrink-0"
              >L{{ v.ga_status }}</span
            >
          </button>
        </template>
        <div v-if="nomLoading" class="px-3 py-2 text-[11px] text-basalt font-medium bg-paper/60">
          Mencari wilayah...
        </div>
        <div
          v-else-if="
            !searchMatches.areas.length && !searchMatches.volcanoes.length && !nomResults.length
          "
          class="p-3 text-xs text-slatex"
        >
          Tidak ditemukan "{{ searchQuery.trim() }}".
        </div>
      </div>
    </div>

    <!-- Right Controls: Companion Routes + Lokasi Saya + Info/Darurat -->
    <div class="flex items-center gap-1.5 shrink-0">
      <nav class="hidden lg:flex items-center gap-1 mr-1 text-xs font-semibold text-slatex">
        <button
          v-if="route.name !== 'information'"
          type="button"
          class="px-2.5 py-1.5 rounded-lg hover:bg-paper hover:text-ink transition-colors cursor-pointer"
          @click="goHome"
        >
          ← Peta Utama
        </button>
        <button
          type="button"
          :class="
            route.meta?.pillar === 'education'
              ? 'px-2.5 py-1.5 rounded-lg bg-basalt-soft text-basalt transition-colors cursor-pointer'
              : 'px-2.5 py-1.5 rounded-lg hover:bg-paper hover:text-ink transition-colors cursor-pointer'
          "
          @click="goEducation"
        >
          Edukasi ↗
        </button>
        <button
          type="button"
          :class="
            route.meta?.pillar === 'evacuation'
              ? 'px-2.5 py-1.5 rounded-lg bg-basalt-soft text-basalt transition-colors cursor-pointer'
              : 'px-2.5 py-1.5 rounded-lg hover:bg-paper hover:text-ink transition-colors cursor-pointer'
          "
          @click="goEvacuation"
        >
          Evakuasi ↗
        </button>
      </nav>
      <button
        type="button"
        title="Kontak Darurat & Sumber Data"
        aria-label="Kontak Darurat dan Sumber Data"
        class="w-9 h-9 rounded-lg border border-hairline hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
        @click="store.openAboutModal()"
      >
        <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4M12 8h.01" />
        </svg>
      </button>
    </div>
  </header>
</template>
