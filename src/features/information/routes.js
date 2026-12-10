export default [
  {
    path: '/informasi',
    name: 'information',
    component: () => import('./views/InformationView.vue'),
    meta: {
      title: 'Informasi Geologi',
      pillar: 'information',
    },
  },
]
