<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useInformationStore } from '../store/useInformationStore'
import { levelMeta, radarWindSvg } from '../utils/geoHelpers'

const store = useInformationStore()
const router = useRouter()

const copyFeedback = ref('')
const pressCopyFeedback = ref('')

watch(
  () => store.activeModal,
  (val) => {
    if (val === 'share') copyFeedback.value = ''
    if (val === 'press') pressCopyFeedback.value = ''
  },
)

const shareVolcano = computed(
  () =>
    store.volcanoes.find((v) => v.ga_code === store.modalVolcanoCode) || store.volcanoes[0],
)
const shareMeta = computed(() => levelMeta(shareVolcano.value.ga_status))
const shareRadarSvg = computed(() => radarWindSvg(shareVolcano.value))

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

const waText = computed(() => {
  const v = shareVolcano.value
  return (
    `Info Gunung ${v.ga_nama_gapi} - ${v.levelName}\n` +
    `Wilayah: ${v.ga_kab_gapi}, ${v.ga_prov_gapi}\n` +
    `Radius resmi: ${v.radiusKm} km (${v.sectorNote}) | Arah angin: ${v.windDirLabel}\n\n` +
    `Rekomendasi resmi PVMBG:\n${v.laporan_terakhir.rekomendasi}\n\n` +
    `Sumber: MAGMA Indonesia, PVMBG. Berlaku per 11 Des 2026 09.05 WIB.\n` +
    `Aplikasi ini bukan kanal peringatan resmi PVMBG.`
  )
})

