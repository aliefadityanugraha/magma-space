<script setup></script>

<template>
  <section class="space-y-4">
    <h1 class="text-2xl font-bold">Edukasi</h1>
    <nav class="flex gap-4 text-sm font-medium text-blue-600">
      <RouterLink :to="{ name: 'education-simulation' }" class="hover:underline">
        Simulasi
      </RouterLink>
      <RouterLink :to="{ name: 'education-bag' }" class="hover:underline">
        Tas Siaga
      </RouterLink>
    </nav>
  </section>
</template>
