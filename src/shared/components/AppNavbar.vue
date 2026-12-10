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
  <nav class="navbar">
    <RouterLink :to="{ name: 'information' }" @click="closeMenus">Informasi</RouterLink>

    <div class="nav-dropdown">
      <button type="button" class="dropdown-trigger" @click="toggleMenu('education')">
        Edukasi ▾
      </button>

      <div v-if="openMenu === 'education'" class="dropdown-menu">
        <RouterLink :to="{ name: 'education-home' }" @click="closeMenus">
          Beranda Edukasi
        </RouterLink>
        <RouterLink :to="{ name: 'education-simulation' }" @click="closeMenus">
          Simulasi
        </RouterLink>
        <RouterLink :to="{ name: 'education-bag' }" @click="closeMenus">
          Tas Siaga
        </RouterLink>
      </div>
    </div>

    <div class="nav-dropdown">
      <button type="button" class="dropdown-trigger" @click="toggleMenu('evacuation')">
        Evakuasi ▾
      </button>

      <div v-if="openMenu === 'evacuation'" class="dropdown-menu">
        <RouterLink :to="{ name: 'evacuation' }" @click="closeMenus">
          Rute Evakuasi
        </RouterLink>
        <RouterLink :to="{ name: 'evacuation-logistics' }" @click="closeMenus">
          Logistik
        </RouterLink>
      </div>
    </div>

    <button type="button" @click="systemStore.toggleUserMode">
      Mode: {{ systemStore.isTacticalMode ? 'Relawan' : 'Warga' }}
    </button>
  </nav>
</template>

<style scoped>
.navbar {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #e5e7eb;
  flex-wrap: wrap;
}

.nav-dropdown {
  position: relative;
}

.dropdown-trigger {
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  cursor: pointer;
}

.dropdown-menu {
  position: absolute;
  top: calc(100% + 0.5rem);
  left: 0;
  min-width: 160px;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.6rem 0.75rem;
  background-color: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 6px;
  z-index: 10;
}
</style>
