export default [
  {
    path: '/evakuasi',
    name: 'evacuation',
    component: () => import('./views/EvacuationView.vue'),
    meta: {
      title: 'Rute Evakuasi Cepat',
      pillar: 'evacuation',
      fullWidth: true,
    },
  },
  {
    path: '/evakuasi/logistik',
    name: 'evacuation-logistics',
    component: () => import('./views/LogisticsAccessView.vue'),
    meta: {
      title: 'Distribusi Logistik & Akses Terisolasi',
      pillar: 'evacuation',
    },
  },
]
