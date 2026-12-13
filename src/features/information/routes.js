export default [
  {
    path: '/informasi',
    name: 'information',
    component: () => import('./views/InformationView.vue'),
    meta: {
      title: 'Peta & Pantauan Geologi Indonesia',
      description:
        'Peta interaktif pemantauan 69+ gunung api aktif, layer WMS Kawasan Rawan Bencana (KRB) PVMBG, kegempaan 24 jam, dan cek kerentanan zona bahaya desa seluruh Indonesia.',
      keywords:
        'peta gunung api Indonesia, cek zona bahaya desa, layer KRB PVMBG, status gunung berapi hari ini, MAGMA Indonesia',
      ogImage: '/images/main/informasi-bencana-alam.jpg',
      pillar: 'information',
      fullWidth: true,
    },
  },
]
