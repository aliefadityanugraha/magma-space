import { areaGeo } from '../utils/geoHelpers'

export const BASEMAPS = [
  {
    key: 'Peta Jalan',
    attr: 'Peta © Esri World Street',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
  },
  {
    key: 'Topografi',
    attr: 'Peta © Esri World Topo',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
  },
  {
    key: 'Peta Terang',
    attr: 'Peta © Esri Light Gray',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16,
  },
]

export const VOLCANOES = [
  {
    ga_code: 'SMR',
    ga_nama_gapi: 'Semeru',
    ga_kab_gapi: 'Malang, Lumajang, Probolinggo, Pasuruan',
    ga_prov_gapi: 'Jawa Timur',
    ga_elev_gapi: 3676,
    ga_lat_gapi: -8.108,
    ga_lon_gapi: 112.92,
    ga_status: 3,
    levelName: 'Level III (Siaga)',
    since: '2026-07-15',
    radiusKm: 5,
    sectorNote: '13 km Besuk Kobokan',
    has_vona: true,
    vonaCode: 'ORANGE',
    distanceFromUser: '± 112 km dari Anda',
    windDirLabel: 'Selatan – Barat Daya',
    windDeg: 202,
    weatherShort: 'Cerah – Berawan',
    tempShort: '22.0–28.0°C',
    fogShort: 'Kabut 0–II',
    laporan_terakhir: {
      noticenumber: '202612050600',
      tanggal: '2026-12-05',
      dibuat_oleh: 'Liswanto, A.P.',
      visual: {
        deskripsi: 'Gunung api tertutup Kabut 0-II. Asap kawah tidak teramati.',
        lainnya: 'NIHIL',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga berawan, angin lemah ke arah selatan dan barat daya. Suhu udara sekitar 22.0-28.0°C.',
      },
      gempa: {
        deskripsi: [
          '22 kali gempa Letusan/Erupsi dengan amplitudo 11.0-25.0 mm, dan lama gempa 94.0-147.0 detik.',
          '2 kali gempa Hembusan dengan amplitudo 3.0-9.0 mm dan lama gempa 42.0-46.0 detik.',
        ],
      },
      rekomendasi:
        '1. Tidak melakukan aktivitas apapun di sektor tenggara di sepanjang Besuk Kobokan, sejauh 13 km dari puncak (pusat erupsi). Di luar jarak tersebut, masyarakat tidak melakukan aktivitas pada jarak 500 meter dari tepi sungai (sempadan sungai) di sepanjang Besuk Kobokan karena berpotensi terlanda perluasan awan panas hingga jarak 17 km dari puncak dan aliran lahar.\n2. Tidak beraktivitas dalam radius 5 Km dari kawah/puncak Gunung Api Semeru karena rawan terhadap bahaya lontaran batu (pijar).\n3. Mewaspadai potensi awan panas, guguran lava, dan lahar di sepanjang aliran sungai/lembah yang berhulu di puncak Gunung Api Semeru, terutama sepanjang Besuk Kobokan, Besuk Bang, Besuk Kembar, dan Besuk Sat.',
    },
    ven: {
      time: '2026-12-05 12:39 WIB',
      summary: 'Visual tertutup kabut · Amplitudo maks 17.0 mm, durasi 82 dtk.',
    },
    varHistory: [
      { date: '05 Des 06:00', status: 'L3', note: '22 gempa Letusan, 2 Hembusan' },
      { date: '05 Des 00:00', status: 'L3', note: '19 gempa Letusan, kolom abu ± 1.000 m' },
      { date: '04 Des 18:00', status: 'L3', note: '14 gempa Letusan, kolom abu ± 1.300 m' },
    ],
    eruptionHistory: [
      {
        date: '05 Des 2026 · 12:39 WIB',
        desc: 'Erupsi terekam seismograf amp. 17.0 mm, durasi 82 dtk.',
      },
      {
        date: '05 Des 2026 · 07:25 WIB',
        desc: 'Kolom abu ± 1.000 m di atas puncak ke arah timur laut.',
      },
      {
        date: '04 Des 2026 · 23:06 WIB',
        desc: 'Kolom abu ± 1.300 m di atas puncak ke arah utara.',
      },
    ],
    regionalLesson:
      'Aliran awan panas dan lahar hujan umumnya mengikuti alur Besuk Kobokan ke sektor tenggara. Hujan deras di puncak dapat memicu lahar hujan secara cepat.',
    profile:
      'Gunung api strato tertinggi di Pulau Jawa (3.676 mdpl) dengan kawah aktif Jonggring Saloko.',
    hazards: ['Awan Panas Guguran', 'Lahar Hujan', 'Lontaran Batu Pijar', 'Hujan Abu'],
  },
  {
    ga_code: 'MER',
    ga_nama_gapi: 'Merapi',
    ga_kab_gapi: 'Boyolali, Sleman, Magelang, Klaten',
    ga_prov_gapi: 'DIY & Jawa Tengah',
    ga_elev_gapi: 2968,
    ga_lat_gapi: -7.542,
    ga_lon_gapi: 110.442,
    ga_status: 3,
    levelName: 'Level III (Siaga)',
    since: '2026-07-15',
    radiusKm: 5,
    sectorNote: '7 km Kali Bebeng/Krasak',
    has_vona: false,
    vonaCode: '—',
    distanceFromUser: '± 265 km dari Anda',
    windDirLabel: 'Timur (Tenang)',
    windDeg: 90,
    weatherShort: 'Cerah – Berawan',
    tempShort: '23.9–27.4°C',
    fogShort: 'Kabut 0–II',
    laporan_terakhir: {
      noticenumber: '202612050600',
      tanggal: '2026-12-05',
      dibuat_oleh: 'Yulianto',
      visual: {
        deskripsi: 'Gunung api terlihat jelas hingga tertutup Kabut 0-II. Asap kawah nihil.',
        lainnya:
          'Teramati 3 kali guguran lava ke arah Barat Daya (Kali Sat/Putih dan Kali Bebeng) jarak luncur maks 1.500 m.',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga berawan, angin tenang ke arah timur. Suhu udara sekitar 23.9-27.4°C. Kelembaban 72.3-97.0%.',
      },
      gempa: {
        deskripsi: [
          '10 kali gempa Guguran dengan amplitudo 2.0-22.0 mm dan lama gempa 28.07-125.69 detik.',
          '6 kali gempa Hybrid/Fase Banyak dengan amplitudo 2.0-29.0 mm dan lama gempa 7.79-20.33 detik.',
          '3 kali gempa Hembusan dengan amplitudo 19.0-31.0 mm dan lama gempa 51.92-72.5 detik.',
          '2 kali gempa Vulkanik Dangkal dengan amplitudo 2.0-14.0 mm dan lama gempa 5.82-13.55 detik.',
        ],
      },
      rekomendasi:
        '1. Potensi bahaya saat ini berupa guguran lava dan awanpanas pada sektor selatan-barat daya meliputi Sungai Boyong sejauh maksimal 5 km, Sungai Bedog, Krasak, Bebeng sejauh maksimal 7 km. Pada sektor tenggara meliputi Sungai Woro sejauh maksimal 3 km dan Sungai Gendol 5 km. Sedangkan lontaran material vulkanik bila terjadi letusan eksplosif dapat menjangkau radius 3 km dari puncak.\n2. Data pemantauan menunjukkan suplai magma masih berlangsung yang dapat memicu terjadinya awanpanas guguran di dalam daerah potensi bahaya.\n3. Masyarakat agar tidak melakukan kegiatan apapun di daerah potensi bahaya.',
    },
    ven: null,
    varHistory: [
      { date: '05 Des 06:00', status: 'L3', note: '3× guguran lava ke Kali Bebeng (1.500 m)' },
      { date: '04 Des 18:00', status: 'L3', note: '12 gempa Guguran, 8 Hybrid' },
    ],
    eruptionHistory: [
      {
        date: '05 Des 2026',
        desc: '3 kali guguran lava pijar ke arah Kali Sat/Putih & Kali Bebeng (1.500 m).',
      },
      { date: 'Maret 2023', desc: 'Awan panas guguran ke sektor barat daya hingga jarak 4 km.' },
    ],
    regionalLesson:
      'Ancaman utama Merapi adalah guguran kubah lava dan awan panas yang mengikuti lembah sungai sektor selatan–barat daya (Boyong, Bedog, Krasak, Bebeng).',
    profile:
      'Gunung api strato paling aktif di Indonesia dengan karakteristik pertumbuhan kubah lava.',
    hazards: ['Awan Panas Guguran', 'Guguran Lava', 'Lahar Hujan', 'Abu Vulkanik'],
  },
  {
    ga_code: 'KRA',
    ga_nama_gapi: 'Anak Krakatau',
    ga_kab_gapi: 'Kabupaten Lampung Selatan',
    ga_prov_gapi: 'Lampung',
    ga_elev_gapi: 157,
    ga_lat_gapi: -6.102,
    ga_lon_gapi: 105.423,
    ga_status: 3,
    levelName: 'Level III (Siaga)',
    since: '2026-07-15',
    radiusKm: 3,
    sectorNote: '3 km dari kawah aktif',
    has_vona: true,
    vonaCode: 'ORANGE',
    distanceFromUser: '± 680 km dari Anda',
    hasHoaxClarification: true,
    hoaxAlerts: [
      {
        letter_number: '1159.Lap/GL.03/BGL/2026',
        date: '04 Jul 2026 · 18:31 UTC',
        author: 'Muhamad Ryan Nuary Firdaus',
        title: 'KONFIRMASI VIDEO HOAKS G. ANAK KRAKATAU TANGGAL 4 JULI 2026',
        claim:
          'Beredar video di media sosial yang diklaim merekam erupsi G. Anak Krakatau dari atas kapal, serta kabar bahwa radius rekomendasi adalah 5 km.',
        fact: 'Video tersebut HOAKS (bukan rekaman erupsi saat ini). Rekomendasi resmi yang berlaku adalah radius 3 km dari pusat erupsi (bukan 5 km). Masyarakat pantai Banten & Lampung harap tenang dan tidak terpancing isu tsunami.',
        tags: ['Hoaks', 'Klarifikasi', 'Himbauan'],
      },
    ],
    windDirLabel: 'Utara – Timur Laut',
    windDeg: 22,
    weatherShort: 'Cerah – Berawan',
    tempShort: '26.7–32.5°C',
    fogShort: 'Kabut 0–III',
    laporan_terakhir: {
      noticenumber: '202607141200',
      tanggal: '2026-07-14',
      dibuat_oleh: 'Deny Mardiono, A.Md.',
      visual: {
        deskripsi:
          'Gunung api terlihat jelas hingga tertutup Kabut 0-III. Asap kawah utama putih tipis tinggi 10-50 m.',
        lainnya: 'Ombak laut tenang',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga berawan, angin lemah hingga sedang ke arah utara dan timur laut. Suhu udara 26.7-32.5°C.',
      },
      gempa: {
        deskripsi: [
          '4 kali gempa Hembusan dengan amplitudo 7.0-19.0 mm dan lama gempa 25.0-47.0 detik.',
          '1 kali gempa Tremor Menerus dengan amplitudo 1.0-18.0 mm, dominan 3.0 mm.',
        ],
      },
      rekomendasi:
        'Masyarakat/pengunjung/wisatawan/pendaki tidak mendekati G. Anak Krakatau atau beraktivitas dalam radius 3 km dari kawah aktif.',
    },
    ven: {
      time: '2026-07-11 23:34 WIB',
      summary: 'Erupsi terekam seismogram amp. 45.0 mm, durasi 20 dtk.',
    },
    varHistory: [
      { date: '14 Jul 12:00', status: 'L3', note: '4 Hembusan, 1 Tremor Menerus (dom. 3 mm)' },
      { date: '14 Jul 06:00', status: 'L3', note: '6 Hembusan, 4 Hybrid' },
    ],
    eruptionHistory: [
      { date: '11 Jul 2026 · 23:34 WIB', desc: 'Erupsi amp. 45.0 mm, durasi 20 dtk.' },
      {
        date: '11 Jul 2026 · 17:10 WIB',
        desc: 'Kolom abu ± 200 m di atas puncak ke arah barat laut.',
      },
    ],
    regionalLesson:
      'Karena berada di perairan Selat Sunda, verifikasi kabar hoaks melalui sumber resmi PVMBG sangat krusial bagi warga pesisir Banten dan Lampung.',
    profile:
      'Gunung api kaldera bawah laut di Selat Sunda yang terus mengalami fase pertumbuhan kerucut.',
    hazards: ['Lontaran Batu Pijar', 'Hujan Abu', 'Gas Vulkanik'],
  },
  {
    ga_code: 'LWK',
    ga_nama_gapi: 'Lewotobi Laki-laki',
    ga_kab_gapi: 'Flores Timur (Larantuka)',
    ga_prov_gapi: 'Nusa Tenggara Timur',
    ga_elev_gapi: 1584,
    ga_lat_gapi: -8.5389,
    ga_lon_gapi: 122.7682,
    ga_status: 3,
    levelName: 'Level III (Siaga)',
    since: '2026-07-15',
    radiusKm: 4,
    sectorNote: '4 km pusat erupsi',
    has_vona: true,
    vonaCode: 'ORANGE',
    distanceFromUser: '± 1.090 km dari Anda',
    windDirLabel: 'Utara – Barat Laut',
    windDeg: 337,
    weatherShort: 'Cerah – Hujan',
    tempShort: '24.3–33.3°C',
    fogShort: 'Kabut 0–II',
    laporan_terakhir: {
      noticenumber: '202612042400',
      tanggal: '2026-12-04',
      dibuat_oleh: 'Emanuel Rofinus Bere',
      visual: {
        deskripsi:
          'Teramati asap kawah utama berwarna putih tipis hingga tebal tinggi 50-200 m dari puncak.',
        lainnya: 'NIHIL',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga hujan, angin lemah ke arah utara dan barat laut. Suhu udara 24.3-33.3°C.',
      },
      gempa: {
        deskripsi: [
          '23 kali Tremor Non-Harmonik dengan amplitudo 2.2-4.4 mm dan lama gempa 60.0-150.0 detik.',
          '18 kali gempa Tektonik Jauh dengan amplitudo 2.2-47.3 mm dan lama gempa 40.0-150.0 detik.',
          '5 kali gempa Vulkanik Dalam dengan amplitudo 2.2-22.2 mm dan lama gempa 11.0-25.0 detik.',
        ],
      },
      rekomendasi:
        '1. Masyarakat di sekitar G. Lewotobi Laki-laki dan pengunjung/wisatawan tidak melakukan aktivitas apapun dalam radius 4 Km dari pusat erupsi.\n2. Mewaspadai potensi banjir lahar hujan pada sungai-sungai yang berhulu di puncak terutama daerah Dulipali, Padang Pasir, Nobo, Nurabelen, Klatanlo, Hokeng Jaya, Boru, Nawakote.',
    },
    ven: {
      time: '2026-07-15 13:25 WITA',
      summary: 'Erupsi terekam amp. 22.2 mm, durasi 102 dtk.',
    },
    varHistory: [
      { date: '04 Des 24:00', status: 'L3', note: '23 Tremor Non-Harmonik, 5 Vulkanik Dalam' },
      { date: '03 Des 24:00', status: 'L3', note: 'Asap kawah 150 m, 14 Tremor' },
    ],
    eruptionHistory: [
      { date: '15 Jul 2026 · 13:25 WITA', desc: 'Erupsi amp. 22.2 mm, durasi 102 dtk.' },
      { date: '15 Jul 2026 · 11:32 WITA', desc: 'Erupsi amp. 14.8 mm, durasi 177 dtk.' },
    ],
    regionalLesson:
      'Saat hujan intensitas tinggi, warga di sekitar alur sungai Dulipali, Hokeng Jaya, dan Boru perlu meningkatkan kewaspadaan terhadap banjir lahar hujan.',
    profile: 'Gunung api kembar aktif di ujung tenggara Pulau Flores, Nusa Tenggara Timur.',
    hazards: ['Lontaran Material Pijar', 'Banjir Lahar Hujan', 'Hujan Abu'],
  },
  {
    ga_code: 'IBU',
    ga_nama_gapi: 'Ibu',
    ga_kab_gapi: 'Halmahera Barat (Jailolo)',
    ga_prov_gapi: 'Maluku Utara',
    ga_elev_gapi: 1325,
    ga_lat_gapi: 1.488,
    ga_lon_gapi: 127.63,
    ga_status: 2,
    levelName: 'Level II (Waspada)',
    since: '2026-07-03',
    radiusKm: 2,
    sectorNote: '3.5 km bukaan utara',
    has_vona: true,
    vonaCode: 'ORANGE',
    distanceFromUser: '± 1.940 km dari Anda',
    windDirLabel: 'Barat',
    windDeg: 270,
    weatherShort: 'Cerah – Berawan',
    tempShort: '24.3–29.0°C',
    fogShort: 'Kabut 0–III',
    laporan_terakhir: {
      noticenumber: 'IBU202607032400',
      tanggal: '2026-07-03',
      dibuat_oleh: 'Richard Chaniago',
      visual: {
        deskripsi:
          'Teramati asap kawah utama putih tipis hingga sedang tinggi 100-200 m dari puncak.',
        lainnya: 'NIHIL',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga berawan, angin sedang ke arah timur laut dan utara. Suhu udara 24.3-29.0°C.',
      },
      gempa: {
        deskripsi: [
          '144 kali gempa Vulkanik Dangkal dengan amplitudo 2.0-28.0 mm dan lama gempa 7.0-21.0 detik.',
          '104 kali gempa Letusan/Erupsi dengan amplitudo 17.0-28.0 mm dan lama gempa 33.0-84.0 detik.',
          '14 kali Harmonik dengan amplitudo 4.0-18.0 mm dan lama gempa 51.0-208.0 detik.',
        ],
      },
      rekomendasi:
        '1. Masyarakat di sekitar G. Ibu dan pengunjung/wisatawan agar tidak beraktivitas di dalam radius 2 km dan perluasan sektoral berjarak 3.5 km ke arah bukaan kawah di bagian utara dari kawah aktif G. Ibu.\n2. Jika terjadi hujan abu, masyarakat disarankan menggunakan masker dan kacamata.',
    },
    ven: {
      time: '2026-12-05 12:33 WIT',
      summary: 'Kolom abu ± 400 m kelabu tebal ke arah barat · Amp. 28.0 mm.',
    },
    varHistory: [{ date: '03 Jul 24:00', status: 'L2', note: '144 Vulkanik Dangkal, 104 Letusan' }],
    eruptionHistory: [
      { date: '05 Des 2026 · 12:33 WIT', desc: 'Kolom abu ± 400 m kelabu tebal ke arah barat.' },
    ],
    regionalLesson:
      'Erupsi periodik menghasilkan hujan abu mengikuti arah angin. Sediakan masker dan tutup tempat penampungan air bersih.',
    profile: 'Gunung api strato aktif di pesisir barat laut Pulau Halmahera.',
    hazards: ['Erupsi Abu Periodik', 'Lontaran Batu Pijar'],
  },
  {
    ga_code: 'BRO',
    ga_nama_gapi: 'Bromo',
    ga_kab_gapi: 'Kab. Probolinggo',
    ga_prov_gapi: 'Jawa Timur',
    ga_elev_gapi: 2329,
    ga_lat_gapi: -7.942,
    ga_lon_gapi: 112.95,
    ga_status: 2,
    levelName: 'Level II (Waspada)',
    since: '2026-07-14',
    radiusKm: 1,
    sectorNote: '1 km kawah aktif',
    has_vona: false,
    vonaCode: '—',
    distanceFromUser: '± 95 km dari Anda',
    windDirLabel: 'Barat – Barat Laut',
    windDeg: 292,
    weatherShort: 'Cerah – Mendung',
    tempShort: '13.0–24.0°C',
    fogShort: 'Kabut 0–II',
    laporan_terakhir: {
      noticenumber: '202612042400',
      tanggal: '2026-12-04',
      dibuat_oleh: 'Budi Marwanto',
      visual: {
        deskripsi:
          'Teramati asap kawah utama putih tipis hingga sedang tinggi sekitar 400 meter dari puncak.',
        lainnya: 'Nihil',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga mendung, angin lemah ke arah barat dan barat laut. Suhu udara 13.0-24.0°C.',
      },
      gempa: {
        deskripsi: [
          '2 kali gempa Low Frequency dengan amplitudo 1.0 mm dan lama gempa 9.0-15.0 detik.',
          '1 kali gempa Tremor Menerus dengan amplitudo 0.5-1.0 mm, dominan 0.5 mm.',
        ],
      },
      rekomendasi:
        '1. Masyarakat di sekitar G. Bromo dan pengunjung/wisatawan/pendaki tidak memasuki kawasan dalam radius 1 km dari kawah aktif G. Bromo.\n2. Mewaspadai terjadinya letusan freatik yang bersifat tiba-tiba dan tanpa didahului oleh gejala-gejala vulkanik yang jelas.',
    },
    ven: null,
    varHistory: [{ date: '04 Des 24:00', status: 'L2', note: 'Asap 400 m, 1 Tremor Menerus' }],
    eruptionHistory: [
      { date: 'Juli 2019', desc: 'Erupsi freatik tiba-tiba dengan kolom abu ± 600 m.' },
    ],
    regionalLesson:
      'Bromo berpotensi mengalami letusan freatik mendadak tanpa tanda pendahuluan jelas; patuhi batas 1 km dari bibir kawah.',
    profile: 'Kerucut gunung api aktif di dalam Kaldera Tengger, Jawa Timur.',
    hazards: ['Letusan Freatik Tiba-tiba', 'Gas Kawah'],
  },
  {
    ga_code: 'MAR',
    ga_nama_gapi: 'Marapi',
    ga_kab_gapi: 'Bukittinggi, Agam, Tanah Datar',
    ga_prov_gapi: 'Sumatera Barat',
    ga_elev_gapi: 2891,
    ga_lat_gapi: -0.381,
    ga_lon_gapi: 100.473,
    ga_status: 2,
    levelName: 'Level II (Waspada)',
    since: '2026-07-14',
    radiusKm: 3,
    sectorNote: '3 km Kawah Verbeek',
    has_vona: false,
    vonaCode: '—',
    distanceFromUser: '± 1.480 km dari Anda',
    windDirLabel: 'Utara – Timur Laut',
    windDeg: 22,
    weatherShort: 'Cerah – Hujan',
    tempShort: '16.9–19.9°C',
    fogShort: 'Kabut 0–III',
    laporan_terakhir: {
      noticenumber: '202612042400',
      tanggal: '2026-12-04',
      dibuat_oleh: 'Asep Antoni',
      visual: {
        deskripsi:
          'Teramati asap kawah utama putih tipis hingga sedang tinggi 50-700 meter dari puncak.',
        lainnya:
          'Ada peningkatan aktivitas kegempaan G. Marapi, agar tetap mematuhi zona rekomendasi.',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga hujan, angin lemah ke arah utara, timur laut dan barat laut. Suhu udara 16.9-19.9°C.',
      },
      gempa: {
        deskripsi: [
          '5 kali gempa Hembusan dengan amplitudo 1.1-2.9 mm dan lama gempa 12.0-22.0 detik.',
          '2 kali gempa Tektonik Jauh dengan amplitudo 1.5-5.3 mm dan lama gempa 94.0-119.0 detik.',
          '1 kali gempa Letusan/Erupsi dengan amplitudo 4.3 mm dan lama gempa 24.0 detik.',
        ],
      },
      rekomendasi:
        '1. Masyarakat di sekitar G. Marapi dan pendaki/pengunjung/wisatawan agar tidak memasuki dan tidak melakukan kegiatan di dalam wilayah radius 3 km dari pusat erupsi (Kawah Verbeek).\n2. Masyarakat yang bermukim di sekitar lembah/bantaran sungai berhulu di puncak G. Marapi agar mewaspadai ancaman bahaya lahar pada musim hujan.',
    },
    ven: {
      time: '2026-12-04 22:10 WIB',
      summary: 'Visual tidak teramati · Amp. maks 4.3 mm, durasi 24 dtk.',
    },
    varHistory: [{ date: '04 Des 24:00', status: 'L2', note: '1 Letusan, 5 Hembusan, asap 700 m' }],
    eruptionHistory: [
      { date: '04 Des 2026 · 22:10 WIB', desc: 'Erupsi amp. 4.3 mm, durasi 24 dtk.' },
    ],
    regionalLesson:
      'Material erupsi di lereng hulu mudah terbawa hujan menjadi banjir lahar dingin di sungai yang berhulu di puncak Marapi.',
    profile: 'Gunung api paling aktif di Pulau Sumatera dengan Kawah Verbeek.',
    hazards: ['Erupsi Eksplosif', 'Banjir Lahar Hujan', 'Hujan Abu'],
  },
  {
    ga_code: 'IJE',
    ga_nama_gapi: 'Ijen',
    ga_kab_gapi: 'Kabupaten Banyuwangi',
    ga_prov_gapi: 'Jawa Timur',
    ga_elev_gapi: 2386,
    ga_lat_gapi: -8.058,
    ga_lon_gapi: 114.242,
    ga_status: 1,
    levelName: 'Level I (Normal)',
    since: '2026-07-14',
    radiusKm: 0.5,
    sectorNote: '500 m bibir kawah',
    has_vona: false,
    vonaCode: '—',
    distanceFromUser: '± 215 km dari Anda',
    windDirLabel: 'Timur – Barat',
    windDeg: 90,
    weatherShort: 'Cerah – Mendung',
    tempShort: '20.0–32.0°C',
    fogShort: 'Kabut 0–III',
    laporan_terakhir: {
      noticenumber: '202612042400',
      tanggal: '2026-12-04',
      dibuat_oleh: 'Ahmad Subhan Nur Fajidi',
      visual: {
        deskripsi: 'Teramati asap kawah utama putih tipis tinggi 50-100 meter dari puncak.',
        lainnya: 'Waspadai Potensi Longsor pada dinding kawah.',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga mendung, angin lemah hingga sedang ke arah timur dan barat. Suhu udara 20.0-32.0°C.',
      },
      gempa: {
        deskripsi: [
          '10 kali gempa Vulkanik Dangkal dengan amplitudo 3.0-36.0 mm dan lama gempa 8.0-16.0 detik.',
          '2 kali gempa Vulkanik Dalam dengan amplitudo 4.0 mm dan lama gempa 10.0 detik.',
          '1 kali Tremor Non-Harmonik dengan amplitudo 3.0 mm dan lama gempa 750.0 detik.',
        ],
      },
      rekomendasi:
        '1) Masyarakat dan pengunjung/wisatawan tidak turun dan mendekati dasar Kawah G. Ijen.\n2) Tidak bermalam/berkemah di kawasan kawah dalam radius 500 m.\n3) Mewaspadai potensi aliran gas CO2 di sepanjang Sungai Banyupait-Banyuputih dan gas beracun di sekitar kawah.',
    },
    ven: null,
    varHistory: [
      { date: '04 Des 24:00', status: 'L1', note: '10 Vulkanik Dangkal, 1 Tremor Non-Harmonik' },
    ],
    eruptionHistory: [
      { date: 'Maret 2018', desc: 'Hembusan gas beracun kawah ke arah aliran Sungai Banyupait.' },
    ],
    regionalLesson:
      'Meskipun berstatus Level I (Normal), kawah Ijen memiliki risiko gas beracun (CO2/SO2) dan longsoran dinding kawah.',
    profile: 'Gunung api dengan danau kawah asam terbesar di dunia di ujung timur Jawa.',
    hazards: ['Gas Beracun Kawah', 'Longsor Dinding Kawah'],
  },
  {
    ga_code: 'DIE',
    ga_nama_gapi: 'Dieng',
    ga_kab_gapi: 'Banjarnegara & Wonosobo',
    ga_prov_gapi: 'Jawa Tengah',
    ga_elev_gapi: 2565,
    ga_lat_gapi: -7.2,
    ga_lon_gapi: 109.92,
    ga_status: 1,
    levelName: 'Level I (Normal)',
    since: '2026-07-14',
    radiusKm: 0.2,
    sectorNote: '200 m Kawah Sileri',
    has_vona: false,
    vonaCode: '—',
    distanceFromUser: '± 310 km dari Anda',
    windDirLabel: 'Utara (Lemah)',
    windDeg: 0,
    weatherShort: 'Cerah – Mendung',
    tempShort: '17.0–20.0°C',
    fogShort: 'Kabut 0–II',
    laporan_terakhir: {
      noticenumber: '202612042400',
      tanggal: '2026-12-04',
      dibuat_oleh: 'Dhanu Dwi Ariadi R',
      visual: {
        deskripsi: 'Teramati asap kawah utama putih tipis hingga tebal tinggi 10-40 m dari puncak.',
        lainnya:
          'Stasiun gas CO2 Kawah Sikendang off. Konsentrasi gas CO2 Kawah Timbang rata-rata 0.034%Vol (batas <0.5%Vol).',
      },
      klimatologi: {
        deskripsi:
          'Cuaca cerah hingga mendung, angin lemah ke arah utara. Suhu udara 17.0-20.0°C. Kelembaban 82.7-95.7%.',
      },
      gempa: {
        deskripsi: [
          '1 kali gempa Tektonik Lokal dengan amplitudo 10.7 mm dan lama gempa 3.61 detik.',
        ],
      },
      rekomendasi:
        '1. Masyarakat dan pengunjung/wisatawan agar tidak memasuki wilayah radius 200 meter dari pusat Kawah Sileri dan tidak bermalam di sekitar kawah.\n2. Tidak memasuki Kawah Timbang dan waspada saat penggalian tanah karena berpotensi terancam gas CO2 beracun.',
    },
    ven: null,
    varHistory: [
      {
        date: '04 Des 24:00',
        status: 'L1',
        note: 'CO2 Kawah Timbang 0.034%Vol · Stasiun Sikendang off',
      },
    ],
    eruptionHistory: [
      {
        date: 'April 2021',
        desc: 'Erupsi freatik Kawah Sileri dengan lontaran lumpur hingga 400 m.',
      },
    ],
    regionalLesson:
      'Gas CO2 di Kawah Timbang tidak berwarna dan tidak berbau; dilarang memasuki kawah dan waspada saat menggali tanah di sekitar area kawah.',
    profile:
      'Kompleks vulkanik dataran tinggi dengan sejumlah kawah aktif (Sileri, Sikidang, Timbang).',
    hazards: ['Gas CO2 Beracun', 'Erupsi Freatik Sileri'],
  },
]

