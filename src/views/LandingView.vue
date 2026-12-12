<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import EduIcon from '@/features/education/components/EduIcon.vue'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'
import volcanoVarSnapshot from '@/features/education/data/volcanoVarSnapshot.json'
import multiHazardSnapshot from '@/features/education/data/multiHazardSnapshot.json'
import { mapVarReportTo3DState } from '@/features/education/three/mappers/volcanoVarMapper'
import { mapLandslideTo3DState } from '@/features/education/three/mappers/landslideMapper'
import { mapEarthquakeTo3DState } from '@/features/education/three/mappers/earthquakeMapper'

const { canInstall, isIosSafari, isStandalone, promptInstall } = usePwaOfflineSync()

/**
 * Membaca data cache browser lokal tanpa memicu network request API baru.
 */
function readCachedArray(storageKey, fallback) {
  try {
    const raw = window?.localStorage?.getItem(storageKey)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed?.data) && parsed.data.length) return parsed.data
    }
  } catch {
    // Abaikan error storage/private mode
  }
  return Array.isArray(fallback) ? fallback : []
}

const volcanoSummary = computed(() => {
  const list = readCachedArray('geopulse_magma_var_cache_v1', volcanoVarSnapshot)
  const parsed = list.map((item) => mapVarReportTo3DState(item))
  const siagaCount = parsed.filter((v) => v.statusLevel >= 3).length
  const waspadaCount = parsed.filter((v) => v.statusLevel === 2).length
  const topVolcano = parsed.find((v) => v.statusLevel >= 3) || parsed[0]
  return {
    siagaCount,
    waspadaCount,
    highlightName: topVolcano ? `G. ${topVolcano.name}` : 'Gunung Api Indonesia',
  }
})

const latestLandslide = computed(() => {
  const list = readCachedArray(
    'geopulse_magma_landslide_cache_v1',
    multiHazardSnapshot?.groundMovement,
  )
  const item = list[0]
  return mapLandslideTo3DState(item, null)
})

const latestEarthquake = computed(() => {
  const list = readCachedArray(
    'geopulse_magma_earthquake_cache_v1',
    multiHazardSnapshot?.earthquakeTsunami,
  )
  const item = list[0]
  return mapEarthquakeTo3DState(item)
})

const PILLARS = [
  {
    to: '/informasi',
    icon: 'map',
    iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    title: 'Peta Informasi Geologi',
    desc: 'Pemantauan sebaran status gunung api, titik gempa, dan zona kerentanan secara interaktif.',
    cta: 'Buka Peta',
  },
  {
    to: '/edukasi/simulasi',
    icon: 'volcano',
    iconBg: 'bg-orange-50 text-orange-700 border-orange-200/80',
    title: 'Simulasi Bencana 3D',
    desc: 'Visualisasi 3D kondisi gunung api, gerakan tanah, dan gempa-tsunami berbasis laporan berkala PVMBG.',
    cta: 'Jalankan Simulasi',
  },
  {
    to: '/edukasi/glosarium',
    icon: 'menu_book',
    iconBg: 'bg-sky-50 text-sky-700 border-sky-200/80',
    title: 'Glosarium Geologi 3D',
    desc: 'Eksplorasi diorama 3D 12 fenomena geologi dan kamus 180 istilah kebencanaan.',
    cta: 'Jelajahi Glosarium',
  },
  {
    to: '/edukasi/tas-siaga',
    icon: 'backpack',
    iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    title: 'Tas Siaga Bencana 3D',
    desc: 'Panduan interaktif 3D penataan 11 perlengkapan darurat standar BPBD lengkap dengan checklist pribadi.',
    cta: 'Siapkan Tas',
  },
]
</script>

