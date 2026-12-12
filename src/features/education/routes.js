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
          title: 'Glosarium Interaktif',
          pillar: 'education',
        },
      },
      {
        path: 'simulasi',
        name: 'education-simulation',
        component: () => import('./views/DisasterSimulationView.vue'),
        meta: {
          title: 'Simulasi Multi-Bahaya Geologi',
          pillar: 'education',
        },
      },
      {
        path: 'tas-siaga',
        name: 'education-bag',
        component: () => import('./views/EmergencyBagView.vue'),
        meta: {
          title: 'Tas Siaga Bencana',
          pillar: 'education',
        },
      },
      {
        path: 'materi',
        name: 'education-media',
        component: () => import('./views/EducationMediaView.vue'),
        meta: {
          title: 'Video & Artikel Edukasi',
          pillar: 'education',
          fullWidth: false,
        },
      },
    ],
  },
]
