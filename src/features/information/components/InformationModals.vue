<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useInformationStore } from '../store/useInformationStore'
import { levelMeta, radarWindSvg } from '../utils/geoHelpers'

const store = useInformationStore()

const EMERGENCY_CONTACTS = [
  {
    id: '112',
    number: '112',
    telHref: 'tel:112',
    name: 'Layanan Darurat Nasional',
    desc: 'Bebas pulsa 24 jam (polisi, medis, evakuasi)',
    icon: 'emergency',
    badgeClass: 'bg-[#FEF3F2] text-[#B42318]',
    hoverBorderClass: 'hover:border-[#FECDCA]',
    callBtnClass: 'bg-[#FEF3F2] text-[#B42318] hover:bg-[#FEE4E2]',
  },
  {
    id: '117',
    number: '117',
    telHref: 'tel:117',
    name: 'BNPB / BPBD',
    desc: 'Penanggulangan bencana & posko daerah',
    icon: 'shield',
    badgeClass: 'bg-[#FFF4E6] text-[#B54708]',
    hoverBorderClass: 'hover:border-[#FEDF89]',
    callBtnClass: 'bg-[#FFF4E6] text-[#B54708] hover:bg-[#FDE9CE]',
  },
  {
    id: 'pmi',
    number: '021-7992325',
    telHref: 'tel:0217992325',
    name: 'Palang Merah Indonesia (PMI)',
    desc: 'Bantuan medis & kemanusiaan',
    icon: 'medical_services',
    badgeClass: 'bg-[#EAF4F1] text-[#0F6E56]',
    hoverBorderClass: 'hover:border-[#0F6E56]/35',
    callBtnClass: 'bg-[#EAF4F1] text-[#0F6E56] hover:bg-[#DCEEE8]',
  },
]

const copiedJustNow = ref(false)
const copyError = ref('')
const pressCopyFeedback = ref('')
const copiedEmergencyId = ref('')
let copiedTimer = null
let emergencyCopyTimer = null

watch(
  () => store.activeModal,
  (val) => {
    if (val === 'share') {
      copiedJustNow.value = false
      copyError.value = ''
    }
    if (val === 'press') pressCopyFeedback.value = ''
    if (val === 'about') copiedEmergencyId.value = ''
  },
)

onBeforeUnmount(() => {
  if (copiedTimer) clearTimeout(copiedTimer)
  if (emergencyCopyTimer) clearTimeout(emergencyCopyTimer)
})

const shareVolcano = computed(
  () =>
    store.volcanoes.find((v) => v.ga_code === store.modalVolcanoCode) || store.volcanoes[0],
)
const shareMeta = computed(() => levelMeta(shareVolcano.value?.ga_status || 1))
const shareRadarSvg = computed(() =>
  shareVolcano.value
    ? radarWindSvg(shareVolcano.value).replace('width="82" height="82"', 'width="64" height="64"')
    : '',
)

const pressVolcano = computed(
  () =>
    store.volcanoes.find((v) => v.ga_code === store.modalVolcanoCode) ||
    store.volcanoes.find((v) => v.hoaxAlerts && v.hoaxAlerts.length) ||
    store.volcanoes[0],
)
const pressAlert = computed(() => {
  const alerts = pressVolcano.value?.hoaxAlerts || []
  return alerts[store.modalPressAlertIdx] || alerts[0] || null
})

function formatMagmaDateTime(ts) {
  if (!ts) return null
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return null
  return (
    d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  )
}

function formatCompactTime(ts) {
  if (!ts) return null
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return null
  return (
    d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  )
}

const lastSyncDisplay = computed(() => formatMagmaDateTime(store.lastFetchedAt))
const compactTimeDisplay = computed(() => formatCompactTime(store.lastFetchedAt))

const shareRegionText = computed(() => {
  const v = shareVolcano.value
  if (!v) return '-'
  return [v.ga_kab_gapi, v.ga_prov_gapi].filter(Boolean).join(', ') || '-'
})