export const EVENTS = [
  {
    id: 'EV1',
    type: 'ven',
    badge: 'LETUSAN',
    color: '#B54708',
    bg: '#FFF4E6',
    title: 'Gunung Semeru · Amp. 17.0 mm (82 dtk)',
    time: '05 Des 12:39 WIB',
    detail: 'Visual tertutup kabut · Level III (Siaga).',
    lat: -8.108,
    lng: 112.92,
    volCode: 'SMR',
  },
  {
    id: 'EV2',
    type: 'ven',
    badge: 'LETUSAN',
    color: '#B54708',
    bg: '#FFF4E6',
    title: 'Gunung Ibu · Kolom abu ± 400 m ke barat',
    time: '05 Des 12:33 WIT',
    detail: 'Abu kelabu tebal · Level II (Waspada).',
    lat: 1.488,
    lng: 127.63,
    volCode: 'IBU',
  },
  {
    id: 'EV6',
    type: 'hoax',
    badge: 'KLARIFIKASI HOAKS',
    color: '#B42318',
    bg: '#FEF3F2',
    title: 'G. Anak Krakatau · Video erupsi dari kapal adalah HOAKS',
    time: '04 Jul 18:31 UTC',
    detail: 'Surat resmi 1159.Lap/GL.03/BGL/2026 · Radius resmi 3 km (bukan 5 km).',
    lat: -6.102,
    lng: 105.423,
    volCode: 'KRA',
  },
  {
    id: 'EV3',
    type: 'landslide',
    badge: 'LONGSOR',
    color: '#854D0E',
    bg: '#FEFCE8',
    title: 'Kec. Batahan, Mandailing Natal (Sumut)',
    time: '25 Nov 12:21 WIB',
    detail: 'Kajian geologi lahan relokasi & kerentanan gerakan tanah.',
    lat: 0.347,
    lng: 99.196,
    volCode: null,
  },
  {
    id: 'EV4',
    type: 'quake',
    badge: 'GEMPA',
    color: '#0F6E56',
    bg: '#EAF4F1',
    title: 'M 5.5 · 169 km Barat Laut Tanimbar',
    time: '02 Nov 07:53 WIB',
    detail: 'Kedalaman 130 km · Tidak berpotensi tsunami.',
    lat: -7.08,
    lng: 130.07,
    volCode: null,
  },
  {
    id: 'EV5',
    type: 'quake',
    badge: 'GEMPA',
    color: '#0F6E56',
    bg: '#EAF4F1',
    title: 'M 5.4 · 136 km Barat Daya Gunungkidul',
    time: '27 Okt 21:43 WIB',
    detail: 'Kedalaman 10 km · Tidak berpotensi tsunami.',
    lat: -9.2,
    lng: 110.39,
    volCode: null,
  },
]

