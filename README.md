# ./

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

## Sumber Data, Basemap & Lisensi Komponen

### Sumber Data Kebencanaan Resmi
- **MAGMA Indonesia, PVMBG (Badan Geologi — Kementerian ESDM)**:
  - Data aktivitas gunung api, laporan VAR, VEN, VONA, gempa bumi & tsunami, gerakan tanah, visual/CCTV resmi, serta kesadaran lokasi publik melalui **MAGMA OPEN API v2** (menggunakan cache lokal TTL 10 menit, tanpa polling otomatis, dan tanpa menyimpan secret key di frontend).
  - Layer poligon kebencanaan resmi melalui **WMS PVMBG (`pmbgi:*`)** (`KRB_GA_2023_KSP`, `ga_rek`, `zkgt_indonesia`, `krb_gempa_bumi_indonesia`, `krb_tsunami_indonesia`, `peta_potensi_tsunami_indonesia`).
- **Penafian:** *Aplikasi ini bukan kanal peringatan resmi PVMBG.* Seluruh informasi disajikan sebagai media informasi dan edukasi kesiapsiagaan berdasarkan rujukan resmi `magma.esdm.go.id`.

### Peta Dasar (Basemap)
1. **Esri World Imagery (Satelit — Default)** — Esri Terms of Use (layanan publik gratis dengan atribusi: `© Esri, Maxar, Earthstar Geographics`).
2. **OpenTopoMap (Topografi)** — Lisensi **CC-BY-SA** (`© OpenTopoMap (CC-BY-SA) · © OpenStreetMap contributors`, dikunci pada `maxNativeZoom: 15`).
3. **OpenStreetMap (OSM)** — Lisensi **ODbL** (`© OpenStreetMap contributors (ODbL)`).

### Library & Ikon Open-Source
- **Vue 3** (`^3.5.13`) — MIT License
- **Vue Router** (`^4.5.0`) — MIT License
- **Pinia** (`^2.3.1`) — MIT License
- **Leaflet** (`^1.9.4`) — BSD-2-Clause License
- **Tailwind CSS** (`^4.0.0`) — MIT License
- **Axios** (`^1.7.9`) — MIT License
- **Google Material Symbols** — Apache-2.0 License
- **Komponen UI & Kartografi Internal (tanpa dependensi eksternal baru):** `useBreakpoint.js` (composable breakpoint mobile-first), `BottomSheet.vue` (sheet 3 posisi dengan pointer drag, aksesibilitas keyboard, `100dvh`, dan safe-area inset), `CompassRose.vue` (kompas SVG inline interaktif sinkron azimuth kamera Three.js), `RincianDrawer.vue` (panel rincian data VAR/Parameter/Simulasi di dalam halaman Edukasi dengan focus trap & sinkronisasi query `?rincian=`), dan `SimulationDisclaimerModal.vue` (modal "Tentang simulasi ini" dengan focus trap dan penanda kunjungan pertama di `localStorage`).