async function copyWaText() {
  try {
    await navigator.clipboard.writeText(waText.value)
    copyFeedback.value = '✓ Teks berhasil disalin ke clipboard.'
  } catch {
    copyFeedback.value = 'Silakan salin manual dari kotak teks.'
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
    pressCopyFeedback.value = '✓ Tersalin ke clipboard.'
  } catch {
    pressCopyFeedback.value = 'Gagal menyalin.'
  }
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function downloadWaCardPng() {
  try {
    const v = shareVolcano.value
    const c = shareMeta.value
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 600
    const ctx = canvas.getContext('2d')

    ctx.fillStyle = '#F7F6F2'
    ctx.fillRect(0, 0, 900, 600)
    ctx.fillStyle = '#FFFFFF'
    drawRoundRect(ctx, 30, 30, 840, 540, 20)
    ctx.fill()
    ctx.strokeStyle = '#E2E0D8'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = '#0F6E56'
    ctx.font = 'bold 18px sans-serif'
    ctx.fillText('PETA SIAGA · INFORMASI KEBENCANAAN', 60, 76)

    ctx.fillStyle = '#181A19'
    ctx.font = 'bold 34px sans-serif'
    ctx.fillText(`Gunung ${v.ga_nama_gapi} (${v.ga_code})`, 60, 122)

    ctx.fillStyle = c.bg
    drawRoundRect(ctx, 640, 88, 200, 40, 10)
    ctx.fill()
    ctx.fillStyle = c.hex
    ctx.font = 'bold 18px monospace'
    ctx.fillText(v.levelName, 658, 114)

    ctx.fillStyle = '#575B58'
    ctx.font = '18px sans-serif'
    ctx.fillText(
      `${v.ga_prov_gapi} · ${v.ga_elev_gapi} mdpl · Radius resmi ${v.radiusKm} km · Angin ${v.windDirLabel}`,
      60,
      158,
    )

    ctx.fillStyle = '#F7F6F2'
    drawRoundRect(ctx, 60, 185, 780, 290, 14)
    ctx.fill()
    ctx.fillStyle = '#181A19'
    ctx.font = 'bold 17px sans-serif'
    ctx.fillText('Rekomendasi Resmi PVMBG (Utuh):', 82, 220)

    ctx.font = '15px sans-serif'
    const words = v.laporan_terakhir.rekomendasi.replace(/\n+/g, ' ').split(' ')
    let line = ''
    let y = 250
    for (const w of words) {
      const test = line + w + ' '
      if (ctx.measureText(test).width > 730 && line) {
        ctx.fillText(line, 82, y)
        line = w + ' '
        y += 24
        if (y > 450) break
      } else {
        line = test
      }
    }
    if (y <= 450) ctx.fillText(line, 82, y)

    ctx.fillStyle = '#575B58'
    ctx.font = '13px monospace'
    ctx.fillText('Sumber: MAGMA Indonesia, PVMBG · Berlaku per 11 Des 2026 09.05 WIB', 60, 515)
    ctx.fillText('Aplikasi ini bukan kanal peringatan resmi PVMBG.', 60, 538)

    const a = document.createElement('a')
    a.download = `peta-siaga-${v.ga_code.toLowerCase()}.png`
    a.href = canvas.toDataURL('image/png')
    a.click()
    copyFeedback.value = '✓ Gambar kartu PNG berhasil diunduh.'
  } catch {
    copyFeedback.value = 'Gagal membuat PNG di browser ini.'
  }
}

function triggerPrint() {
  window.print()
}

function goRoute(name) {
  store.closeModal()
  router.push({ name })
}
</script>

<template>
  <!-- Modal 2: Bagikan WhatsApp + Unduh PNG -->
  <div
    v-if="store.activeModal === 'share'"
    role="dialog"
    aria-modal="true"
    aria-label="Kartu dan Teks WhatsApp"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div
      class="bg-white border border-black/5 rounded-2xl shadow-float max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden"
    >
      <div class="p-4 border-b border-hairline flex items-center justify-between shrink-0">
        <h3 class="text-base font-extrabold text-ink">Kartu &amp; Teks WhatsApp</h3>
        <button
          type="button"
          class="w-9 h-9 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-4 overflow-y-auto thin-scroll space-y-3">
        <div class="p-4 rounded-xl bg-paper border border-hairline text-xs space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <strong class="text-sm text-ink">Gunung {{ shareVolcano.ga_nama_gapi }}</strong>
              <div class="text-[11px] text-slatex">
                {{ shareVolcano.ga_prov_gapi }} ·
                {{ shareVolcano.ga_elev_gapi.toLocaleString('id-ID') }} mdpl
              </div>
            </div>
            <span
              class="font-mono text-[10px] font-bold px-2 py-0.5 rounded"
              :style="{ background: shareMeta.bg, color: shareMeta.hex }"
            >
              {{ shareVolcano.levelName }}
            </span>
          </div>
          <div class="flex items-center gap-3 p-2.5 rounded-lg bg-white border border-hairline">
            <div v-html="shareRadarSvg"></div>
            <div class="space-y-1 text-[11px]">
              <div>
                <strong>Radius resmi:</strong> {{ shareVolcano.radiusKm }} km ({{
                  shareVolcano.sectorNote
                }})
              </div>
              <div><strong>Arah angin:</strong> {{ shareVolcano.windDirLabel }}</div>
              <div><strong>VAR:</strong> #{{ shareVolcano.laporan_terakhir.noticenumber }}</div>
            </div>
          </div>
          <div
            class="p-2.5 rounded-lg bg-white border border-hairline text-ink leading-relaxed max-h-28 overflow-y-auto thin-scroll whitespace-pre-line"
          >
            {{ shareVolcano.laporan_terakhir.rekomendasi }}
          </div>
          <div class="font-mono text-[10px] text-slatex pt-1 border-t border-hairline">
            Sumber: MAGMA Indonesia, PVMBG · Berlaku per
            {{
              store.lastFetchedAt
                ? new Date(store.lastFetchedAt).toLocaleString('id-ID')
                : shareVolcano.laporan_terakhir?.tanggal || '-'
            }}
            · Aplikasi ini bukan kanal peringatan resmi PVMBG.
          </div>
        </div>
        <div>
          <label class="block text-[11px] font-semibold text-slatex mb-1">
            Teks siap tempel ke WhatsApp:
          </label>
          <textarea
            :value="waText"
            rows="5"
            readonly
            class="w-full p-2.5 text-[11px] font-mono bg-paper border border-hairline rounded-lg focus:outline-none"
          ></textarea>
        </div>
        <div class="text-xs font-semibold text-basalt min-h-[16px]">{{ copyFeedback }}</div>
      </div>
      <div class="p-3.5 border-t border-hairline flex items-center justify-end gap-2 bg-white shrink-0">
        <button
          type="button"
          class="h-9 px-3.5 rounded-lg border border-hairline hover:bg-paper text-xs font-semibold text-ink cursor-pointer"
          @click="downloadWaCardPng"
        >
          Unduh PNG
        </button>
        <button
          type="button"
          class="h-9 px-4 rounded-lg bg-basalt hover:bg-basalt-dark text-white text-xs font-semibold cursor-pointer"
          @click="copyWaText"
        >
          Salin Teks WA
        </button>
      </div>
    </div>
  </div>

  <!-- Modal 3: Cetak A4 Papan Informasi Desa -->
  <div
    v-if="store.activeModal === 'print'"
    role="dialog"
    aria-modal="true"
    aria-label="Pratinjau Cetak A4 Papan Informasi Desa"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div
      class="bg-white border border-black/5 rounded-2xl shadow-float max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
    >
      <div class="p-4 border-b border-hairline flex items-center justify-between shrink-0">
        <h3 class="text-base font-extrabold text-ink">
          Pratinjau Cetak A4 — Papan Informasi Desa
        </h3>
        <button
          type="button"
          class="w-9 h-9 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-5 overflow-y-auto thin-scroll bg-paper">
        <div id="printArea" class="bg-white border border-hairline shadow-sm p-6 rounded-xl space-y-4 text-xs text-ink">
          <div class="flex items-start justify-between border-b-2 border-ink pb-3 gap-4">
            <div>
              <div class="font-mono text-[10px] uppercase tracking-wider font-bold">
                Papan Informasi Desa · Peta Siaga
              </div>
              <h4 class="text-xl font-extrabold mt-0.5">
                Gunung {{ shareVolcano.ga_nama_gapi }} — {{ shareVolcano.levelName }}
              </h4>
              <div class="text-slatex">
                {{ shareVolcano.ga_kab_gapi }}, {{ shareVolcano.ga_prov_gapi }} ·
                {{ shareVolcano.ga_elev_gapi.toLocaleString('id-ID') }} mdpl
              </div>
            </div>
            <div class="text-center shrink-0">
              <svg width="64" height="64" viewBox="0 0 64 64" class="border border-ink p-1 bg-white">
                <rect x="4" y="4" width="18" height="18" fill="#181A19" />
                <rect x="8" y="8" width="10" height="10" fill="#fff" />
                <rect x="11" y="11" width="4" height="4" fill="#181A19" />
                <rect x="42" y="4" width="18" height="18" fill="#181A19" />
                <rect x="46" y="8" width="10" height="10" fill="#fff" />
                <rect x="49" y="11" width="4" height="4" fill="#181A19" />
                <rect x="4" y="42" width="18" height="18" fill="#181A19" />
                <rect x="8" y="46" width="10" height="10" fill="#fff" />
                <rect x="11" y="49" width="4" height="4" fill="#181A19" />
                <rect x="28" y="28" width="8" height="8" fill="#181A19" />
                <rect x="44" y="30" width="8" height="8" fill="#181A19" />
                <rect x="30" y="46" width="12" height="10" fill="#181A19" />
              </svg>
              <div class="font-mono text-[8.5px] mt-0.5">Pindai Info Wilayah</div>
            </div>
          </div>

          <div class="flex items-center gap-4 p-3 rounded-lg bg-paper border border-hairline">
            <div v-html="shareRadarSvg"></div>
            <div class="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs flex-1">
              <div>
                <span class="text-slatex block text-[10px]">Radius Resmi</span>
                <strong>{{ shareVolcano.radiusKm }} km ({{ shareVolcano.sectorNote }})</strong>
              </div>
              <div>
                <span class="text-slatex block text-[10px]">Arah Angin</span>
                <strong>{{ shareVolcano.windDirLabel }}</strong>
              </div>
              <div>
                <span class="text-slatex block text-[10px]">Nomor VAR</span>
                <strong class="font-mono">#{{ shareVolcano.laporan_terakhir.noticenumber }}</strong>
              </div>
              <div>
                <span class="text-slatex block text-[10px]">Pelapor Pos</span>
                <strong>{{ shareVolcano.laporan_terakhir.dibuat_oleh }}</strong>
              </div>
            </div>
          </div>

          <div>
            <div class="font-bold uppercase text-[10.5px] mb-1">
              Rekomendasi Resmi PVMBG (Utuh):
            </div>
            <p class="leading-relaxed whitespace-pre-line">
              {{ shareVolcano.laporan_terakhir.rekomendasi }}
            </p>
          </div>

          <div>
            <div class="font-bold uppercase text-[10.5px] mb-1">Riwayat Letusan Terakhir:</div>
            <ul class="list-disc pl-4 space-y-0.5">
              <li v-for="h in shareVolcano.eruptionHistory" :key="h.date + h.desc">
                <strong>{{ h.date }}:</strong> {{ h.desc }}
              </li>
            </ul>
          </div>

          <div class="pt-3 border-t border-ink font-mono text-[10px] space-y-0.5">
            <div>
              <strong>Berlaku per:</strong>
              {{
                store.lastFetchedAt
                  ? new Date(store.lastFetchedAt).toLocaleString('id-ID')
                  : shareVolcano.laporan_terakhir?.tanggal || '-'
              }}
              · <strong>Sumber:</strong> MAGMA Indonesia, PVMBG
            </div>
            <div>
              <strong>Catatan:</strong> Aplikasi ini bukan kanal peringatan resmi PVMBG.
            </div>
          </div>
        </div>
      </div>
      <div class="p-3.5 border-t border-hairline flex justify-end gap-2 bg-white shrink-0">
        <button
          type="button"
          class="h-9 px-3.5 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-paper cursor-pointer"
          @click="store.closeModal()"
        >
          Tutup
        </button>
        <button
          type="button"
          class="h-9 px-4 rounded-lg bg-basalt hover:bg-basalt-dark text-white text-xs font-semibold cursor-pointer"
          @click="triggerPrint"
        >
          Cetak A4
        </button>
      </div>
    </div>
  </div>

  <!-- Modal 4: Arti Tingkat Aktivitas (Level I-IV) -->
  <div
    v-if="store.activeModal === 'level'"
    role="dialog"
    aria-modal="true"
    aria-label="Arti Tingkat Aktivitas Gunung Api"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div class="bg-white border border-black/5 rounded-2xl shadow-float max-w-lg w-full overflow-hidden">
      <div class="p-4 border-b border-hairline flex items-center justify-between">
        <h3 class="text-base font-extrabold text-ink">Arti Tingkat Aktivitas Gunung Api</h3>
        <button
          type="button"
          class="w-9 h-9 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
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

  <!-- Modal 5: Klarifikasi Resmi PVMBG -->
  <div
    v-if="store.activeModal === 'press' && pressAlert"
    role="dialog"
    aria-modal="true"
    aria-label="Klarifikasi Resmi PVMBG"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div class="bg-white border border-black/5 rounded-2xl shadow-float max-w-lg w-full overflow-hidden">
      <div class="p-4 border-b border-hairline flex items-center justify-between gap-2">
        <div>
          <span class="font-mono text-[10px] font-bold text-lvl4 uppercase">
            Klarifikasi Resmi · {{ pressAlert.letter_number }}
          </span>
          <h3 class="text-sm font-extrabold text-ink mt-0.5">{{ pressAlert.title }}</h3>
        </div>
        <button
          type="button"
          class="w-9 h-9 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-4 space-y-2.5 text-xs text-ink leading-relaxed max-h-[60vh] overflow-y-auto thin-scroll">
        <div class="p-3 rounded-xl bg-paper border border-hairline">
          <div class="font-mono text-[10px] font-bold text-lvl4 mb-1 flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
            <span>ISU / KLAIM BEREDAR</span>
          </div>
          <p>{{ pressAlert.claim }}</p>
        </div>
        <div class="p-3 rounded-xl bg-basalt-soft border border-basalt/25">
          <div class="font-mono text-[10px] font-bold text-basalt mb-1 flex items-center gap-1.5">
            <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span>FAKTA RESMI PVMBG</span>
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

  <!-- Modal 6: Kontak Darurat, Sumber Data & Lisensi -->
  <div
    v-if="store.activeModal === 'about'"
    role="dialog"
    aria-modal="true"
    aria-label="Kontak Darurat dan Tentang"
    class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    @click.self="store.closeModal()"
  >
    <div class="bg-white border border-black/5 rounded-2xl shadow-float max-w-md w-full overflow-hidden">
      <div class="p-4 border-b border-hairline flex items-center justify-between">
        <h3 class="text-base font-extrabold text-ink">Kontak Darurat &amp; Tentang</h3>
        <button
          type="button"
          class="w-9 h-9 rounded-lg hover:bg-paper text-slatex hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          aria-label="Tutup"
          @click="store.closeModal()"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <div class="p-4 space-y-4 text-xs text-slatex">
        <div>
          <div class="font-bold text-ink mb-1.5">Kontak Darurat</div>
          <div class="grid grid-cols-3 gap-2 font-mono text-center">
            <div class="p-2 rounded-lg bg-paper border border-hairline">
              <strong class="text-ink text-sm block">112</strong>
              <span class="text-[10px]">Darurat</span>
            </div>
            <div class="p-2 rounded-lg bg-paper border border-hairline">
              <strong class="text-ink text-sm block">117</strong>
              <span class="text-[10px]">BNPB/BPBD</span>
            </div>
            <div class="p-2 rounded-lg bg-paper border border-hairline">
              <strong class="text-ink text-[11px] block mt-0.5">021-7992325</strong>
              <span class="text-[10px]">PMI</span>
            </div>
          </div>
        </div>
        <div class="space-y-1.5 leading-relaxed">
          <div class="font-bold text-ink">Sumber Data &amp; Disclaimer</div>
          <p>
            <strong class="text-ink">Aplikasi ini bukan kanal peringatan resmi PVMBG.</strong>
            Seluruh status, rekomendasi, dan laporan bersumber dari
            <strong>MAGMA Indonesia, PVMBG</strong> (MAGMA OPEN API v2:
            <span class="font-mono text-[10px]">
              volcano/list, var, ven, vona, press-release, earthquake-tsunami, ground-movement,
              statistics, my-location
            </span>
            ) tanpa perubahan isi.
          </p>
          <p class="font-mono text-[10px]">
            Peta Dasar: OpenStreetMap contributors (ODbL) · Leaflet (BSD-2) · Tailwind CSS (MIT).
          </p>
          <p class="font-mono text-[10px]">
            Asisten AI: Gemini untuk bantuan perancangan antarmuka &amp; prototipe.
          </p>
        </div>
        <div class="pt-2 border-t border-hairline grid grid-cols-2 gap-2">
          <button
            type="button"
            class="py-2 rounded-lg border border-hairline font-semibold text-ink hover:bg-paper cursor-pointer"
            @click="goRoute('education-home')"
          >
            Edukasi ↗
          </button>
          <button
            type="button"
            class="py-2 rounded-lg border border-hairline font-semibold text-ink hover:bg-paper cursor-pointer"
            @click="goRoute('evacuation')"
          >
            Evakuasi ↗
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