const RAW_AREAS = [
  {
    id: 'supiturang',
    name: 'Desa Supiturang',
    regency: 'Kab. Lumajang, Jawa Timur',
    lat: -8.198,
    lng: 112.978,
    volCode: 'SMR',
    distKm: 11.4,
    inRadius: false,
    radiusKm: 5,
    krb: 'KRB III Gunung Api Semeru',
    krbClass: 3,
    groundMove: 'Menengah – Tinggi',
    quakeMmi: 'V–VI MMI (Rendah)',
  },
  {
    id: 'dukun',
    name: 'Kec. Dukun',
    regency: 'Kab. Magelang, Jawa Tengah',
    lat: -7.542,
    lng: 110.375,
    volCode: 'MER',
    distKm: 7.4,
    inRadius: false,
    radiusKm: 5,
    krb: 'KRB III Gunung Api Merapi',
    krbClass: 3,
    groundMove: 'Kerentanan Tinggi',
    quakeMmi: 'V–VI MMI (Rendah)',
  },
  {
    id: 'kaliurang',
    name: 'Desa Kaliurang',
    regency: 'Kab. Sleman, DI Yogyakarta',
    lat: -7.599,
    lng: 110.427,
    volCode: 'MER',
    distKm: 6.5,
    inRadius: false,
    radiusKm: 5,
    krb: 'KRB II Gunung Api Merapi',
    krbClass: 2,
    groundMove: 'Kerentanan Menengah',
    quakeMmi: 'V–VI MMI (Rendah)',
  },
  {
    id: 'kalianda',
    name: 'Kec. Kalianda',
    regency: 'Kab. Lampung Selatan, Lampung',
    lat: -5.744,
    lng: 105.595,
    volCode: 'KRA',
    distKm: 44.0,
    inRadius: false,
    radiusKm: 3,
    krb: 'Di luar kawasan rawan gunung api',
    krbClass: 0,
    groundMove: 'Kerentanan Rendah',
    quakeMmi: 'VI–VII MMI (Menengah)',
  },
  {
    id: 'cugenang',
    name: 'Kec. Cugenang',
    regency: 'Kab. Cianjur, Jawa Barat',
    lat: -6.793,
    lng: 107.078,
    volCode: 'BRO',
    distKm: 12.8,
    inRadius: false,
    radiusKm: 1,
    krb: 'Di luar KRB gunung api terdekat',
    krbClass: 0,
    groundMove: 'Kerentanan Tinggi',
    quakeMmi: 'VII–VIII MMI (Tinggi)',
  },
  {
    id: 'surabaya',
    name: 'Kota Surabaya',
    regency: 'Jawa Timur',
    lat: -7.257,
    lng: 112.752,
    volCode: 'BRO',
    distKm: 95.0,
    inRadius: false,
    radiusKm: 1,
    krb: 'Di luar kawasan rawan yang terpetakan',
    krbClass: 0,
    groundMove: 'Sangat Rendah',
    quakeMmi: 'IV–V MMI (Rendah)',
  },
]

