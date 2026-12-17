<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import EduIcon from '../EduIcon.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  mode: { type: String, default: 'volcano' }, // 'volcano' | 'landslide' | 'earthquake'
  volcanoState: { type: Object, required: true },
  landslideState: { type: Object, default: () => ({}) },
  earthquakeState: { type: Object, default: () => ({}) },
  updatedWibLabel: { type: String, default: '—' },
  isFallbackData: { type: Boolean, default: false },
})

const emit = defineEmits(['close', 'open-photo'])

const drawerRef = ref(null)
const backBtnRef = ref(null)
let previouslyFocusedEl = null

const rawVisualText = computed(() => {
  const parts = [props.volcanoState?.visualText, props.volcanoState?.visualExtra]
    .map((s) => String(s || '').trim())
    .filter(Boolean)
  return parts.join('\n\n')
})
const rawKlimatoText = computed(() => String(props.volcanoState?.klimatoText || '').trim())
const gempaLines = computed(() =>
  Array.isArray(props.volcanoState?.gempaLines)
    ? props.volcanoState.gempaLines.map((l) => String(l || '').trim()).filter(Boolean)
    : [],
)
const rawRekomendasiText = computed(() => String(props.volcanoState?.rekomendasiRaw || '').trim())

const headerTitle = computed(() => {
  if (props.mode === 'landslide') return 'Laporan Gerakan Tanah Resmi'
  if (props.mode === 'earthquake') return 'Analisis Geologi Resmi'
  return `Laporan VAR Resmi · ${props.volcanoState?.name || 'Gunung Api'}`
})

const headerMeta = computed(() => {
  if (props.mode === 'landslide') {
    const ls = props.landslideState || {}
    return [ls.location, ls.datetimeLabel].filter(Boolean).join(' · ')
  }
  if (props.mode === 'earthquake') {
    const eq = props.earthquakeState || {}
    return [eq.location, eq.datetimeLabel].filter(Boolean).join(' · ')
  }
  const v = props.volcanoState || {}
  const notice = v.noticeNumber ? `VAR #${v.noticeNumber}` : ''
  return [notice, v.reportDate].filter(Boolean).join(' · ') || '—'
})

function getFocusableElements() {
  if (!drawerRef.value) return []
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',')
  return Array.from(drawerRef.value.querySelectorAll(selector)).filter(
    (el) => el.offsetParent !== null,
  )
}

function handleKeydown(e) {
  if (!props.open) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    emit('close')
    return
  }
  if (e.key === 'Tab') {
    const focusables = getFocusableElements()
    if (!focusables.length) return
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    if (e.shiftKey) {
      if (document.activeElement === first || !drawerRef.value?.contains(document.activeElement)) {
        e.preventDefault()
        last.focus()
      }
    } else if (
      document.activeElement === last ||
      !drawerRef.value?.contains(document.activeElement)
    ) {
      e.preventDefault()
      first.focus()
    }
  }
}

watch(
  () => props.open,
  async (isOpen, wasOpen) => {
    if (isOpen && !wasOpen) {
      previouslyFocusedEl =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      window.addEventListener('keydown', handleKeydown, true)
      await nextTick()
      if (backBtnRef.value) backBtnRef.value.focus()
      else drawerRef.value?.focus()
    } else if (!isOpen && wasOpen) {
      window.removeEventListener('keydown', handleKeydown, true)
      await nextTick()
      if (previouslyFocusedEl && document.contains(previouslyFocusedEl)) {
        previouslyFocusedEl.focus()
      }
      previouslyFocusedEl = null
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown, true)
})
</script>

