# MAGMA SPACE

Aplikasi web progresif (PWA) untuk pemantauan aktivitas kebencanaan geologi Indonesia, simulasi edukasi 3D, dan koordinasi rute evakuasi berbasis data resmi **PVMBG / MAGMA Indonesia (Kementerian ESDM)**.

![Tampilan MAGMA SPACE](./screenshot.png)

## Fitur Utama

- **Beranda (`/`)** — Ringkasan status gunung api dan gempa terkini, pencarian cepat zona bahaya desa/GPS, serta pintasan ke seluruh modul.
- **Peta & Pantauan (`/informasi`)** — Peta interaktif Leaflet untuk 69+ gunung api aktif, laporan VAR/VEN/VONA, kegempaan 24 jam, gerakan tanah, layer WMS Kawasan Rawan Bencana (KRB) PVMBG, serta fitur **Cek Desa** terhadap radius bahaya.
- **Edukasi & Simulasi 3D (`/edukasi/*`)**
  - **Simulasi Multi-Bahaya 3D (`/edukasi/simulasi`)** — Visualisasi 3D erupsi gunung api, gerakan tanah, serta gempa bumi & tsunami berdasarkan data laporan PVMBG.
  - **Glosarium Geologi 3D (`/edukasi/glosarium`)** — Diorama 3D 12 fenomena geologi dan kamus istilah kebencanaan.
  - **Tas Siaga Bencana 3D (`/edukasi/tas-siaga`)** — Panduan 3D interaktif 11 perlengkapan darurat standar BPBD dengan checklist pribadi yang tersimpan di perangkat.
  - **Video & Artikel Edukasi (`/edukasi/materi`)** — Kumpulan video edukasi dan artikel mitigasi kebencanaan dengan mode baca layar penuh dan bookmark luring.
- **Evakuasi & Posko (`/evakuasi`)** — Deteksi posisi GPS terhadap zona bahaya, notifikasi status zona rawan/aman, rute evakuasi tercepat menuju titik kumpul/estimasi luar radius KRB, tombol buka langsung di Google Maps, berbagi lokasi darurat real-time (Firebase Auth + RTDB, retensi maksimal 24 jam), serta paket siaga luring (kontak darurat 112, BNPB, BPBD, Basarnas).
- **PWA Offline-First** — Dapat dipasang langsung di Android, iOS, Windows, dan macOS dengan cache aset dan data penting agar tetap dapat diakses saat jaringan terganggu.

## Teknologi

- **Frontend:** Vue 3 (`<script setup>`), Vite, Vue Router, Pinia, Tailwind CSS v4
- **Peta & Visualisasi 3D:** Leaflet, Three.js, GSAP
- **Autentikasi & Real-time:** Firebase Auth (Email/Password & Google Sign-In), Backend Fastify + Firebase Realtime Database
- **PWA & Deploy:** `vite-plugin-pwa` (Workbox), Vercel Serverless Function (`api/magma.js`)

## Struktur Proyek

```text
├── api/
│   └── magma.js                  # Proxy server-side untuk MAGMA API v2 di Vercel
├── public/                       # Aset statis, ikon PWA, robots.txt, sitemap.xml
└── src/
    ├── app/                      # Router & layout utama
    ├── composables/              # PWA offline sync & deteksi jaringan
    ├── features/
    │   ├── information/          # Peta pemantauan, layer WMS, Cek Desa
    │   ├── education/            # Simulasi 3D, Glosarium 3D, Tas Siaga 3D, Materi
    │   └── evacuation/           # Rute evakuasi, titik kumpul, share lokasi darurat
    ├── shared/                   # Navbar, klien API, komponen bersama
    └── views/                    # Halaman Beranda (LandingView)
```

## Menjalankan Secara Lokal

### 1. Instalasi Dependensi

```bash
npm install
```

### 2. Konfigurasi Environment

Salin `.env.example` menjadi `.env`, lalu isi variabel yang dibutuhkan:

```env
# Token MAGMA Open API v2 (hanya dipakai di server proxy, tidak diekspos ke browser)
MAGMA_BEARER_TOKEN=

# Backend Evakuasi (dev proxy)
VITE_EVAC_API_BASE=
VITE_EVAC_API_PROXY_TARGET=https://magma.pfspace.my.id

# Firebase Web SDK (untuk login di halaman /evakuasi)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_DATABASE_URL=
```

### 3. Perintah Pengembangan & Build

```bash
# Menjalankan server development (http://127.0.0.1:5173)
npm run dev

# Build produksi
npm run build

# Pratinjau hasil build
npm run preview
```

## Deploy ke Vercel

Konfigurasi routing SPA, header keamanan, cache aset, serta proxy `/api/v1/*` dan `/api/v2/*` sudah diatur di `vercel.json` dan `api/magma.js`. Sebelum deploy, pastikan variabel `MAGMA_BEARER_TOKEN` dan seluruh `VITE_FIREBASE_*` telah ditambahkan pada **Settings → Environment Variables** di proyek Vercel (tanpa tanda kutip).

## Sumber Data & Atribusi

- **MAGMA Indonesia — PVMBG, Badan Geologi (Kementerian ESDM):** Data gunung api, VAR, VEN, VONA, gempa bumi, gerakan tanah, visual kawah, serta layer WMS kebencanaan (`KRB_GA_2023_KSP`, `ga_rek`, `zkgt_indonesia`, `krb_gempa_bumi_indonesia`, `krb_tsunami_indonesia`, `peta_potensi_tsunami_indonesia`).
- **Basemap:** Esri World Imagery (`© Esri, Maxar, Earthstar Geographics`), OpenTopoMap (`© OpenTopoMap CC-BY-SA`), dan OpenStreetMap (`© OpenStreetMap contributors ODbL`).
- **Ikon:** Google Material Symbols (Apache-2.0).

> **Catatan:** Aplikasi ini bukan kanal peringatan resmi PVMBG. Seluruh informasi disajikan untuk membantu akses informasi publik dan edukasi kesiapsiagaan; selalu ikuti arahan resmi PVMBG dan BPBD setempat saat kondisi darurat.
