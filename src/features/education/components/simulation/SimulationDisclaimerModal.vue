<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import EduIcon from '../EduIcon.vue'

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  noticeNumber: {
    type: String,
    default: '',
  },
  reportDate: {
    type: String,
    default: '',
  },
  updatedWibLabel: {
    type: String,
    default: '—',
  },
})

const emit = defineEmits(['close'])

const dialogRef = ref(null)
const understandBtnRef = ref(null)
let previouslyFocusedEl = null

function getFocusableElements() {
  if (!dialogRef.value) return []
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',')
  return Array.from(dialogRef.value.querySelectorAll(selector)).filter(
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
      if (document.activeElement === first || !dialogRef.value?.contains(document.activeElement)) {
        e.preventDefault()
        last.focus()
      }
    } else if (
      document.activeElement === last ||
      !dialogRef.value?.contains(document.activeElement)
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
      if (understandBtnRef.value) {
        understandBtnRef.value.focus()
      } else {
        dialogRef.value?.focus()
      }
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
  <Transition name="sim-modal">
    <div
      v-if="open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      @click.self="emit('close')"
    >
      <div
        ref="dialogRef"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sim-disclaimer-title"
        tabindex="-1"
        class="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl outline-none"
      >
        <div class="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div>
            <span
              class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-900"
            >
              Ilustrasi Edukasi 3D
            </span>
            <h2 id="sim-disclaimer-title" class="mt-2 text-lg font-extrabold text-slate-900">
              Tentang simulasi ini
            </h2>
            <p class="text-xs text-slate-600">Untuk belajar, bukan untuk memprediksi.</p>
          </div>
          <button
            type="button"
            aria-label="Tutup jendela tentang simulasi ini"
            class="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#FEBC2C]"
            @click="emit('close')"
          >
            <EduIcon name="close" class="text-[18px]" />
          </button>
        </div>

        <ol class="space-y-3 px-5 py-2 text-xs leading-relaxed text-slate-700">
          <li class="flex items-start gap-2.5">
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[11px] font-bold text-[#92400E]"
            >
              1
            </span>
            <div>
              <p class="font-bold text-slate-900">Mengikuti data resmi terkini</p>
              <p class="text-slate-600">
                Visual 3D disusun dari data faktual MAGMA Indonesia (PVMBG) untuk gunung api,
                gerakan tanah, serta gempa bumi &amp; tsunami.
              </p>
            </div>
          </li>
          <li class="flex items-start gap-2.5">
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[11px] font-bold text-[#92400E]"
            >
              2
            </span>
            <div>
              <p class="font-bold text-slate-900">Bukan prediksi bencana</p>
              <p class="text-slate-600">
                Ilustrasi edukasi ini tidak memprediksi erupsi, gempa susulan, tsunami, atau jarak
                kerusakan. Tujuannya membantu warga memahami laporan resmi.
              </p>
            </div>
          </li>
          <li class="flex items-start gap-2.5">
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[11px] font-bold text-[#92400E]"
            >
              3
            </span>
            <div>
              <p class="font-bold text-slate-900">Elemen anatomi statis</p>
              <p class="text-slate-600">
                Dapur magma, patahan lempeng, bangunan, pohon, dan lapisan tanah adalah model
                ilustrasi edukasi yang disederhanakan, bukan sensor atau peta pengukuran lapangan.
              </p>
            </div>
          </li>
          <li class="flex items-start gap-2.5">
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-[11px] font-bold text-[#92400E]"
            >
              4
            </span>
            <div>
              <p class="font-bold text-slate-900">Eksplorasi manual hanya contoh belajar</p>
              <p class="text-slate-600">
                Hanya tampilan berlabel "Sesuai data resmi" yang mencerminkan kondisi laporan
                terbaru saat ini.
              </p>
            </div>
          </li>
        </ol>

        <div
          class="mx-5 mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11.5px] leading-relaxed text-slate-700"
        >
          Untuk status dan rekomendasi resmi, ikuti
          <strong class="text-slate-900">MAGMA Indonesia, PVMBG</strong> dan arahan BPBD setempat.
          Aplikasi ini bukan kanal peringatan resmi PVMBG.
        </div>

        <p class="px-5 pt-2.5 text-[10.5px] tabular-nums text-slate-500">
          <template v-if="noticeNumber">
            Sumber: <strong class="font-semibold text-slate-700">MAGMA Indonesia, PVMBG</strong> ·
            Berdasarkan VAR
            <span class="font-mono font-semibold text-slate-700">#{{ noticeNumber }}</span> ·
            {{ reportDate || updatedWibLabel }}
          </template>
          <template v-else-if="reportDate && reportDate !== '-'">
            Sumber: <strong class="font-semibold text-slate-700">MAGMA Indonesia, PVMBG</strong> ·
            Berdasarkan laporan {{ reportDate }} · Diperbarui {{ updatedWibLabel }}
          </template>
          <template v-else>
            Sumber: <strong class="font-semibold text-slate-700">MAGMA Indonesia, PVMBG</strong> ·
            Diperbarui {{ updatedWibLabel }}
          </template>
        </p>

        <div class="px-5 pt-3 pb-5">
          <button
            ref="understandBtnRef"
            type="button"
            class="min-h-[44px] w-full cursor-pointer rounded-xl bg-[#FEBC2C] px-4 text-xs font-bold text-zinc-900 transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FEBC2C]"
            @click="emit('close')"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.sim-modal-enter-active,
.sim-modal-leave-active {
  transition: opacity 160ms ease;
}

.sim-modal-enter-from,
.sim-modal-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .sim-modal-enter-active,
  .sim-modal-leave-active {
    transition: none;
  }
}
</style>
