export default [
  {
    path: '/',
    name: 'information',
    alias: '/informasi',
    component: () => import('./views/InformationView.vue'),
    meta: {
      title: 'Peta Siaga — Informasi Kebencanaan Geologi Indonesia',
      pillar: 'information',
      fullWidth: true,
    },
  },
]
