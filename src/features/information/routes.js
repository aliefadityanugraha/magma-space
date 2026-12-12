export default [
  {
    path: '/informasi',
    name: 'information',
    component: () => import('./views/InformationView.vue'),
    meta: {
      title: 'Peta Siaga — Informasi Kebencanaan Geologi Indonesia',
      pillar: 'information',
      fullWidth: true,
    },
  },
]
