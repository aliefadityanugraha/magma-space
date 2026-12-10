export default [
  {
    path: '/edukasi',
    name: 'education-home',
    component: () => import('./views/EducationHomeView.vue'),
    meta: {
      title: 'Edukasi Kesiapsiagaan',
      pillar: 'education',
    },
  },
  {
    path: '/edukasi/simulasi',
    name: 'education-simulation',
    component: () => import('./views/SimulationView.vue'),
    meta: {
      title: 'Simulasi Skenario',
      pillar: 'education',
    },
  },
  {
    path: '/edukasi/tas-siaga',
    name: 'education-bag',
    component: () => import('./views/EmergencyBagView.vue'),
    meta: {
      title: 'Tas Siaga Bencana',
      pillar: 'education',
    },
  },
]
