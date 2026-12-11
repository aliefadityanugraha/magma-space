<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useInformationStore } from '../store/useInformationStore'
import { levelMeta, parseSeismicEntries, radarWindSvg } from '../utils/geoHelpers'

const store = useInformationStore()
const router = useRouter()

const recCollapsed = ref(true)
const inlineHoaxMsg = ref('')

const v = computed(() => store.selectedVolcano)
const meta = computed(() => (v.value ? levelMeta(v.value.ga_status) : levelMeta(1)))
const radarMarkup = computed(() => (v.value ? radarWindSvg(v.value) : ''))

const seismicEntries = computed(() =>
  v.value ? parseSeismicEntries(v.value.laporan_terakhir?.gempa?.deskripsi) : [],
)
const totalSeismic = computed(() => seismicEntries.value.reduce((acc, s) => acc + s.count, 0))
const maxSeismic = computed(() => Math.max(1, ...seismicEntries.value.map((s) => s.count)))

const hoaxAlerts = computed(() => (v.value && v.value.hoaxAlerts ? v.value.hoaxAlerts : []))

watch(
  () => store.selectedVolcanoCode,
  () => {
    recCollapsed.value = true
    inlineHoaxMsg.value = ''
  },
)

function goEducation() {
  router.push({ name: 'education-home' })
}

function goEvacuation() {
  router.push({ name: 'evacuation' })
}

async function copyHoaxWa(alertIdx = 0) {
  if (!v.value || !hoaxAlerts.value[alertIdx]) return
  const al = hoaxAlerts.value[alertIdx]
  const msg =
    `[KLARIFIKASI HOAKS · GUNUNG ${v.value.ga_nama_gapi.toUpperCase()}]\n` +
    `${al.title}\n` +
    `No. Surat: ${al.letter_number} (${al.date})\n\n` +
    `Isu beredar: ${al.claim}\n\n` +
    `Fakta resmi PVMBG: ${al.fact}\n\n` +
    `Sumber: MAGMA Indonesia, PVMBG (Pelapor: ${al.author}).\n` +
    `Aplikasi ini bukan kanal peringatan resmi PVMBG.`

  try {
    await navigator.clipboard.writeText(msg)
    inlineHoaxMsg.value = '✓ Teks klarifikasi WA berhasil disalin.'
  } catch {
    inlineHoaxMsg.value = 'Silakan salin melalui dialog Baca Penuh.'
  }
}
</script>