export const AREAS = RAW_AREAS.map((a) => {
  const g = areaGeo(a, VOLCANOES)
  return {
    ...a,
    volCode: g.v.ga_code,
    distKm: g.D,
    radiusKm: g.R,
    inRadius: g.inside,
  }
})

export const VISUAL_GLOSSARY = [
  {
    layerKey: 'radius',
    pill: 'Radius',
    term: 'Radius Rekomendasi Resmi',
    apiBadge: 'Filter Peta: Radius',
    desc: 'Lingkaran garis putus-putus menandai jarak minimal dari puncak yang dilarang untuk aktivitas warga maupun pendaki sesuai laporan VAR terbaru PVMBG.',
    example:
      'G. Semeru: radius resmi 5 km dari puncak (dan ketentuan sektoral 13 km Besuk Kobokan tertulis di teks rekomendasi VAR).',
    svg: `<svg viewBox="0 0 260 120" class="w-full h-28"><defs><radialGradient id="glosRad3"><stop offset="0%" stop-color="#B54708" stop-opacity=".42"/><stop offset="65%" stop-color="#B54708" stop-opacity=".20"/><stop offset="100%" stop-color="#B54708" stop-opacity=".08"/></radialGradient></defs><rect width="260" height="120" rx="10" fill="#FFFFFF"/><circle cx="130" cy="62" r="44" fill="none" stroke="#B54708" stroke-width="2" class="ps-svg-ripple"/><circle cx="130" cy="62" r="44" fill="url(#glosRad3)" stroke="#B54708" stroke-width="2" stroke-dasharray="7 5" class="ps-dash"/><line x1="130" y1="62" x2="174" y2="62" stroke="#B54708" stroke-width="1.5" stroke-dasharray="1.5 4" stroke-linecap="round"/><circle cx="174" cy="62" r="3.5" fill="#FFFFFF" stroke="#B54708" stroke-width="2"/><rect x="94" y="8" width="72" height="17" rx="8.5" fill="#B54708"/><text x="130" y="19.5" text-anchor="middle" font-size="9" font-family="JetBrains Mono" font-weight="700" fill="#FFFFFF">Radius 5 km</text><circle cx="130" cy="62" r="9" fill="#B54708" stroke="#FFFFFF" stroke-width="2"/><path d="M130 57.5 L126 65.5 L134 65.5 Z" fill="#FFFFFF"/></svg>`,
  },
  {
    layerKey: 'krb',
    pill: 'KRB',
    term: 'KRB (Kawasan Rawan Bencana)',
    apiBadge: 'Filter Peta: KRB',
    desc: 'Zonasi resmi PVMBG (KRB III terdekat puncak, KRB II perluasan, KRB I potensi lahar/abu). Di peta ditampilkan sebagai status KRB pada gunung & titik lokasi resmi (/my-location) tanpa poligon tebakan.',
    example: 'Kec. Dukun & Desa Supiturang tercatat masuk KRB III, Desa Kaliurang KRB II.',
    svg: `<svg viewBox="0 0 260 120" class="w-full h-28"><rect width="260" height="120" rx="10" fill="#FFFFFF"/><ellipse cx="130" cy="60" rx="90" ry="44" fill="#FEFCE8" stroke="#CA8A04" stroke-width="1.5"/><ellipse cx="130" cy="60" rx="60" ry="30" fill="#FFF4E6" stroke="#B54708" stroke-width="1.5"/><ellipse cx="130" cy="60" rx="32" ry="17" fill="#FEE4E2" stroke="#B42318" stroke-width="1.5"/><text x="130" y="64" text-anchor="middle" font-size="9" font-family="JetBrains Mono" font-weight="700" fill="#B42318">KRB III</text><text x="172" y="64" text-anchor="middle" font-size="8.5" font-family="JetBrains Mono" font-weight="700" fill="#B54708">II</text><text x="202" y="64" text-anchor="middle" font-size="8.5" font-family="JetBrains Mono" font-weight="700" fill="#854D0E">I</text></svg>`,
  },
  {
    layerKey: 'var',
    pill: 'VAR',
    term: 'VAR (Laporan Aktivitas)',
    apiBadge: 'Filter Peta: VAR',
    desc: 'Laporan berkala pos pengamatan (per 24 jam untuk Level I–II, per 6 jam untuk Level III–IV) berisi visual kawah, cuaca, kegempaan, dan rekomendasi resmi.',
    example: 'VAR Semeru #202612050600 mencatat 22 gempa letusan dan 2 hembusan.',
    svg: `<svg viewBox="0 0 260 120" class="w-full h-28"><rect width="260" height="120" rx="10" fill="#FFFFFF"/><line x1="20" y1="64" x2="240" y2="64" stroke="#E2E0D8"/><polyline points="20,64 60,64 70,38 80,88 90,52 100,72 110,64 148,64 156,46 164,80 172,58 180,64 240,64" fill="none" stroke="#0F6E56" stroke-width="2.2" stroke-linejoin="round"/><rect x="20" y="14" width="76" height="17" rx="4" fill="#EAF4F1"/><text x="58" y="25.5" text-anchor="middle" font-size="9" font-family="JetBrains Mono" font-weight="700" fill="#0F6E56">VAR · 6 JAM</text></svg>`,
  },
  {
    layerKey: 'vona',
    pill: 'VONA',
    term: 'VONA (Sebaran Abu)',
    apiBadge: 'Filter Peta: VONA',
    desc: 'Peringatan abu vulkanik untuk penerbangan dan warga, berisi kode warna (GREEN–RED), tinggi kolom abu, serta arah angin resmi tanpa memprediksi jarak jangkauan sebaran.',
    example: '4 gunung berstatus VONA ORANGE: Semeru, Anak Krakatau, Lewotobi Laki-laki, dan Ibu.',
    svg: `<svg viewBox="0 0 260 120" class="w-full h-28"><rect width="260" height="120" rx="10" fill="#FFFFFF"/><polygon points="186,42 66,72 80,98" fill="#E5E7EB" stroke="#575B58" stroke-width="1.5" stroke-dasharray="4,3"/><line x1="176" y1="50" x2="96" y2="80" stroke="#181A19" stroke-width="2"/><polygon points="90,82 102,74 104,84" fill="#181A19"/><circle cx="186" cy="42" r="8.5" fill="#B54708" stroke="#FFFFFF" stroke-width="2"/><rect x="18" y="14" width="84" height="17" rx="4" fill="#FFF4E6"/><text x="60" y="25.5" text-anchor="middle" font-size="9" font-family="JetBrains Mono" font-weight="700" fill="#B54708">VONA ORANGE</text></svg>`,
  },
  {
    layerKey: 'landslide',
    pill: 'Longsor',
    term: 'Gerakan Tanah (Longsor)',
    apiBadge: 'Filter Peta: Longsor',
    desc: 'Titik penyelidikan lapangan PVMBG atas kejadian gerakan tanah/longsor serta tingkat kerentanan lereng pada titik lokasi yang dicek.',
    example:
      'Laporan kajian di Kec. Batahan (Sumut) & kerentanan tinggi di Kec. Dukun dan Cugenang.',
    svg: `<svg viewBox="0 0 260 120" class="w-full h-28"><rect width="260" height="120" rx="10" fill="#FFFFFF"/><path d="M26 26 L105 26 L165 92 L234 92 L234 106 L26 106 Z" fill="#EFECE4" stroke="#C9C5B9" stroke-width="1.5"/><line x1="105" y1="26" x2="165" y2="92" stroke="#A16207" stroke-width="2.5" stroke-dasharray="5,4"/><circle cx="135" cy="59" r="7.5" fill="#EAB308" stroke="#854D0E" stroke-width="2"/><rect x="172" y="84" width="46" height="8" rx="2" fill="#181A19"/></svg>`,
  },
  {
    layerKey: 'quake',
    pill: 'Gempa MMI',
    term: 'Gempa Bumi & Skala MMI',
    apiBadge: 'Filter Peta: Gempa MMI',
    desc: 'Menampilkan titik pusat gempa (magnitudo, kedalaman, status tsunami sesuai data resmi) dan skala MMI (kuat getaran) dari data KRB gempabumi per titik lokasi.',
    example:
      'Episenter M 5.5 Tanimbar, M 5.4 Gunungkidul, serta KRB VII–VIII MMI di Kec. Cugenang.',
    svg: `<svg viewBox="0 0 260 120" class="w-full h-28"><rect width="260" height="120" rx="10" fill="#FFFFFF"/><circle cx="105" cy="60" r="42" fill="#EAF4F1" stroke="#0F6E56" stroke-width="1.2" stroke-dasharray="4,3"/><circle cx="105" cy="60" r="24" fill="#CBE5DD" stroke="#0F6E56" stroke-width="1.5"/><circle cx="105" cy="60" r="8" fill="#0F6E56"/><text x="160" y="57" font-size="10" font-family="JetBrains Mono" font-weight="700" fill="#0F6E56">V–VI MMI</text><text x="160" y="70" font-size="9" font-family="Plus Jakarta Sans" fill="#575B58">Terasa kuat</text></svg>`,
  },
]
