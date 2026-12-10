<script setup></script>

<template>
  <section>
    <h1>Edukasi</h1>
    <nav class="sub-nav">
      <RouterLink :to="{ name: 'education-simulation' }">Simulasi</RouterLink>
      <RouterLink :to="{ name: 'education-bag' }">Tas Siaga</RouterLink>
    </nav>
  </section>
</template>

<style scoped>
.sub-nav {
  display: flex;
  gap: 1rem;
}
</style>