const shareRadiusText = computed(() => {
  const v = shareVolcano.value
  if (!v) return '-'
  if (!v.radiusKm) return 'Sesuai rekomendasi PVMBG'
  return `${v.radiusKm} km${v.sectorNote ? ` · ${v.sectorNote}` : ''}`
})

const waText = computed(() => {
  const v = shareVolcano.value
  if (!v) return ''
  const dateLabel = lastSyncDisplay.value || v.laporan_terakhir?.tanggal || 'Data fallback lokal'
  const noticeLine = v.laporan_terakhir?.noticenumber
    ? `Nomor VAR: #${v.laporan_terakhir.noticenumber}\n`
    : ''
  return (
    `Info Gunung ${v.ga_nama_gapi} (${v.ga_code}) — ${v.levelName}\n` +
    `Wilayah: ${shareRegionText.value}\n` +
    `Radius resmi: ${shareRadiusText.value} | Arah angin: ${v.windDirLabel || 'Variatif'}\n` +
    noticeLine +
    `\nRekomendasi resmi PVMBG:\n${v.laporan_terakhir?.rekomendasi || '-'}\n\n` +
    `Sumber: MAGMA Indonesia, PVMBG. Diperbarui ${dateLabel}.\n` +
    `Aplikasi ini bukan kanal peringatan resmi PVMBG.`
  )
})

const waShareUrl = computed(() => `https://wa.me/?text=${encodeURIComponent(waText.value)}`)

async function copyWaText() {
  copyError.value = ''
  try {
    await navigator.clipboard.writeText(waText.value)
    copiedJustNow.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      copiedJustNow.value = false
    }, 2000)
  } catch {
    copyError.value = 'Salin manual dari kotak teks di atas.'
  }
}

async function copyHoaxWaText() {
  const v = pressVolcano.value
  const al = pressAlert.value
  if (!v || !al) return
  const msg =
    `[KLARIFIKASI HOAKS · GUNUNG ${v.ga_nama_gapi.toUpperCase()}]\n` +
    `${al.title}\n` +
    `No. Surat: ${al.letter_number} (${al.date})\n\n` +
    `Isu beredar: ${al.claim}\n\n` +
    `Fakta resmi PVMBG: ${al.fact}\n\n` +
    `Sumber: MAGMA Indonesia, PVMBG (Pelapor: ${al.author}).\n` +
    `Aplikasi ini bukan kanal peringatan resmi PVMBG.`
  try {
    await navigator.clipboard.writeText(msg)
    pressCopyFeedback.value = 'Tersalin ke clipboard.'
  } catch {
    pressCopyFeedback.value = 'Gagal menyalin.'
  }
}

async function copyEmergencyNumber(contact) {
  try {
    await navigator.clipboard.writeText(contact.number)
    copiedEmergencyId.value = contact.id
    if (emergencyCopyTimer) clearTimeout(emergencyCopyTimer)
    emergencyCopyTimer = setTimeout(() => {
      copiedEmergencyId.value = ''
    }, 2000)
  } catch {
    copiedEmergencyId.value = ''
  }
}
</script>

