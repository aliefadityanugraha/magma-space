<div align="center">

![Banner MAGMA SPACE — Pantau, Pelajari, Evakuasi](docs/assets/hero-landing.png)

# MAGMA SPACE — Peta Siaga

Platform literasi kebencanaan geologi, visualisasi 3D interaktif, dan koordinasi rute evakuasi berbasis data terbuka MAGMA Indonesia (PVMBG).

![Vue 3](https://img.shields.io/badge/Vue-3.5.13-18181B?style=flat-square&logo=vuedotjs&logoColor=FEBC2C)
![Vite](https://img.shields.io/badge/Vite-5.4.21-18181B?style=flat-square&logo=vite&logoColor=FEBC2C)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0.0-18181B?style=flat-square&logo=tailwindcss&logoColor=FEBC2C)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9.4-18181B?style=flat-square&logo=leaflet&logoColor=FEBC2C)
![Three.js](https://img.shields.io/badge/Three.js-0.170.0-18181B?style=flat-square&logo=threedotjs&logoColor=FEBC2C)
![PWA Ready](https://img.shields.io/badge/PWA-Offline_Ready-B45309?style=flat-square)
![MAGMA API Hackathon 2026](https://img.shields.io/badge/MAGMA_API_Hackathon-2026-FEBC2C?style=flat-square&labelColor=18181B)

[Pratinjau Visual](#pratinjau-visual) · [Peta Fitur & Rute](#peta-fitur--rute-aplikasi) · [Arsitektur](#arsitektur-sistem--alur-data) · [Instalasi](#instalasi--menjalankan-secara-lokal) · [Kepatuhan Data](#kepatuhan-data--prinsip-informasi-publik) · [Tim](#tim-pengembang-atribusi-data--bantuan-darurat)

</div>

> [!IMPORTANT]
> **Sumber: MAGMA Indonesia, PVMBG.** Aplikasi ini bukan kanal peringatan resmi PVMBG. Seluruh keputusan evakuasi darurat di lapangan wajib mengikuti arahan resmi PVMBG, Badan Geologi, BNPB, dan BPBD setempat.

---

## Ringkasan & Latar Belakang

Masyarakat yang tinggal di kawasan rawan geologi Indonesia sering kali menghadapi informasi teknis yang tersebar di berbagai portal—mulai dari laporan aktivitas gunung api (VAR/VONA), data kegempaan, laporan gerakan tanah, hingga lokasi titik kumpul evakuasi. Ketika kondisi darurat atau jaringan seluler melemah, akses cepat terhadap informasi faktual menjadi krusial.

**MAGMA SPACE (Peta Siaga)** menyatukan pemantauan multi-bahaya, edukasi kesiapsiagaan 3D, pencarian jarak faktual desa/GPS, dan panduan evakuasi dalam satu aplikasi web modern yang ringan dan siap digunakan tanpa koneksi internet stabil (PWA *offline-first*).

**Nilai Utama Platform:**

- **Pemantauan Multi-Bahaya Terpadu:** Peta interaktif gunung api aktif, episenter gempa bumi, layer WMS Kawasan Rawan Bencana (KRB) PVMBG, dan laporan gerakan tanah.
- **Pencarian Jarak Faktual Desa & GPS:** Pengukuran jarak dari desa atau koordinat GPS pengguna ke puncak gunung api terdekat dan zona KRB resmi.
- **Edukasi Kebencanaan 3D Interaktif:** Diorama geologi 3D (gunung api, gerakan tanah, gempa & tsunami), panduan Tas Siaga 72 Jam 3D, serta glosarium 180 istilah geologi.
- **Siap Offline (PWA):** Service Worker Workbox menyimpan app shell, aset edukasi, dan cache API agar informasi penting tetap dapat dibuka saat sinyal terputus.

---

## Pratinjau Visual

### Cuplikan Demo Fitur

> [!NOTE]
> File pratinjau di bawah menampilkan tangkapan poster dari klip demo `.webm` (`public/videos/`). Anda dapat menukar tautan ini ke `.gif` hasil konversi `ffmpeg` bila dibutuhkan.

| Beranda & Cek Lokasi Desa (`/`) | Peta & Pantauan Multi-Bahaya (`/informasi`) |
| :---: | :---: |
| ![Demo Beranda](docs/assets/demo-beranda.png) | ![Demo Peta](docs/assets/demo-peta.png) |
| **Cek Zona Lokasi:** Pencarian desa dan deteksi jarak faktual ke gunung api terdekat. | **Peta Multi-Bahaya:** Filter status gunung api, layer KRB WMS, dan panel laporan VAR. |

| Simulasi Multi-Bahaya 3D (`/edukasi/simulasi`) | Tas Siaga 72 Jam 3D (`/edukasi/tas-siaga`) |
| :---: | :---: |
| ![Demo Simulasi 3D](docs/assets/demo-simulasi-3d.png) | ![Demo Tas Siaga 3D](docs/assets/demo-tas-siaga-3d.png) |
| **Diorama 3D:** Visualisasi gunung api, longsor, dan gempa-tsunami berbasis data resmi. | **Tas Siaga 3D:** Penataan interaktif 11 perlengkapan darurat standar 72 jam. |

| Rute Evakuasi & Posko (`/evakuasi`) | |
| :---: | :---: |
| ![Demo Evakuasi](docs/assets/demo-evakuasi.png) | |
| **Evakuasi & Kontak 112:** Pemetaan rute menuju titik kumpul terverifikasi dan akses darurat. | |

<!--
Opsional — Video Demo Penuh:
Jika Anda mengunggah video .mp4 langsung ke kolom deskripsi GitHub (drag-and-drop) atau YouTube,
tempelkan URL video tersebut di bagian ini agar dapat diputar langsung di halaman repositori.
-->

### Galeri Screenshot Halaman (Desktop `1440x810`)

| Pemantauan Geologi (`/` — Section 2) | Inovasi & Cek Desa (`/` — Section 3) |
| :---: | :---: |
| ![Monitoring 2:1:1](docs/assets/landing-monitoring.png) | ![Tilt Stack & Cek Desa](docs/assets/landing-mitigasi.png) |

| Dukungan PWA Offline (`/` — Section 4) | Peta Multi-Bahaya (`/informasi`) |
| :---: | :---: |
| ![PWA Dark Section](docs/assets/landing-pwa.png) | ![Halaman Informasi](docs/assets/page-informasi.png) |

| Simulasi Diorama 3D (`/edukasi/simulasi`) | Tas Siaga 72 Jam 3D (`/edukasi/tas-siaga`) |
| :---: | :---: |
| ![Halaman Simulasi 3D](docs/assets/page-simulasi-3d.png) | ![Halaman Tas Siaga 3D](docs/assets/page-tas-siaga-3d.png) |

| Rute Evakuasi (`/evakuasi`) | Tentang MAGMA SPACE (`/tentang`) |
| :---: | :---: |
| ![Halaman Evakuasi](docs/assets/page-evakuasi.png) | ![Halaman Tentang](docs/assets/page-tentang.png) |

### Tampilan Mobile Responsif (`390x844`)

| Beranda Mobile (`/`) | Peta & Pantauan Mobile (`/informasi`) |
| :---: | :---: |
| <img src="docs/assets/mobile-landing.png" alt="Beranda Mobile" width="280" /> | <img src="docs/assets/mobile-informasi.png" alt="Peta Mobile" width="280" /> |

---

## Peta Fitur & Rute Aplikasi

Seluruh rute didefinisikan melalui `src/app/router/index.js` beserta modul rute per fitur dengan *lazy-loading* dan prefetch saat hover/idle:

| Rute | Halaman | Fitur Utama | Status Offline |
| :--- | :--- | :--- | :--- |
| `/` | Beranda (`LandingView`) | Hero editorial, kartu monitoring 2:1:1, *TiltStackScroll* pratinjau fitur, pencarian Cek Desa/GPS, informasi PWA | Tersedia (App Shell) |
| `/informasi` | Peta & Pantauan (`InformationView`) | Peta gunung api aktif, filter level I–IV, layer WMS KRB PVMBG, tab Cek Desa, kegempaan 24 jam, profil VAR/VONA, ekspor kartu PNG WhatsApp & cetak A4 | Tersedia (Cache TTL + Runtime Cache) |
| `/edukasi` | Pengarah Edukasi (`EducationHomeView`) | Pengarah otomatis (*redirect*) ke `/edukasi/glosarium` | Tersedia |
| `/edukasi/glosarium` | Glosarium Geologi 3D (`GlossaryView`) | Eksplorasi diorama 3D 12 fenomena geologi & kamus istilah vulkanologi, gempa, tsunami, serta gerakan tanah | Tersedia |
| `/edukasi/simulasi` | Simulasi Multi-Bahaya 3D (`DisasterSimulationView`) | Simulasi 3D interaktif gunung api, gerakan tanah/longsor, dan gempa bumi/tsunami dengan badge parameter resmi | Tersedia |
| `/edukasi/tas-siaga` | Tas Siaga Bencana 3D (`EmergencyBagView`) | Model 3D Tas Siaga 72 Jam (tampilan luar, POV isi tas, breakdown) + checklist 11 perlengkapan darurat | Tersedia (`localStorage`) |
| `/edukasi/materi` | Materi Edukasi (`EducationMediaView`) | Video edukasi dan artikel mitigasi kebencanaan geologi | Tersedia (Sebagian Online Video) |
| `/evakuasi` | Rute Evakuasi (`EvacuationView`) | Peta rute menuju titik kumpul terverifikasi, filter posko, akses panggilan darurat `112`, dan berbagi lokasi darurat | Tersedia (Cache Peta & Data Lokal) |
| `/evakuasi/logistik` | Logistik & Akses (`LogisticsAccessView`) | Pemantauan jalur distribusi logistik darurat dan akses wilayah untuk koordinasi relawan | Tersedia |
| `/tentang` | Tentang Platform (`AboutView`) | Diorama 3D hero interaktif, empat pilar ekosistem Peta Siaga, prinsip data publik, dan profil tim pengembang | Tersedia |

---

## Arsitektur Sistem & Alur Data

```mermaid
flowchart LR
  U["Pengguna (Desktop / Mobile / PWA)"] --> R["Vue Router & Views"]
  R --> P["Pinia Store + Cache TTL / sessionStorage"]
  P --> API["MAGMA Indonesia / PVMBG Open API & Layer WMS"]
  P --> EV["Backend Evakuasi & Firebase Auth (Opsional)"]
  R --> V1["Leaflet Map Engine (Esri / OpenTopoMap / OSM + WMS)"]
  R --> V2["Three.js WebGL Diorama & Tas Siaga 3D"]
  R --> V3["Canvas Export (Kartu WhatsApp PNG & Cetak A4)"]
  SW["Workbox Service Worker (PWA)"] -.-> U
  SW -.-> P
```

---

## Tech Stack Lengkap

Seluruh versi paket di bawah diambil langsung dari `package.json`:

| Kategori | Paket / Teknologi | Versi (`package.json`) | Peran dalam Aplikasi |
| :--- | :--- | :--- | :--- |
| **Core** | `vue` | `^3.5.13` | Framework UI Composition API (`<script setup>`) |
| **Core** | `axios` | `^1.7.9` | Klien HTTP untuk konsumsi API melalui proxy / endpoint terkonfigurasi |
| **UI & Styling** | `tailwindcss` / `@tailwindcss/vite` | `^4.0.0` | Utility-first styling, layout responsif, dan tema desain MAGMA SPACE |
| **UI & Styling** | `gsap` | `^3.12.7` | Dukungan animasi terarah pada komponen interaktif |
| **Peta & 3D** | `leaflet` | `^1.9.4` | Peta interaktif multi-bahaya, marker gunung/gempa, radius, dan layer WMS |
| **Peta & 3D** | `three` | `^0.170.0` | Engine WebGL untuk Simulasi 3D, Glosarium 3D, dan Tas Siaga 3D |
| **State & Routing** | `pinia` | `^2.3.1` | State management terpusat dan cache data antar-halaman |
| **State & Routing** | `vue-router` | `^4.5.0` | Routing SPA, lazy-loading chunk, dan manajemen meta SEO per rute |
| **Offline & Auth** | `vite-plugin-pwa` | `^0.21.1` | Generasi Service Worker Workbox, precache app shell, dan runtime caching |
| **Offline & Auth** | `firebase` | `^11.0.0` | Autentikasi opsional (Email/Password & Google Sign-In) pada alur evakuasi |
| **Tooling** | `vite` | `^5.4.21` | Bundler pengembangan & produksi dengan code-splitting manual chunks |
| **Tooling** | `@vitejs/plugin-vue` | `^5.2.1` | Kompilasi Single File Component (`.vue`) |
| **Tooling** | `prettier` | `^3.4.2` | Pemformatan kode konsisten di direktori `src/` |

---

## Optimasi Performa, Caching & Keamanan

- **Cache TTL Pinia & `sessionStorage`:** Data gunung api, laporan VAR/VONA, dan gempa disimpan sementara pada store/storage agar perpindahan halaman, pan, dan zoom peta tidak memicu request berulang ke API.
- **Pembatasan Zoom WMS & Cache Browser:** Layer WMS KRB PVMBG dipanggil sesuai batas zoom dan memanfaatkan cache browser serta strategi *runtime caching* Workbox (`CacheFirst` untuk media PVMBG & gambar lokal, `NetworkFirst` dengan timeout 5 detik untuk endpoint API).
- **Pemutar Video Demo Hemat Bandwidth (`LightweightDemoVideo.vue`):** Menggunakan `preload="none"` saat tidak aktif, `IntersectionObserver` untuk *auto-pause* ketika video keluar dari layar, serta fallback otomatis ke gambar poster `.png` apabila `prefers-reduced-motion: reduce` atau mode hemat data (`navigator.connection.saveData`) aktif.
- **Keamanan Sisi Klien:** Tidak ada kredensial `secret_key`, token stakeholder, maupun pemanggilan `/api/login/stakeholder` atau `GetCapabilities` di bundle frontend. Token proxy server dev (`MAGMA_BEARER_TOKEN`) dibaca khusus oleh server Vite tanpa prefiks `VITE_` agar tidak pernah masuk ke hasil build browser.

---

## Kepatuhan Data & Prinsip Informasi Publik

Seluruh tampilan informasi pada MAGMA SPACE mematuhi standar keterbukaan data kebencanaan geologi:

1. **Keutuhan Teks Resmi PVMBG:** Narasi `rekomendasi`, `visual`, `klimatologi`, `gempa`, `analisis geologi`, dan `gerakan tanah` ditampilkan utuh tanpa mengubah makna resmi.
2. **Tanpa Prediksi & Tanpa Skor:** Aplikasi tidak menampilkan angka prakiraan jarak abu/kerusakan, skor kerentanan buatan, ataupun label klaim kondisi tertentu di luar data faktual.
3. **Atribusi & Penafian Utuh:** Setiap halaman data menyertakan atribusi `Sumber: MAGMA Indonesia, PVMBG`, kode/waktu laporan resmi, serta penafian `Aplikasi ini bukan kanal peringatan resmi PVMBG.` secara lengkap tanpa terpotong.
4. **Pemisahan Stempel Waktu:** Waktu laporan resmi PVMBG dipisahkan secara jelas dari waktu sinkronisasi cache lokal aplikasi.
5. **Tanpa Aset Instansi:** Aplikasi tidak menggunakan atau menautkan logo resmi ESDM, PVMBG, maupun Badan Geologi.

---

## Instalasi & Menjalankan Secara Lokal

### Prasyarat

- **Node.js** versi 18+ atau 20+ (LTS) beserta **npm**.

### Langkah Menjalankan

1. **Clone repositori** (atau *fork* terlebih dahulu ke akun GitHub Anda):

```bash
git clone https://github.com/hafistafrizal/magma-space.git
cd magma-space
```

2. **Instal dependensi:**

```bash
npm install
```

3. **Konfigurasi variabel environment (opsional untuk pengembangan proxy & Firebase):**

Salin file contoh `.env.example` menjadi `.env.local`:

```bash
cp .env.example .env.local
```

Daftar variabel yang tersedia di `.env.example`:

- `MAGMA_BEARER_TOKEN` — Token proxy server-side Vite (tanpa prefiks `VITE_`, tidak masuk ke bundle klien)
- `VITE_EVAC_API_BASE` — Base URL HTTPS backend evakuasi untuk produksi (kosongkan di mode dev agar memakai proxy `/api/v1`)
- `VITE_EVAC_API_PROXY_TARGET` — Target proxy lokal backend evakuasi saat pengembangan
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_DATABASE_URL` — Konfigurasi opsional Firebase Web SDK untuk autentikasi fitur evakuasi

4. **Jalankan server pengembangan lokal:**

```bash
npm run dev
```

Aplikasi akan berjalan secara default di `http://127.0.0.1:5173`.

5. **Build produksi & pratinjau lokal:**

```bash
npm run build
npm run preview
```

Untuk merapikan format kode di `src/`:

```bash
npm run format
```

---

## Struktur Direktori Proyek

```text
magma-space/
├── docs/
│   └── assets/                  # Banner, screenshot desktop/mobile, dan poster demo
├── public/
│   ├── images/                  # Gambar utama, ikon, dan foto tim
│   ├── videos/                  # Klip demo mikro (.webm & poster .png)
│   ├── pwa-192x192.png          # Ikon manifest PWA
│   └── pwa-512x512.png          # Ikon manifest PWA
├── src/
│   ├── app/
│   │   └── router/              # Konfigurasi Vue Router, lazy-loading & meta SEO
│   ├── composables/             # Hook PWA offline sync, IntersectionObserver, dll.
│   ├── features/
│   │   ├── about/               # Halaman Tentang & diorama hero 3D
│   │   ├── education/           # Simulasi 3D, Glosarium 3D, Tas Siaga 3D & Materi
│   │   ├── evacuation/          # Peta rute evakuasi, posko, logistik & kontak darurat
│   │   └── information/         # Peta multi-bahaya, filter KRB, Cek Desa & laporan VAR
│   ├── shared/
│   │   ├── api/endpoints/       # Definisi endpoint MAGMA & autentikasi
│   │   ├── components/          # Navbar, BottomSheet, LightweightDemoVideo, Roster
│   │   └── stores/              # Pinia store & manajemen cache TTL
│   └── views/
│       └── LandingView.vue      # Halaman Beranda utama
├── .env.example                 # Template variabel environment
├── package.json                 # Daftar paket & script npm
├── vite.config.js               # Konfigurasi Vite, proxy API & Workbox PWA
└── README.md
```

---

## Panduan Kontribusi (Alur Branch & PR)

1. Lakukan **Fork** repositori ini ke akun GitHub Anda, lalu clone hasil fork tersebut.
2. Buat branch fitur baru dari `main` dengan penamaan yang jelas, misalnya:
   ```bash
   git checkout -b feat/nama-fitur
   ```
3. Lakukan perubahan kode dan pastikan `npm run build` berjalan sukses dengan **0 error**.
4. Pastikan file rahasia (`.env.local`) maupun file log/sementara tidak ikut ter-commit.
5. Push branch Anda dan buka **Pull Request** ke branch `main` menggunakan opsi *Create a merge commit* agar riwayat kontribusi tercatat rapi.

---

## Tim Pengembang, Atribusi Data & Bantuan Darurat

### Tim Pengembang

Data di bawah merujuk pada daftar tim di `src/shared/components/DeveloperRosterSection.vue` (Universitas Dian Nuswantoro · Kediri, Jawa Timur):

| No | Nama | Peran | Fokus Utama |
| :---: | :--- | :--- | :--- |
| `01` | Alief Aditya Nugraha | Backend, 3D & Data API Engineer | Layanan backend Peta Siaga, integrasi data terbuka PVMBG, serta pemodelan diorama 3D gunung api dan Tas Siaga 72 Jam |
| `02` | Tedo Haris Candra | UI/UX Designer & System Architect | Sistem desain antarmuka Peta Siaga, arsitektur informasi responsif, serta alur interaksi modul edukasi |
| `03` | Moch. Misbach Hafist Afrizal | GIS Developer & Mitigation Researcher | Peta interaktif multi-bahaya, integrasi layer KRB & Cek Desa, rute evakuasi, serta kurasi 180 istilah geologi dan kepatuhan data publik |

### Atribusi Sumber Data & Peta Dasar

- **Data Kebencanaan Geologi:** Sumber: MAGMA Indonesia, PVMBG (Badan Geologi, Kementerian ESDM RI).
- **Lapisan Peta Dasar (Leaflet):** Esri World Imagery (`ArcGIS`), OpenTopoMap (`CC-BY-SA`), dan OpenStreetMap contributors (`ODbL`).

### Nomor Bantuan Darurat Nasional Indonesia

| Layanan | Nomor Darurat |
| :--- | :---: |
| Layanan Panggilan Darurat Nasional | `112` |
| BNPB Pusdalops | `117` |
| Basarnas (SAR) | `115` |
| Ambulans Kemenkes | `119` |

### Lisensi

Repositori ini belum menyertakan file `LICENSE` secara eksplisit. Hubungi pemilik repositori untuk informasi hak cipta dan ketentuan penggunaan ulang kode.
