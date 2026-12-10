<script setup></script>

<template>
  <section>
    <h1>Evakuasi</h1>
    <nav class="sub-nav">
      <RouterLink :to="{ name: 'evacuation-logistics' }">Logistik</RouterLink>
    </nav>
  </section>
</template>

<style scoped>
.sub-nav {
  display: flex;
  gap: 1rem;
}
</style>