<template>
  <!-- Modal 1: Bagikan Info Gunung (WhatsApp) -->
  <div
    v-if="store.activeModal === 'share' && shareVolcano"
    role="dialog"
    aria-modal="true"
    aria-label="Bagikan Info Gunung"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div
      class="max-w-[460px] w-full rounded-2xl bg-white shadow-float border border-hairline overflow-hidden flex flex-col max-h-[90vh]"
    >
      <!-- Header Bersih -->
      <div class="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <span
            class="w-9 h-9 rounded-full bg-[#EAF4F1] text-[#0F6E56] flex items-center justify-center shrink-0"
          >
            <span class="ms-icon !text-[19px]" aria-hidden="true">share</span>
          </span>
          <div class="min-w-0">
            <h3 class="text-[15px] font-extrabold text-ink leading-tight">Bagikan Info Gunung</h3>
            <p class="text-[11.5px] text-slatex mt-0.5 truncate">
              Format ringkas &amp; akurat untuk grup WhatsApp
            </p>
          </div>
        </div>
        <button
          type="button"
          class="w-8 h-8 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          aria-label="Tutup modal bagikan"
          title="Tutup"
          @click="store.closeModal()"
        >
          <span class="ms-icon !text-[19px]" aria-hidden="true">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="p-5 space-y-4 max-h-[70vh] overflow-y-auto thin-scroll">
        <!-- 1. Kartu Pratinjau Visual (Shareable Card Preview) -->
        <div class="rounded-xl bg-[#F7F6F2] border border-hairline p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <strong class="text-[15px] font-extrabold text-ink leading-snug block">
                G. {{ shareVolcano.ga_nama_gapi }}
                <span class="font-mono text-[12px] font-semibold text-slatex">
                  · {{ shareVolcano.ga_code }}
                </span>
              </strong>
            </div>
            <span
              class="text-[11px] font-bold px-2.5 py-0.5 rounded-md border shrink-0 whitespace-nowrap"
              :style="{
                background: shareMeta.bg,
                color: shareMeta.hex,
                borderColor: shareMeta.border,
              }"
            >
              {{ shareVolcano.levelName }}
            </span>
          </div>

          <div class="flex items-center gap-3.5">
            <div class="w-16 h-16 shrink-0 flex items-center justify-center" v-html="shareRadarSvg"></div>
            <div class="flex-1 min-w-0 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11.5px]">
              <div class="col-span-2">
                <span class="text-[10.5px] text-slatex block">Wilayah</span>
                <strong class="text-ink font-semibold leading-snug block">{{ shareRegionText }}</strong>
              </div>
              <div>
                <span class="text-[10.5px] text-slatex block">Radius Resmi</span>
                <strong class="text-ink font-semibold leading-snug block tabular-nums">
                  {{ shareRadiusText }}
                </strong>
              </div>
              <div>
                <span class="text-[10.5px] text-slatex block">Arah Angin</span>
                <strong class="text-ink font-semibold leading-snug block">
                  {{ shareVolcano.windDirLabel || 'Variatif' }}
                </strong>
              </div>
              <div v-if="shareVolcano.laporan_terakhir?.noticenumber" class="col-span-2">
                <span class="text-[10.5px] text-slatex">Nomor VAR: </span>
                <strong class="font-mono text-[11px] text-ink">
                  #{{ shareVolcano.laporan_terakhir.noticenumber }}
                </strong>
              </div>
            </div>
          </div>

          <!-- Kotak Rekomendasi Resmi PVMBG (Utuh) -->
          <div
            class="bg-white rounded-lg border border-hairline p-3 text-xs leading-relaxed text-ink max-h-32 overflow-y-auto thin-scroll whitespace-pre-line"
          >
            {{ shareVolcano.laporan_terakhir?.rekomendasi || '-' }}
          </div>

          <div
            class="text-[10px] font-mono text-slatex flex items-center justify-between gap-2 pt-2 border-t border-hairline"
          >
            <span class="truncate">
              MAGMA Indonesia, PVMBG · {{ compactTimeDisplay || shareVolcano.laporan_terakhir?.tanggal || '-' }}
            </span>
            <span class="shrink-0">Bukan kanal resmi PVMBG</span>
          </div>
        </div>

        <!-- 2. Pratinjau Teks WhatsApp -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <label for="waShareTextArea" class="text-xs font-semibold text-ink">
              Teks siap kirim
            </label>
            <button
              type="button"
              class="text-[11.5px] font-semibold text-[#0F6E56] hover:underline inline-flex items-center gap-1 cursor-pointer"
              @click="copyWaText"
            >
              <span class="ms-icon !text-[15px]" aria-hidden="true">
                {{ copiedJustNow ? 'check' : 'content_copy' }}
              </span>
              <span>{{ copiedJustNow ? 'Tersalin' : 'Salin cepat' }}</span>
            </button>
          </div>
          <textarea
            id="waShareTextArea"
            :value="waText"
            rows="4"
            readonly
            class="w-full text-[11.5px] leading-relaxed bg-[#F7F6F2] text-ink rounded-xl p-3 border border-hairline focus:outline-none thin-scroll"
          ></textarea>
          <p v-if="copyError" class="text-[11px] text-lvl3">{{ copyError }}</p>
        </div>
      </div>

      <!-- Footer Aksi (2 Tombol Proporsional: Salin Teks & Kirim ke WhatsApp) -->
      <div class="px-5 py-3.5 border-t border-hairline bg-white flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          class="border border-[#0F6E56]/30 bg-[#EAF4F1] hover:bg-[#DCEEE8] text-[#0F6E56] rounded-xl h-10 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
          @click="copyWaText"
        >
          <span class="ms-icon !text-[17px]" aria-hidden="true">
            {{ copiedJustNow ? 'check' : 'content_copy' }}
          </span>
          <span>{{ copiedJustNow ? 'Tersalin' : 'Salin Teks' }}</span>
        </button>

        <a
          :href="waShareUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="flex-1 bg-[#0F6E56] hover:bg-[#0B5542] text-white rounded-xl h-10 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <span class="ms-icon !text-[17px]" aria-hidden="true">send</span>
          <span>Kirim ke WhatsApp</span>
        </a>
      </div>
    </div>
  </div>

  <!-- Modal 2: Arti Tingkat Aktivitas (Level I-IV) -->
  <div
    v-if="store.activeModal === 'level'"
    role="dialog"
    aria-modal="true"
    aria-label="Arti Tingkat Aktivitas Gunung Api"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div class="bg-white border border-hairline rounded-2xl shadow-float max-w-lg w-full overflow-hidden">
      <div class="p-4 border-b border-hairline flex items-center justify-between">
        <h3 class="text-base font-extrabold text-ink">Arti Tingkat Aktivitas Gunung Api</h3>
        <button
          type="button"
          class="w-8 h-8 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="p-4 space-y-2.5 text-xs">
        <div class="p-3 rounded-xl bg-lvl4/10 border border-lvl4/25">
          <div class="flex items-center gap-2">
            <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-lvl4 text-white">
              L4
            </span>
            <strong class="text-lvl4">Level IV (Awas)</strong>
          </div>
          <p class="mt-1 text-ink leading-relaxed">
            Sedang atau segera meletus. Ikuti arahan evakuasi BPBD dan jauhi seluruh radius
            rekomendasi.
          </p>
        </div>
        <div class="p-3 rounded-xl bg-lvl3/10 border border-lvl3/25">
          <div class="flex items-center gap-2">
            <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-lvl3 text-white">
              L3
            </span>
            <strong class="text-lvl3">Level III (Siaga)</strong>
          </div>
          <p class="mt-1 text-ink leading-relaxed">
            Aktivitas meningkat signifikan. Siapkan Tas Siaga dan patuhi radius larangan.
          </p>
        </div>
        <div class="p-3 rounded-xl bg-lvl2/10 border border-lvl2/25">
          <div class="flex items-center gap-2">
            <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-lvl2 text-white">
              L2
            </span>
            <strong class="text-lvl2">Level II (Waspada)</strong>
          </div>
          <p class="mt-1 text-ink leading-relaxed">
            Aktivitas di atas normal. Hindari mendekati kawah sesuai radius rekomendasi resmi.
          </p>
        </div>
        <div class="p-3 rounded-xl bg-lvl1/10 border border-lvl1/25">
          <div class="flex items-center gap-2">
            <span class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-lvl1 text-white">
              L1
            </span>
            <strong class="text-lvl1">Level I (Normal)</strong>
          </div>
          <p class="mt-1 text-ink leading-relaxed">
            Aktivitas normal. Tetap patuhi batas keselamatan kawah dan potensi gas beracun.
          </p>
        </div>
      </div>
    </div>
  </div>

  <!-- Modal 3: Klarifikasi Resmi PVMBG -->
  <div
    v-if="store.activeModal === 'press' && pressAlert"
    role="dialog"
    aria-modal="true"
    aria-label="Klarifikasi Resmi PVMBG"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div class="bg-white border border-hairline rounded-2xl shadow-float max-w-lg w-full overflow-hidden">
      <div class="p-4 border-b border-hairline flex items-center justify-between gap-2">
        <div>
          <span class="font-mono text-[10px] font-bold text-lvl4">
            Klarifikasi Resmi · {{ pressAlert.letter_number }}
          </span>
          <h3 class="text-sm font-extrabold text-ink mt-0.5">{{ pressAlert.title }}</h3>
        </div>
        <button
          type="button"
          class="w-8 h-8 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="p-4 space-y-2.5 text-xs text-ink leading-relaxed max-h-[60vh] overflow-y-auto thin-scroll">
        <div class="p-3 rounded-xl bg-paper border border-hairline">
          <div class="font-mono text-[10px] font-bold text-lvl4 mb-1 flex items-center gap-1.5">
            <span class="ms-icon !text-[15px]" aria-hidden="true">cancel</span>
            <span>Isu / klaim beredar</span>
          </div>
          <p>{{ pressAlert.claim }}</p>
        </div>
        <div class="p-3 rounded-xl bg-basalt-soft border border-basalt/25">
          <div class="font-mono text-[10px] font-bold text-basalt mb-1 flex items-center gap-1.5">
            <span class="ms-icon !text-[15px]" aria-hidden="true">check_circle</span>
            <span>Fakta resmi PVMBG</span>
          </div>
          <p>{{ pressAlert.fact }}</p>
        </div>
        <div class="text-[11px] text-slatex">
          Tanggal rilis: <strong class="text-ink">{{ pressAlert.date }}</strong> · Pelapor:
          <strong class="text-ink">{{ pressAlert.author }}</strong>
        </div>
      </div>
      <div class="px-4 py-2.5 border-t border-hairline flex items-center justify-between gap-2 bg-white">
        <span class="text-[11px] font-semibold text-basalt">{{ pressCopyFeedback }}</span>
        <button
          type="button"
          class="h-8 px-3 rounded-lg bg-basalt hover:bg-basalt-dark text-white text-xs font-semibold cursor-pointer"
          @click="copyHoaxWaText"
        >
          Salin Klarifikasi untuk WA
        </button>
      </div>
      <div class="px-4 py-2 bg-paper border-t border-hairline font-mono text-[10px] text-slatex">
        Sumber: MAGMA Indonesia, PVMBG · Pelapor: {{ pressAlert.author }} · Aplikasi ini bukan
        kanal peringatan resmi PVMBG.
      </div>
    </div>
  </div>

  <!-- Modal 4: Kontak Darurat & Info Data -->
  <div
    v-if="store.activeModal === 'about'"
    role="dialog"
    aria-modal="true"
    aria-label="Kontak Darurat dan Info Data"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div
      class="bg-white border border-hairline rounded-2xl shadow-float max-w-[440px] w-full overflow-hidden flex flex-col max-h-[90vh]"
    >
      <!-- Header Modal -->
      <div class="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
        <div class="flex items-center gap-3 min-w-0">
          <span
            class="w-9 h-9 rounded-xl bg-[#FEF3F2] text-[#B42318] flex items-center justify-center shrink-0"
          >
            <span class="ms-icon !text-[20px]" aria-hidden="true">health_and_safety</span>
          </span>
          <div class="min-w-0">
            <h3 class="text-[15px] font-extrabold text-ink leading-tight">
              Kontak Darurat &amp; Info Data
            </h3>
            <p class="text-[11.5px] text-slatex mt-0.5 truncate">
              Layanan tanggap darurat dan sumber data resmi
            </p>
          </div>
        </div>
        <button
          type="button"
          class="w-8 h-8 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          aria-label="Tutup"
          title="Tutup"
          @click="store.closeModal()"
        >
          <span class="ms-icon !text-[20px]" aria-hidden="true">close</span>
        </button>
      </div>

      <!-- Body Modal -->
      <div class="p-5 space-y-4 overflow-y-auto thin-scroll">
        <!-- Bagian 1: Panggilan Darurat 24 Jam -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-xs font-bold text-ink">Panggilan Darurat 24 Jam</h4>
            <span
              v-if="copiedEmergencyId"
              class="text-[11px] font-semibold text-[#0F6E56] bg-[#EAF4F1] px-2 py-0.5 rounded-full"
            >
              Nomor disalin
            </span>
          </div>

          <div class="space-y-2">
            <div
              v-for="item in EMERGENCY_CONTACTS"
              :key="item.id"
              :class="[
                'rounded-xl border border-hairline bg-white p-3 flex items-center justify-between gap-3 transition-colors',
                item.hoverBorderClass,
              ]"
            >
              <a
                :href="item.telHref"
                class="flex items-center gap-3 min-w-0 flex-1 group"
                :aria-label="`Hubungi ${item.name} di nomor ${item.number}`"
              >
                <span
                  :class="[
                    'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                    item.badgeClass,
                  ]"
                >
                  <span class="ms-icon !text-[19px]" aria-hidden="true">{{ item.icon }}</span>
                </span>
                <div class="min-w-0">
                  <div class="flex items-baseline gap-2 flex-wrap">
                    <span class="font-mono font-bold text-base tabular-nums text-ink leading-tight">
                      {{ item.number }}
                    </span>
                    <span class="text-xs font-semibold text-ink group-hover:text-basalt truncate">
                      {{ item.name }}
                    </span>
                  </div>
                  <p class="text-[11px] text-slatex leading-snug mt-0.5">
                    {{ item.desc }}
                  </p>
                </div>
              </a>

              <div class="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  :title="`Salin nomor ${item.number}`"
                  :aria-label="`Salin nomor ${item.number}`"
                  class="w-8 h-8 rounded-lg border border-hairline bg-white hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
                  @click="copyEmergencyNumber(item)"
                >
                  <span class="ms-icon !text-[16px]" aria-hidden="true">
                    {{ copiedEmergencyId === item.id ? 'check' : 'content_copy' }}
                  </span>
                </button>
                <a
                  :href="item.telHref"
                  :title="`Panggil ${item.number}`"
                  :aria-label="`Panggil ${item.number}`"
                  :class="[
                    'w-8 h-8 rounded-lg flex items-center justify-center transition-colors',
                    item.callBtnClass,
                  ]"
                >
                  <span class="ms-icon !text-[17px]" aria-hidden="true">call</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <!-- Bagian 2: Sumber Data & Penafian Resmi -->
        <div class="rounded-xl bg-paper border border-hairline p-3.5 space-y-2.5">
          <div class="flex items-start gap-2 text-xs font-bold text-ink leading-snug">
            <span class="ms-icon !text-[17px] text-[#B54708] shrink-0 mt-0.5" aria-hidden="true">
              info
            </span>
            <span>Aplikasi ini bukan kanal peringatan resmi PVMBG.</span>
          </div>

          <p class="text-xs text-slatex leading-relaxed">
            Seluruh status gunung api, rekomendasi keselamatan, dan titik koordinat kejadian
            berasal langsung dari <strong class="text-ink">MAGMA Indonesia, PVMBG</strong> (MAGMA
            OPEN API v2) tanpa perubahan isi.
          </p>

          <a
            href="https://magma.esdm.go.id"
            target="_blank"
            rel="noopener noreferrer"
            class="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-hairline hover:border-basalt text-xs font-semibold text-basalt transition-colors"
          >
            <span>Rujukan Resmi: magma.esdm.go.id</span>
            <span class="ms-icon !text-[16px]" aria-hidden="true">open_in_new</span>
          </a>
        </div>
      </div>
    </div>
  </div>
</template>
