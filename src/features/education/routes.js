export default [
  {
    path: '/edukasi',
    component: () => import('./views/EducationHomeView.vue'),
    redirect: { name: 'education-glossary' },
    meta: {
      title: 'Edukasi Kesiapsiagaan',
      pillar: 'education',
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
        component: () => import('./views/VolcanoSimulationView.vue'),
        meta: {
          title: 'Simulasi Aktivitas Gunung Api',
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
    ],
  },
]
