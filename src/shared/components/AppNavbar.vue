<script setup>
import { ref } from 'vue'
import { useSystemStore } from '@/shared/stores/useSystemStore'

const systemStore = useSystemStore()
const openMenu = ref(null) // 'education' | 'evacuation' | null

function toggleMenu(menu) {
  openMenu.value = openMenu.value === menu ? null : menu
}

function closeMenus() {
  openMenu.value = null
}
</script>

<template>
  <header
    class="sticky top-0 z-20 border-b"
    :class="
      systemStore.isTacticalMode
        ? 'border-slate-800 bg-slate-900 text-slate-100'
        : 'border-slate-200 bg-white text-slate-800'
    "
  >
    <nav class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
      <div class="flex flex-wrap items-center gap-5 text-sm font-medium">
        <RouterLink
          :to="{ name: 'information' }"
          class="transition hover:text-blue-600"
          @click="closeMenus"
        >
          Informasi
        </RouterLink>

        <div class="relative">
          <button
            type="button"
            class="cursor-pointer transition hover:text-blue-600"
            @click="toggleMenu('education')"
          >
            Edukasi ▾
          </button>

          <div
            v-if="openMenu === 'education'"
            class="absolute left-0 top-full z-30 mt-2 flex min-w-44 flex-col gap-1 rounded-lg border p-1.5 shadow-md"
            :class="
              systemStore.isTacticalMode
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-slate-200 bg-white text-slate-800'
            "
          >
            <RouterLink
              :to="{ name: 'education-home' }"
              class="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
              @click="closeMenus"
            >
              Beranda Edukasi
            </RouterLink>
            <RouterLink
              :to="{ name: 'education-simulation' }"
              class="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
              @click="closeMenus"
            >
              Simulasi
            </RouterLink>
            <RouterLink
              :to="{ name: 'education-bag' }"
              class="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
              @click="closeMenus"
            >
              Tas Siaga
            </RouterLink>
          </div>
        </div>

        <div class="relative">
          <button
            type="button"
            class="cursor-pointer transition hover:text-blue-600"
            @click="toggleMenu('evacuation')"
          >
            Evakuasi ▾
          </button>

          <div
            v-if="openMenu === 'evacuation'"
            class="absolute left-0 top-full z-30 mt-2 flex min-w-44 flex-col gap-1 rounded-lg border p-1.5 shadow-md"
            :class="
              systemStore.isTacticalMode
                ? 'border-slate-700 bg-slate-900 text-slate-100'
                : 'border-slate-200 bg-white text-slate-800'
            "
          >
            <RouterLink
              :to="{ name: 'evacuation' }"
              class="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
              @click="closeMenus"
            >
              Rute Evakuasi
            </RouterLink>
            <RouterLink
              :to="{ name: 'evacuation-logistics' }"
              class="rounded-md px-3 py-1.5 hover:bg-slate-100 hover:text-slate-900"
              @click="closeMenus"
            >
              Logistik
            </RouterLink>
          </div>
        </div>
      </div>

      <button
        type="button"
        class="cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
        :class="
          systemStore.isTacticalMode
            ? 'border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400'
            : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
        "
        @click="systemStore.toggleUserMode"
      >
        Mode: {{ systemStore.isTacticalMode ? 'Relawan' : 'Warga' }}
      </button>
    </nav>
  </header>
</template>