<template>
  <Transition name="rincian-drawer">
    <div
      v-if="open"
      class="fixed inset-0 z-[60] flex justify-end md:pointer-events-none md:absolute md:inset-auto md:top-[88px] md:right-4 md:bottom-4 md:z-40"
    >
      <div
        class="fixed inset-0 bg-slate-900/40 backdrop-blur-xs md:hidden"
        aria-hidden="true"
        @click="emit('close')"
      ></div>

      <aside
        ref="drawerRef"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rincian-drawer-title"
        tabindex="-1"
        class="pointer-events-auto relative z-10 flex h-full max-h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl outline-none md:max-h-full md:w-[340px] md:max-w-[340px] md:rounded-2xl md:border md:border-slate-200/95"
      >
        <!-- Header Sticky -->
        <div
          class="sticky top-0 z-10 shrink-0 border-b border-slate-200 bg-white px-4 pt-[max(0.875rem,env(safe-area-inset-top,0px))] pb-3 md:pt-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <button
              ref="backBtnRef"
              type="button"
              class="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 transition hover:border-[#FEBC2C]/60 hover:bg-[#FEF9E7] hover:text-[#92400E] focus-visible:outline-2 focus-visible:outline-[#FEBC2C]"
              @click="emit('close')"
            >
              <EduIcon name="arrow_back" class="text-[16px]" />
              <span>Kembali</span>
            </button>

            <button
              type="button"
              aria-label="Tutup laporan lengkap"
              title="Tutup (Esc)"
              class="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#FEBC2C]"
              @click="emit('close')"
            >
              <EduIcon name="close" class="text-[18px]" />
            </button>
          </div>

          <div class="mt-2.5">
            <h2
              id="rincian-drawer-title"
              class="text-[15px] font-extrabold leading-snug text-slate-900"
            >
              {{ headerTitle }}
            </h2>
            <p class="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
              {{ headerMeta }}
            </p>
          </div>
        </div>

        <!-- Body Scrollable -->
        <div class="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
          <!-- 1 Banner Tipis Tunggal -->
          <div
            class="rounded-lg border border-[#FEBC2C]/40 bg-[#FEF9E7] px-3 py-2 text-[11px] font-semibold text-[#92400E]"
          >
            Teks resmi PVMBG — ditampilkan utuh tanpa perubahan.
          </div>

          <!-- ==================== MODE 1: LAPORAN VAR GUNUNG API ==================== -->
          <template v-if="mode === 'volcano'">
            <section aria-label="Rekomendasi Resmi PVMBG" class="space-y-1.5">
              <h3 class="text-xs font-bold text-slate-900">Rekomendasi Resmi</h3>
              <div class="rounded-r-xl border-l-[3px] border-[#FEBC2C] bg-slate-50 px-3 py-2.5">
                <p class="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-800">
                  {{ rawRekomendasiText || 'Tidak tersedia di laporan' }}
                </p>
              </div>
            </section>

            <section aria-label="Pengamatan Visual Resmi PVMBG" class="space-y-1.5">
              <h3 class="text-xs font-bold text-slate-900">Visual</h3>
              <div class="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p class="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-800">
                  {{ rawVisualText || 'Tidak tersedia di laporan' }}
                </p>
              </div>
            </section>

            <section aria-label="Klimatologi Resmi PVMBG" class="space-y-1.5">
              <h3 class="text-xs font-bold text-slate-900">Klimatologi</h3>
              <div class="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p class="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-800">
                  {{ rawKlimatoText || 'Tidak tersedia di laporan' }}
                </p>
              </div>
            </section>

            <section aria-label="Kegempaan Resmi PVMBG" class="space-y-1.5">
              <h3 class="text-xs font-bold text-slate-900">Kegempaan</h3>
              <div class="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <ul
                  v-if="gempaLines.length"
                  class="list-disc space-y-1.5 pl-4 text-[12px] leading-relaxed text-slate-800"
                >
                  <li v-for="(line, idx) in gempaLines" :key="`rg-${idx}`">{{ line }}</li>
                </ul>
                <p v-else class="text-[12px] text-slate-600">Tidak tersedia di laporan</p>
              </div>
            </section>

            <p v-if="volcanoState.author" class="text-[11px] text-slate-500">
              Pelapor Pos: <strong class="text-slate-700">{{ volcanoState.author }}</strong>
            </p>
          </template>

          <!-- ==================== MODE 2: GEMPA BUMI & TSUNAMI ==================== -->
          <template v-else-if="mode === 'earthquake'">
            <div
              class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold tabular-nums text-slate-800"
            >
              <span>M {{ earthquakeState.magnitude }}</span>
              <span class="text-slate-300">·</span>
              <span>Kedalaman {{ earthquakeState.depthKm }} km</span>
              <span class="text-slate-300">·</span>
              <span class="font-mono"
                >{{ Number(earthquakeState.latitude || 0).toFixed(2) }},
                {{ Number(earthquakeState.longitude || 0).toFixed(2) }}</span
              >
              <span class="text-slate-300">·</span>
              <span>{{ earthquakeState.tsunamiStatusLabel }}</span>
            </div>

            <button
              v-if="earthquakeState.thumbnailUrl"
              type="button"
              class="group relative w-full cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left"
              @click="
                emit('open-photo', {
                  url: earthquakeState.thumbnailUrl,
                  caption: earthquakeState.title,
                })
              "
            >
              <img
                :src="earthquakeState.thumbnailUrl"
                :alt="earthquakeState.title"
                referrerpolicy="no-referrer"
                class="max-h-44 w-full object-cover"
              />
              <span
                class="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10.5px] font-semibold text-white opacity-90 transition group-hover:opacity-100"
              >
                <EduIcon name="zoom_in" class="text-[14px]" />
                <span>Perbesar</span>
              </span>
            </button>

            <section aria-label="Analisis Geologi / Tanggapan PVMBG" class="space-y-1.5">
              <h3 class="text-xs font-bold text-slate-900">Analisis Geologi / Tanggapan PVMBG</h3>
              <div class="rounded-r-xl border-l-[3px] border-[#FEBC2C] bg-slate-50 px-3 py-2.5">
                <p class="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-800">
                  {{
                    earthquakeState.deskripsi ||
                    'Analisis geologi lengkap belum tersedia untuk kejadian ini.'
                  }}
                </p>
              </div>
            </section>

            <section
              v-if="earthquakeState.recommendationsList?.length"
              aria-label="Rekomendasi PVMBG"
              class="space-y-1.5"
            >
              <h3 class="text-xs font-bold text-slate-900">Rekomendasi Resmi</h3>
              <ol
                class="list-decimal space-y-1.5 rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-7 text-[12px] leading-relaxed text-slate-800"
              >
                <li v-for="(rec, idx) in earthquakeState.recommendationsList" :key="`eq-r-${idx}`">
                  {{ rec }}
                </li>
              </ol>
            </section>
          </template>

          <!-- ==================== MODE 3: GERAKAN TANAH ==================== -->
          <template v-else>
            <button
              v-if="landslideState.thumbnailUrl"
              type="button"
              class="group relative w-full cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left"
              @click="
                emit('open-photo', {
                  url: landslideState.thumbnailUrl,
                  caption: landslideState.title,
                })
              "
            >
              <img
                :src="landslideState.thumbnailUrl"
                :alt="landslideState.title"
                referrerpolicy="no-referrer"
                class="max-h-44 w-full object-cover"
              />
              <span
                class="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10.5px] font-semibold text-white opacity-90 transition group-hover:opacity-100"
              >
                <EduIcon name="zoom_in" class="text-[14px]" />
                <span>Perbesar</span>
              </span>
            </button>

            <section aria-label="Judul dan Kondisi Daerah" class="space-y-1.5">
              <h3 class="text-xs font-bold text-slate-900">Kondisi Daerah &amp; Kronologi</h3>
              <div class="rounded-r-xl border-l-[3px] border-[#FEBC2C] bg-slate-50 px-3 py-2.5">
                <p class="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-800">
                  {{
                    landslideState.deskripsi || 'Keterangan kronologi belum tersedia di laporan.'
                  }}
                </p>
              </div>
            </section>

            <section
              v-if="landslideState.kerentananText"
              aria-label="Zona Kerentanan Gerakan Tanah"
              class="space-y-1.5"
            >
              <h3 class="text-xs font-bold text-slate-900">Kerentanan Wilayah</h3>
              <div class="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                <p class="whitespace-pre-wrap text-[12px] leading-relaxed text-slate-800">
                  {{ landslideState.kerentananText }}
                </p>
              </div>
            </section>

            <section
              v-if="landslideState.recommendationsList?.length"
              aria-label="Rekomendasi Gerakan Tanah PVMBG"
              class="space-y-1.5"
            >
              <h3 class="text-xs font-bold text-slate-900">Rekomendasi Resmi</h3>
              <ol
                class="list-decimal space-y-1.5 rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-7 text-[12px] leading-relaxed text-slate-800"
              >
                <li v-for="(rec, idx) in landslideState.recommendationsList" :key="`ls-r-${idx}`">
                  {{ rec }}
                </li>
              </ol>
            </section>
          </template>

          <!-- Footer Atribusi & Penafian (Ikut tergulir di bagian paling bawah konten) -->
          <div
            class="mt-2 space-y-0.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[10.5px] leading-snug text-slate-600"
          >
            <p class="whitespace-normal tabular-nums">
              <strong class="text-slate-800">Sumber: MAGMA Indonesia, PVMBG</strong>
              <template v-if="mode === 'volcano' && volcanoState.noticeNumber">
                · <span class="font-mono">VAR #{{ volcanoState.noticeNumber }}</span>
              </template>
              · {{ updatedWibLabel }}
              <span v-if="isFallbackData" class="font-semibold text-amber-800">
                (Snapshot Lokal)</span
              >
            </p>
            <p class="whitespace-normal text-[10px] text-slate-500">
              Aplikasi ini bukan kanal peringatan resmi PVMBG.
            </p>
          </div>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<style scoped>
.rincian-drawer-enter-active,
.rincian-drawer-leave-active {
  transition:
    opacity 180ms ease,
    transform 180ms ease;
}

.rincian-drawer-enter-from,
.rincian-drawer-leave-to {
  opacity: 0;
  transform: translateX(20px);
}

@media (prefers-reduced-motion: reduce) {
  .rincian-drawer-enter-active,
  .rincian-drawer-leave-active {
    transition: none;
  }
}
</style>