<template>
  <section
    v-if="store.trayMode !== 'closed' && v"
    aria-label="Profil dan data gunung api"
    :class="[
      'absolute bottom-2.5 z-20 rounded-2xl bg-white/94 backdrop-blur-md border border-white/60 ring-1 ring-black/5 shadow-float flex flex-col overflow-hidden transition-all',
      store.leftSheetOpen
        ? 'left-2.5 right-2.5 lg:left-[312px] xl:left-[324px] lg:right-[58px]'
        : 'left-2.5 right-2.5 lg:right-[58px]',
    ]"
  >
    <!-- Row 1: Identity (Left) + Window Controls (Far Right) -->
    <div
      class="px-3.5 py-1.5 bg-paper/45 border-b border-hairline/80 flex items-center justify-between gap-2 shrink-0"
    >
      <div class="flex items-center gap-2 min-w-0 flex-wrap">
        <h2 class="text-[15px] font-extrabold text-ink tracking-tight leading-none">
          Gunung {{ v.ga_nama_gapi }}
        </h2>
        <span class="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-paper text-slatex">
          {{ v.ga_code }}
        </span>
        <span
          class="px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border"
          :style="{ background: meta.bg, color: meta.hex, borderColor: meta.border }"
        >
          {{ v.levelName }}
        </span>
        <button
          type="button"
          title="Lihat penjelasan Level I–IV"
          aria-label="Arti Level"
          class="w-6 h-6 rounded-full bg-white border border-hairline hover:border-basalt text-[10px] font-bold text-slatex hover:text-basalt flex items-center justify-center transition-colors cursor-pointer"
          @click="store.openLevelGuideModal()"
        >
          ?
        </button>
        <span class="text-[11px] text-slatex truncate hidden sm:inline tabular-nums">
          {{ v.ga_prov_gapi }} · {{ v.ga_elev_gapi.toLocaleString('id-ID') }} mdpl · sejak
          {{ v.since }}
        </span>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          title="Perluas / Ringkaskan panel gunung"
          class="h-8 px-2.5 rounded-lg border border-hairline bg-white hover:bg-paper text-[11px] font-semibold text-ink inline-flex items-center gap-1 transition-colors cursor-pointer"
          @click="store.toggleTrayExpand()"
        >
          <span>{{ store.trayMode === 'expanded' ? 'Ringkas' : 'Luas' }}</span>
          <svg
            v-if="store.trayMode === 'expanded'"
            class="w-3.5 h-3.5 text-slatex"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
          <svg
            v-else
            class="w-3.5 h-3.5 text-slatex"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="m18 15-6-6-6 6" />
          </svg>
        </button>
        <button
          type="button"
          title="Perkecil jadi bilah ringkas"
          aria-label="Perkecil panel gunung"
          class="h-8 w-8 rounded-lg border border-hairline bg-white hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          @click="store.toggleTrayMinimize()"
        >
          <svg
            v-if="store.trayMode === 'minimized'"
            class="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <rect x="4" y="4" width="16" height="16" rx="2" />
          </svg>
          <svg
            v-else
            class="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <path d="M5 12h14" />
          </svg>
        </button>
        <button
          type="button"
          title="Tutup profil gunung"
          aria-label="Tutup profil gunung"
          class="h-8 w-8 rounded-lg border border-hairline bg-white hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          @click="store.setTrayMode('closed')"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Row 2: Underline Tabs (Left) + Grouped Actions (Right) -->
    <div
      v-show="store.trayMode !== 'minimized'"
      class="px-3.5 bg-white border-b border-hairline/80 flex items-center justify-between gap-2 shrink-0"
    >
      <div class="flex items-center gap-4 text-xs font-semibold">
        <button
          type="button"
          :class="
            store.detailTab === 'info'
              ? 'py-1.5 border-b-2 border-basalt text-basalt transition-colors cursor-pointer'
              : 'py-1.5 border-b-2 border-transparent text-slatex hover:text-ink transition-colors cursor-pointer'
          "
          @click="store.detailTab = 'info'"
        >
          Info Terkini
        </button>
        <button
          type="button"
          :class="
            store.detailTab === 'learn'
              ? 'py-1.5 border-b-2 border-basalt text-basalt transition-colors cursor-pointer'
              : 'py-1.5 border-b-2 border-transparent text-slatex hover:text-ink transition-colors cursor-pointer'
          "
          @click="store.detailTab = 'learn'"
        >
          Riwayat &amp; Profil
        </button>
        <button
          type="button"
          :class="
            store.detailTab === 'hoax'
              ? 'py-1.5 border-b-2 border-basalt text-basalt transition-colors inline-flex items-center gap-1.5 cursor-pointer'
              : 'py-1.5 border-b-2 border-transparent text-slatex hover:text-ink transition-colors inline-flex items-center gap-1.5 cursor-pointer'
          "
          @click="store.detailTab = 'hoax'"
        >
          <span>Cek Hoaks</span>
          <span
            v-if="hoaxAlerts.length > 0"
            class="px-1.5 py-0.5 rounded-full font-mono text-[9px] font-bold bg-lvl4 text-white leading-none"
          >
            {{ hoaxAlerts.length }}
          </span>
        </button>
      </div>

      <!-- Desktop Action Bar (Real Router Navigation for Edukasi & Evakuasi) -->
      <div class="hidden sm:flex items-center gap-1.5 py-1">
        <button
          type="button"
          class="h-7 px-2.5 rounded-lg bg-paper hover:bg-hairline/60 text-[11px] font-semibold text-ink transition-colors cursor-pointer"
          @click="goEducation"
        >
          Edukasi ↗
        </button>
        <button
          type="button"
          class="h-7 px-2.5 rounded-lg bg-paper hover:bg-hairline/60 text-[11px] font-semibold text-ink transition-colors cursor-pointer"
          @click="goEvacuation"
        >
          Evakuasi ↗
        </button>
        <span class="w-px h-4 bg-hairline mx-0.5"></span>
        <button
          type="button"
          class="h-7 px-2.5 rounded-lg border border-hairline hover:bg-paper text-[11px] font-semibold text-ink transition-colors cursor-pointer"
          @click="store.openPrintModal(v.ga_code)"
        >
          Cetak A4
        </button>
        <button
          type="button"
          class="h-7 px-3 rounded-lg bg-basalt hover:bg-basalt-dark text-white text-[11px] font-semibold transition-colors cursor-pointer"
          @click="store.openShareModal(v.ga_code)"
        >
          Bagikan WA
        </button>
      </div>
    </div>

    <!-- Tray Scrollable 3-Column Body -->
    <div
      v-show="store.trayMode !== 'minimized'"
      :class="
        store.trayMode === 'expanded'
          ? 'h-auto max-h-[44vh] overflow-y-auto thin-scroll px-3.5 py-2.5 bg-white'
          : 'h-auto max-h-[140px] overflow-y-auto thin-scroll px-3.5 py-2 bg-white'
      "
    >
      <div class="text-xs">
        <!-- TAB 1: INFO TERKINI -->
        <div v-if="store.detailTab === 'info'" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <!-- Col 1: Radar + Wind + VONA + VEN/Hoax -->
          <div class="lg:col-span-4 space-y-2">
            <div class="flex items-center gap-3">
              <div v-html="radarMarkup"></div>
              <div class="flex-1 min-w-0 space-y-1.5">
                <div>
                  <div class="font-mono text-[10px] uppercase tracking-wide text-slatex">
                    Radius Resmi
                  </div>
                  <div
                    class="font-extrabold text-sm leading-tight tabular-nums"
                    :style="{ color: meta.hex }"
                  >
                    <span class="font-mono text-[15px]">{{ v.radiusKm }} km</span>
                    <span v-if="v.sectorNote" class="text-xs font-bold"> · {{ v.sectorNote }}</span>
                  </div>
                </div>
                <div class="grid grid-cols-2 gap-2 pt-1.5 border-t border-hairline">
                  <div>
                    <div class="text-[10px] text-slatex">Arah Angin</div>
                    <div class="font-bold text-xs text-basalt truncate mt-0.5">
                      {{ v.windDirLabel }}
                    </div>
                  </div>
                  <div>
                    <div class="text-[10px] text-slatex">Status VONA</div>
                    <div
                      :class="[
                        'font-mono font-extrabold text-xs tracking-wide mt-0.5',
                        v.has_vona ? 'text-lvl3' : 'text-slatex',
                      ]"
                    >
                      {{ v.vonaCode }}
                    </div>
                  </div>
                </div>
                <div class="text-[10.5px] text-slatex truncate">
                  {{ v.weatherShort }} · {{ v.tempShort }} · {{ v.fogShort }}
                </div>
              </div>
            </div>

            <button
              v-if="hoaxAlerts.length"
              type="button"
              class="w-full text-left p-2 rounded-lg bg-lvl4/10 border border-lvl4/25 flex items-center justify-between gap-2 hover:bg-lvl4/15 transition cursor-pointer"
              @click="store.detailTab = 'hoax'"
            >
              <div class="min-w-0">
                <div class="font-mono text-[10px] font-bold text-lvl4">
                  PERINGATAN HOAKS · {{ hoaxAlerts[0].letter_number }}
                </div>
                <div class="font-bold text-[11px] text-ink truncate">{{ hoaxAlerts[0].title }}</div>
              </div>
              <span class="text-lvl4 font-bold shrink-0 text-[11px]">Cek →</span>
            </button>

            <div
              v-if="v.ven"
              class="p-2 rounded-lg bg-paper border border-hairline flex items-center justify-between gap-2"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 font-mono text-[10px] font-bold text-lvl4">
                  <span class="w-1.5 h-1.5 rounded-full bg-lvl4"></span>LETUSAN (VEN) ·
                  {{ v.ven.time }}
                </div>
                <div class="text-[11px] text-slatex truncate mt-0.5">{{ v.ven.summary }}</div>
              </div>
              <button
                type="button"
                class="text-[10.5px] font-bold text-basalt hover:underline shrink-0 cursor-pointer"
                @click="store.detailTab = 'learn'"
              >
                Riwayat →
              </button>
            </div>

            <div
              v-if="
                v.laporan_terakhir.visual.lainnya &&
                v.laporan_terakhir.visual.lainnya.toUpperCase() !== 'NIHIL'
              "
              class="text-[11px] text-ink bg-lvl3/10 border border-lvl3/25 rounded-lg px-2.5 py-1.5"
            >
              <strong class="text-lvl3">Catatan Pos:</strong>
              {{ v.laporan_terakhir.visual.lainnya }}
            </div>
          </div>

          <!-- Col 2: Official PVMBG Recommendation (Intact, Unaltered) -->
          <div class="lg:col-span-5 lg:border-l lg:border-hairline/70 lg:pl-5 space-y-2">
            <div
              v-if="v.ga_status >= 2"
              class="rounded-lg bg-basalt-soft border border-basalt/20 px-2.5 py-1.5 text-[11px] text-ink flex items-center justify-between gap-2"
            >
              <span class="flex items-center gap-1.5 min-w-0">
                <svg
                  class="w-3.5 h-3.5 text-basalt shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 16v-4M12 8h.01" />
                </svg>
                <span class="truncate">
                  <strong>{{ meta.label }}:</strong>
                  {{
                    v.ga_status >= 3
                      ? 'Siapkan Tas Siaga & patuhi radius.'
                      : 'Jangan mendekati kawah sesuai radius.'
                  }}
                </span>
              </span>
              <button
                type="button"
                class="font-bold text-basalt hover:underline shrink-0 cursor-pointer"
                @click="goEducation"
              >
                Pelajari
              </button>
            </div>

            <div>
              <div class="flex items-center justify-between gap-2 mb-1">
                <strong class="text-ink">Rekomendasi Resmi PVMBG</strong>
                <span class="font-mono text-[10px] text-slatex truncate">
                  Teks utuh · {{ v.laporan_terakhir.dibuat_oleh }}
                </span>
              </div>
              <p
                :class="[
                  'text-ink leading-relaxed whitespace-pre-line',
                  recCollapsed ? 'line-clamp-2' : '',
                ]"
              >
                {{ v.laporan_terakhir.rekomendasi }}
              </p>
              <button
                type="button"
                class="mt-1 text-[11px] font-bold text-basalt hover:underline cursor-pointer"
                @click="recCollapsed = !recCollapsed"
              >
                {{ recCollapsed ? 'Baca teks utuh ↓' : 'Ringkas tampilan ↑' }}
              </button>
            </div>
          </div>

          <!-- Col 3: Seismic Activity Chart -->
          <div class="lg:col-span-3 lg:border-l lg:border-hairline/70 lg:pl-5 space-y-2">
            <div class="flex items-center justify-between">
              <strong class="text-ink">Kegempaan (VAR)</strong>
              <span class="font-mono tabular-nums text-[11px] font-bold text-basalt">
                {{ totalSeismic }} kejadian
              </span>
            </div>
            <div class="space-y-1.5">
              <div v-for="s in seismicEntries" :key="s.raw">
                <div class="flex items-baseline justify-between gap-2 text-[11px]">
                  <span class="font-semibold text-ink truncate">{{ s.type }}</span>
                  <span class="font-mono tabular-nums text-[13px] font-extrabold text-basalt shrink-0">
                    {{ s.count }}×
                  </span>
                </div>
                <div class="w-full h-1.5 bg-paper rounded-full overflow-hidden mt-0.5">
                  <div
                    class="h-full bg-basalt rounded-full"
                    :style="{ width: `${Math.max(8, Math.round((s.count / maxSeismic) * 100))}%` }"
                  ></div>
                </div>
                <div class="font-mono tabular-nums text-[10px] text-slatex mt-0.5 truncate">
                  {{ s.amp }} · {{ s.dur }}
                </div>
              </div>
            </div>
            <details class="pt-0.5">
              <summary class="cursor-pointer text-[10px] font-semibold text-basalt hover:underline">
                Catatan seismik asli
              </summary>
              <ul class="mt-1 space-y-1 text-[10px] text-slatex list-disc pl-4">
                <li v-for="s in seismicEntries" :key="s.raw">{{ s.raw }}</li>
              </ul>
            </details>
          </div>
        </div>

        <!-- TAB 2: RIWAYAT & PROFIL -->
        <div
          v-else-if="store.detailTab === 'learn'"
          class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          <div class="lg:col-span-4 space-y-2">
            <div class="font-bold text-ink">Profil Ketinggian &amp; Ancaman</div>
            <svg viewBox="0 0 320 82" class="w-full h-20 rounded-xl bg-paper border border-hairline">
              <path
                d="M20 70 L118 22 L140 22 L218 70 Z"
                fill="#E6E2D8"
                stroke="#9A968A"
                stroke-width="1.5"
              />
              <line x1="129" y1="22" x2="129" y2="70" stroke="#575B58" stroke-dasharray="3,2" />
              <text
                x="129"
                y="15"
                text-anchor="middle"
                font-size="9"
                font-family="JetBrains Mono"
                font-weight="700"
                fill="#181A19"
              >
                {{ v.ga_elev_gapi.toLocaleString('id-ID') }} mdpl
              </text>
              <line x1="129" y1="70" x2="258" y2="70" :stroke="meta.hex" stroke-width="2.5" />
              <circle cx="258" cy="70" r="3.5" :fill="meta.hex" />
              <text
                x="258"
                y="60"
                text-anchor="end"
                font-size="9"
                font-family="JetBrains Mono"
                font-weight="700"
                :fill="meta.hex"
              >
                Radius {{ v.radiusKm }} km
              </text>
            </svg>
            <p class="text-[11px] text-slatex leading-relaxed">{{ v.profile }}</p>
            <div class="flex flex-wrap gap-1">
              <span
                v-for="h in v.hazards"
                :key="h"
                class="px-2 py-0.5 rounded bg-paper border border-hairline text-[10.5px] font-semibold text-ink"
              >
                {{ h }}
              </span>
            </div>
          </div>

          <div class="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-4 space-y-2">
            <div class="font-bold text-ink">Riwayat Letusan &amp; Catatan Daerah</div>
            <ul class="space-y-1.5">
              <li
                v-for="h in v.eruptionHistory"
                :key="h.date + h.desc"
                class="p-2 rounded-lg bg-paper border border-hairline"
              >
                <div class="font-mono text-[9.5px] font-bold text-lvl3">{{ h.date }}</div>
                <div class="text-[11px] text-ink mt-0.5">{{ h.desc }}</div>
              </li>
            </ul>
            <div class="p-2 rounded-lg bg-basalt-soft border border-[#CBE5DD] text-[11px] text-ink leading-relaxed">
              <strong class="text-basalt">Catatan Daerah:</strong> {{ v.regionalLesson }}
            </div>
          </div>

          <div class="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-4 space-y-2">
            <div class="flex items-center justify-between">
              <strong class="text-ink">Rekam Jejak VAR</strong>
              <span class="font-mono text-[9.5px] text-slatex">Faktual · Tanpa prediksi</span>
            </div>
            <div class="divide-y divide-hairline border-y border-hairline">
              <div
                v-for="r in v.varHistory"
                :key="r.date + r.note"
                class="flex items-center justify-between gap-2 py-1.5"
              >
                <span class="font-mono text-[10px] text-slatex shrink-0">{{ r.date }}</span>
                <span class="text-[11px] text-ink truncate flex-1">{{ r.note }}</span>
                <span class="font-mono text-[10px] font-bold text-basalt">{{ r.status }}</span>
              </div>
            </div>
            <div class="text-[10.5px] text-slatex">
              <strong>Wilayah administrasi:</strong> {{ v.ga_kab_gapi }}, {{ v.ga_prov_gapi }}
            </div>
          </div>
        </div>

        <!-- TAB 3: CEK HOAKS -->
        <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <template v-if="hoaxAlerts.length > 0">
            <div class="lg:col-span-4 space-y-2">
              <div class="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-lvl4 text-white">
                    HOAKS TERVERIFIKASI
                  </span>
                  <span class="font-mono text-[9.5px] text-lvl4">{{ hoaxAlerts[0].date }}</span>
                </div>
                <div class="font-extrabold text-xs text-ink leading-snug">
                  {{ hoaxAlerts[0].title }}
                </div>
                <div class="font-mono text-[10px] text-slatex">
                  No. Surat: {{ hoaxAlerts[0].letter_number }}
                </div>
                <div class="text-[10.5px] text-slatex">
                  Pelapor: <strong class="text-ink">{{ hoaxAlerts[0].author }}</strong>
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="flex-1 h-8 rounded-lg bg-basalt hover:bg-basalt-dark text-white text-[11px] font-semibold cursor-pointer"
                  @click="copyHoaxWa(0)"
                >
                  Salin Klarifikasi WA
                </button>
                <button
                  type="button"
                  class="h-8 px-2.5 rounded-lg border border-hairline hover:bg-paper text-[11px] font-semibold text-ink cursor-pointer"
                  @click="store.openPressModal(v.ga_code, 0)"
                >
                  Baca Penuh
                </button>
              </div>
              <div class="text-[11px] font-semibold text-basalt min-h-[16px]">
                {{ inlineHoaxMsg }}
              </div>
            </div>

            <div class="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-4 space-y-1.5">
              <div class="font-mono text-[10px] font-bold text-lvl4 uppercase">
                ✕ Isu / Klaim Beredar
              </div>
              <div class="p-3 rounded-xl bg-paper border border-hairline text-xs text-ink leading-relaxed">
                {{ hoaxAlerts[0].claim }}
              </div>
            </div>

            <div class="lg:col-span-4 lg:border-l lg:border-hairline lg:pl-4 space-y-1.5">
              <div class="font-mono text-[10px] font-bold text-basalt uppercase">
                ✓ Fakta Resmi PVMBG
              </div>
              <div
                class="p-3 rounded-xl bg-basalt-soft border border-[#CBE5DD] text-xs text-ink leading-relaxed"
              >
                {{ hoaxAlerts[0].fact }}
              </div>
            </div>
          </template>

          <template v-else>
            <div class="lg:col-span-5 p-3 rounded-xl bg-paper border border-hairline space-y-1.5">
              <div class="font-mono text-[10px] font-bold text-basalt">
                STATUS KLARIFIKASI HOAKS · /press-release
              </div>
              <div class="font-bold text-xs text-ink">
                Belum ada rilis klarifikasi hoaks khusus untuk Gunung {{ v.ga_nama_gapi }} saat ini.
              </div>
              <p class="text-[11px] text-slatex leading-relaxed">
                Jika menerima pesan berantai atau video erupsi tanpa tanggal jelas di grup WhatsApp,
                cocokkan langsung dengan patokan fakta resmi di sebelah kanan.
              </p>
            </div>
            <div class="lg:col-span-7 lg:border-l lg:border-hairline lg:pl-4 space-y-2">
              <div class="font-bold text-ink">
                Patokan Fakta Resmi Terkini (VAR #{{ v.laporan_terakhir.noticenumber }})
              </div>
              <div class="grid grid-cols-3 gap-2 text-[11px]">
                <div class="p-2 rounded-lg bg-paper border border-hairline">
                  <span class="text-slatex block text-[9.5px]">Tingkat Aktivitas</span>
                  <strong :style="{ color: meta.hex }">{{ v.levelName }}</strong>
                </div>
                <div class="p-2 rounded-lg bg-paper border border-hairline">
                  <span class="text-slatex block text-[9.5px]">Radius Resmi</span>
                  <strong class="text-ink">{{ v.radiusKm }} km puncak</strong>
                </div>
                <div class="p-2 rounded-lg bg-paper border border-hairline">
                  <span class="text-slatex block text-[9.5px]">Arah Angin</span>
                  <strong class="text-basalt">{{ v.windDirLabel }}</strong>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="text-[11px] text-slatex">Lihat contoh peringatan hoaks aktif:</span>
                <button
                  type="button"
                  class="text-[11px] font-bold text-lvl4 hover:underline cursor-pointer"
                  @click="store.selectVolcano('KRA', true, 'hoax')"
                >
                  Buka G. Anak Krakatau →
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Mobile Action Bar -->
      <div class="sm:hidden grid grid-cols-2 gap-1.5 pt-3 mt-3 border-t border-hairline">
        <button
          type="button"
          class="py-1.5 rounded-lg bg-basalt text-white text-xs font-semibold"
          @click="store.openShareModal(v.ga_code)"
        >
          Bagikan WA
        </button>
        <button
          type="button"
          class="py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink"
          @click="store.openPrintModal(v.ga_code)"
        >
          Cetak A4
        </button>
        <button
          type="button"
          class="py-1.5 rounded-lg bg-paper text-xs font-semibold text-ink"
          @click="goEducation"
        >
          Edukasi ↗
        </button>
        <button
          type="button"
          class="py-1.5 rounded-lg bg-paper text-xs font-semibold text-ink"
          @click="goEvacuation"
        >
          Evakuasi ↗
        </button>
      </div>
    </div>
  </section>
</template>
