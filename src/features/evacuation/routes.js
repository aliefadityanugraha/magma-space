export default [
  {
    path: '/evakuasi',
    name: 'evacuation',
    component: () => import('./views/EvacuationView.vue'),
    meta: {
      title: 'Rute Evakuasi Cepat & Titik Kumpul Aman',
      description:
        'Temukan rute evakuasi tercepat keluar dari zona bahaya, titik kumpul aman di luar radius KRB, kontak darurat 112, serta berbagi lokasi darurat real-time siap tanpa sinyal.',
      keywords:
        'rute evakuasi bencana, titik kumpul aman, bagikan lokasi darurat SOS, posko pengungsian terdekat, MAGMA SPACE',
      ogImage: '/images/main/rute-evakuasi.jpg',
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
      description:
        'Pemantauan jalur distribusi logistik darurat dan wilayah akses terisolasi untuk koordinasi relawan serta BPBD.',
      keywords: 'distribusi logistik bencana, akses terisolasi, koordinasi relawan evakuasi',
      ogImage: '/images/main/rute-evakuasi.jpg',
      pillar: 'evacuation',
    },
  },
]
