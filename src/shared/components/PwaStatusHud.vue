<script setup>
import EduIcon from '@/features/education/components/EduIcon.vue'
import { usePwaOfflineSync } from '@/composables/usePwaOfflineSync'

const { isOnline, justReconnected, isSyncingOnline, iosGuideOpen, closeIosGuide } =
  usePwaOfflineSync()
</script>

<template>
  <!-- Indikator Offline / Reconnect Toast (Light Mode, non-blocking) -->
  <div
    class="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-3"
    aria-live="polite"
  >
    <!-- Pil Peringatan Saat Offline -->
    <div
      v-if="!isOnline"
      class="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border border-amber-200 bg-white/95 px-4 py-2 text-xs font-semibold text-amber-900 shadow-lg backdrop-blur-md"
    >
      <EduIcon name="cloud_off" class="text-[17px] text-amber-600" />
      <span class="truncate">Mode Luring Aktif • Menampilkan data &amp; gambar tersimpan</span>
    </div>

    <!-- Toast Singkat 3 Detik Saat Kembali Online -->
    <div
      v-else-if="justReconnected"
      class="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-200 bg-white/95 px-4 py-2 text-xs font-semibold text-emerald-800 shadow-lg backdrop-blur-md"
    >
      <EduIcon
        :name="isSyncingOnline ? 'sync' : 'cloud_done'"
        class="text-[17px] text-emerald-600"
        :class="{ 'animate-spin': isSyncingOnline }"
      />
      <span class="truncate">Koneksi kembali • Data disinkronkan</span>
    </div>

    <!-- Panduan Singkat Install untuk iOS Safari -->
    <div
      v-if="iosGuideOpen"
      class="pointer-events-auto w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-xl"
      role="dialog"
      aria-label="Panduan Pasang Aplikasi iOS"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2">
          <EduIcon name="install_mobile" class="text-[19px] text-emerald-700" />
          <p class="font-bold text-slate-900">Pasang MAGMA SPACE di Layar Utama</p>
        </div>
        <button
          type="button"
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Tutup panduan"
          @click="closeIosGuide"
        >
          <EduIcon name="close" class="text-[16px]" />
        </button>
      </div>
      <p class="mt-2 leading-relaxed text-slate-600">
        Di Safari iOS, ketuk tombol <strong class="text-slate-900">Bagikan (Share)</strong> di
        bilah bawah browser, lalu pilih
        <strong class="text-slate-900">Tambah ke Layar Utama</strong> agar dapat dibuka seperti
        aplikasi native secara luring.
      </p>
    </div>
  </div>
</template>
