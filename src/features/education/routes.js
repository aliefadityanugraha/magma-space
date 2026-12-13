export default [
  {
    path: '/edukasi',
    component: () => import('./views/EducationHomeView.vue'),
    redirect: { name: 'education-glossary' },
    meta: {
      title: 'Edukasi Kesiapsiagaan',
      pillar: 'education',
      fullWidth: true,
    },
    children: [
      {
        path: 'glosarium',
        name: 'education-glossary',
        component: () => import('./views/GlossaryView.vue'),
        meta: {
          title: 'Glosarium Geologi 3D Interaktif',
          description:
            'Eksplorasi diorama 3D 12 fenomena geologi dan kamus lengkap istilah vulkanologi, gempa bumi, tsunami, serta gerakan tanah resmi PVMBG.',
          keywords:
            'glosarium geologi 3D, istilah gunung api, kamus kebencanaan, diorama vulkanologi interaktif',
          ogImage: '/images/main/simulasi-3d.jpg',
          pillar: 'education',
        },
      },
      {
        path: 'simulasi',
        name: 'education-simulation',
        component: () => import('./views/DisasterSimulationView.vue'),
        meta: {
          title: 'Simulasi Multi-Bahaya Geologi 3D',
          description:
            'Visualisasi simulasi 3D interaktif erupsi gunung api, gerakan tanah/longsor, serta gempa bumi dan tsunami berbasis laporan resmi PVMBG & MAGMA Indonesia.',
          keywords:
            'simulasi gunung api 3D, simulasi gempa tsunami 3D, simulasi longsor gerakan tanah, edukasi mitigasi bencana',
          ogImage: '/images/main/simulasi-3d.jpg',
          pillar: 'education',
        },
      },
      {
        path: 'tas-siaga',
        name: 'education-bag',
        component: () => import('./views/EmergencyBagView.vue'),
        meta: {
          title: 'Tas Siaga Bencana 3D & Checklist BPBD',
          description:
            'Panduan interaktif 3D penataan 11 perlengkapan darurat Tas Siaga Bencana 72 jam standar BPBD lengkap dengan checklist kesiapsiagaan pribadi yang tersimpan offline.',
          keywords:
            'tas siaga bencana 3D, isi tas siaga BPBD, checklist darurat bencana, kesiapsiagaan keluarga',
          ogImage: '/images/main/simulasi-3d.jpg',
          pillar: 'education',
        },
      },
      {
        path: 'materi',
        name: 'education-media',
        component: () => import('./views/EducationMediaView.vue'),
        meta: {
          title: 'Video & Artikel Edukasi Mitigasi Bencana',
          description:
            'Kumpulan video edukasi resmi PVMBG & MAGMA Indonesia serta artikel mitigasi gunung api, tingkat aktivitas Level I–IV, dan penyelidikan gerakan tanah.',
          keywords:
            'video edukasi MAGMA Indonesia, tingkat aktivitas gunung api Level I IV, tipe gunung api Indonesia, mitigasi bencana PVMBG',
          ogImage: '/images/main/gunung.jpg',
          pillar: 'education',
          fullWidth: false,
        },
      },
    ],
  },
]
