<script setup></script>

<template>
  <section class="space-y-4">
    <h1 class="text-2xl font-bold">Evakuasi</h1>
    <nav class="flex gap-4 text-sm font-medium text-blue-600">
      <RouterLink :to="{ name: 'evacuation-logistics' }" class="hover:underline">
        Logistik
      </RouterLink>
    </nav>
  </section>
</template>