<template>
  <div class="w-full space-y-10 pb-6 text-slate-900 sm:space-y-12">
    <!-- 1. HERO SECTION -->
    <section
      class="relative overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-10 shadow-xs sm:px-10 sm:py-14 lg:px-14"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-sky-100/70 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-emerald-100/60 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative max-w-3xl">
        <span
          class="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
        >
          <EduIcon name="public" class="text-[15px]" />
          <span>Sistem Informasi &amp; Edukasi Kebencanaan Geologi Indonesia</span>
        </span>

        <h1
          class="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[42px] lg:leading-[1.15]"
        >
          Pantau Aktivitas Geologi &amp; Siapkan Mitigasi Bencana Lebih Dini.
        </h1>

        <p class="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
          Visualisasi data resmi PVMBG / MAGMA Indonesia secara interaktif—mulai dari pemantauan
          gunung api, gerakan tanah, gempa bumi, hingga simulasi 3D kesiapsiagaan warga.
        </p>

        <div class="mt-7 flex flex-wrap items-center gap-3">
          <RouterLink
            to="/informasi"
            class="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-800"
          >
            <EduIcon name="map" class="text-[19px]" />
            <span>Buka Peta Informasi</span>
          </RouterLink>

          <RouterLink
            to="/edukasi/simulasi"
            class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50"
          >
            <EduIcon name="volcano" class="text-[19px] text-orange-600" />
            <span>Coba Simulasi 3D</span>
          </RouterLink>

          <button
            v-if="(canInstall || isIosSafari) && !isStandalone"
            type="button"
            class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 transition hover:bg-emerald-100"
            @click="promptInstall"
          >
            <EduIcon name="install_mobile" class="text-[19px]" />
            <span>Pasang Aplikasi</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 2. RINGKASAN STATUS GEOLOGI TERKINI (CACHE-BASED HIGHLIGHT BAR) -->
    <section aria-label="Ringkasan Status Geologi Terkini">
      <div class="mb-3.5 flex items-center justify-between gap-2">
        <h2 class="text-sm font-bold tracking-tight text-slate-800 sm:text-base">
          Ringkasan Status Geologi Terkini
        </h2>
        <span class="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
          <EduIcon name="database" class="text-[14px]" />
          <span>Data Cache PVMBG / MAGMA</span>
        </span>
      </div>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-3">
        <!-- Kartu 1: Gunung Api Aktif -->
        <RouterLink
          to="/informasi"
          class="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-orange-300 hover:shadow-md"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-semibold text-slate-500">Gunung Api Aktif</p>
              <p class="mt-1.5 text-lg font-extrabold text-slate-900">
                {{ volcanoSummary.siagaCount }} Siaga · {{ volcanoSummary.waspadaCount }} Waspada
              </p>
            </div>
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-200/80 bg-orange-50 text-orange-600"
            >
              <EduIcon name="volcano" class="text-[20px]" />
            </span>
          </div>
          <div class="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span class="truncate">Sorotan: {{ volcanoSummary.highlightName }}</span>
            <span class="inline-flex items-center gap-0.5 font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
              Peta
              <EduIcon name="arrow_forward" class="text-[14px]" />
            </span>
          </div>
        </RouterLink>

        <!-- Kartu 2: Gerakan Tanah -->
        <RouterLink
          to="/edukasi/simulasi"
          class="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-amber-300 hover:shadow-md"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-slate-500">Gerakan Tanah Terbaru</p>
              <p class="mt-1.5 truncate text-base font-extrabold text-slate-900">
                {{ latestLandslide.shortTitle }}
              </p>
              <p class="mt-0.5 truncate text-xs text-slate-500">{{ latestLandslide.location }}</p>
            </div>
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/80 bg-amber-50 text-amber-600"
            >
              <EduIcon name="landslide" class="text-[20px]" />
            </span>
          </div>
          <div class="mt-3 flex items-center justify-between text-xs">
            <span
              class="rounded-full border px-2 py-0.5 text-[10px] font-bold"
              :class="latestLandslide.badgeClass"
            >
              {{ latestLandslide.vulnerabilityLabel }}
            </span>
            <span class="inline-flex items-center gap-0.5 font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
              Simulasi
              <EduIcon name="arrow_forward" class="text-[14px]" />
            </span>
          </div>
        </RouterLink>

        <!-- Kartu 3: Gempa Bumi -->
        <RouterLink
          to="/edukasi/simulasi"
          class="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-sky-300 hover:shadow-md"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-slate-500">Kajian Gempa Bumi Terbaru</p>
              <p class="mt-1.5 truncate text-base font-extrabold text-slate-900">
                M {{ latestEarthquake.magnitude }} · {{ latestEarthquake.location }}
              </p>
              <p class="mt-0.5 truncate text-xs text-slate-500">
                Kedalaman {{ latestEarthquake.depthKm }} km ({{ latestEarthquake.depthCategory }})
              </p>
            </div>
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-200/80 bg-sky-50 text-sky-600"
            >
              <EduIcon name="tsunami" class="text-[20px]" />
            </span>
          </div>
          <div class="mt-3 flex items-center justify-between text-xs">
            <span
              class="rounded-full border px-2 py-0.5 text-[10px] font-bold"
              :class="
                latestEarthquake.isTsunami
                  ? 'border-red-300 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              "
            >
              {{ latestEarthquake.tsunamiStatusLabel }}
            </span>
            <span class="inline-flex items-center gap-0.5 font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
              Simulasi
              <EduIcon name="arrow_forward" class="text-[14px]" />
            </span>
          </div>
        </RouterLink>
      </div>
    </section>

    <!-- 3. KARTU FITUR UTAMA (4 PILAR) -->
    <section aria-label="Fitur Utama Platform">
      <div class="mb-4">
        <h2 class="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
          4 Pilar Informasi &amp; Kesiapsiagaan
        </h2>
        <p class="mt-1 text-xs text-slate-500 sm:text-sm">
          Akses cepat pemantauan resmi hingga simulasi 3D edukatif dalam satu platform.
        </p>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <RouterLink
          v-for="pillar in PILLARS"
          :key="pillar.to"
          :to="pillar.to"
          class="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-sky-300 hover:shadow-md"
        >
          <div>
            <span
              class="inline-flex h-11 w-11 items-center justify-center rounded-xl border"
              :class="pillar.iconBg"
            >
              <EduIcon :name="pillar.icon" class="text-[22px]" />
            </span>
            <h3 class="mt-4 text-sm font-bold text-slate-900 sm:text-base">
              {{ pillar.title }}
            </h3>
            <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
              {{ pillar.desc }}
            </p>
          </div>

          <div
            class="mt-5 inline-flex items-center gap-1 text-xs font-bold text-sky-700 transition group-hover:gap-1.5"
          >
            <span>{{ pillar.cta }}</span>
            <EduIcon name="arrow_forward" class="text-[15px]" />
          </div>
        </RouterLink>
      </div>
      <!-- Pintasan Video & Artikel Edukasi -->
      <RouterLink
        to="/edukasi/materi"
        class="group mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-emerald-300 hover:shadow-md sm:flex-row sm:items-center"
      >
        <div class="flex items-start gap-3.5 sm:items-center">
          <span
            class="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-teal-200/80 bg-teal-50 text-teal-700"
          >
            <EduIcon name="video_library" class="text-[22px]" />
          </span>
          <div>
            <h3 class="text-sm font-bold text-slate-900 sm:text-base">
              Video &amp; Artikel Edukasi Mitigasi (Offline-Ready)
            </h3>
            <p class="mt-0.5 text-xs leading-relaxed text-slate-600">
              Tonton video panduan evakuasi resmi PVMBG/BNPB dan baca ringkasan kajian kebencanaan
              kapan saja tanpa internet.
            </p>
          </div>
        </div>
        <span
          class="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-700 transition group-hover:gap-1.5"
        >
          <span>Buka Materi</span>
          <EduIcon name="arrow_forward" class="text-[16px]" />
        </span>
      </RouterLink>
    </section>

    <!-- 4. FOOTER MINIMALIS -->
    <footer
      class="flex flex-col items-start justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center"
    >
      <div>
        <p class="font-semibold text-slate-700">
          Sumber Data Resmi: PVMBG / MAGMA Indonesia (Kementerian ESDM)
        </p>
        <p class="mt-0.5 text-[11px] text-slate-400">
          Platform informasi kebencanaan geologi &amp; edukasi kesiapsiagaan warga.
        </p>
      </div>

      <nav class="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-semibold text-slate-600">
        <RouterLink to="/informasi" class="hover:text-emerald-700">Peta Informasi</RouterLink>
        <RouterLink to="/edukasi/simulasi" class="hover:text-emerald-700">Simulasi 3D</RouterLink>
        <RouterLink to="/edukasi/glosarium" class="hover:text-emerald-700">Glosarium 3D</RouterLink>
        <RouterLink to="/edukasi/tas-siaga" class="hover:text-emerald-700">Tas Siaga</RouterLink>
        <RouterLink to="/edukasi/materi" class="hover:text-emerald-700">Video &amp; Artikel</RouterLink>
        <RouterLink to="/evakuasi" class="hover:text-emerald-700">Evakuasi</RouterLink>
      </nav>
    </footer>
  </div>
</template>
