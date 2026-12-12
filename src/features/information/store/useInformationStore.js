import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { VOLCANOES, EVENTS, AREAS, BASEMAPS } from '../data/fallbackMagmaData'
import { volcanoApi } from '@/shared/api/modules/volcanoApi'
import { earthquakeApi } from '@/shared/api/modules/earthquakeApi'
import { landslideApi } from '@/shared/api/modules/landslideApi'
import { geohazardApi } from '@/shared/api/modules/geohazardApi'
import { reverseGeocodeId } from '@/shared/api/modules/nominatimApi'
import { mergeVolcanoListAndVar } from '@/shared/api/adapters/magmaAdapter'

const WATCHED_STORAGE_KEY = 'petaSiagaWatched'
const CACHE_STORAGE_KEY = 'petaSiagaMagmaCache_v2'
const CACHE_TTL_MS = 10 * 60 * 1000 // 10 menit sesuai ketentuan anti-spam MAGMA API

function loadCacheFromStorage() {
  try {
    const raw = sessionStorage.getItem(CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.volcanoes)) return null
    return parsed
  } catch {
    return null
  }
}

function saveCacheToStorage(payload) {
  try {
    sessionStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Abaikan jika kuota sessionStorage penuh
  }
}

function loadWatchedFromStorage() {
  try {
    const parsed = JSON.parse(localStorage.getItem(WATCHED_STORAGE_KEY) || '["supiturang"]')
    return Array.isArray(parsed) ? parsed : ['supiturang']
  } catch {
    return ['supiturang']
  }
}

export const useInformationStore = defineStore('information', () => {
  // Data state (initialized with reliable fallback dataset)
  const volcanoes = ref([...VOLCANOES])
  const events = ref([...EVENTS])
  const areas = ref([...AREAS])
  const isLiveData = ref(false)
  const isLoading = ref(false)
  const lastFetchedAt = ref(null)
  const isStale = ref(true)
  const dataSource = ref('fallback') // 'live' | 'cache' | 'fallback'
  const stats = ref({ var: 0, ven: 0, vona: 0 })
  const pressReleases = ref([])
  const vonaList = ref([])

  // Public my-location awareness state & in-memory cache (keyed by 3-decimal "lat,lng")
  const myLocationCache = new Map()
  const myLocationLoading = ref(false)
  const myLocationError = ref('')
  const myLocationResult = ref(null)
  const gpsLocating = ref(false)
  const gpsError = ref('')
  const areaLiveHazards = ref({}) // { [areaId]: { loading, error, data, isLive } }

  // Workspace UI state
  const leftSheetOpen = ref(true)
  const activePanelTab = ref('gunung') // 'gunung' | 'desa' | 'kejadian' | 'glosarium'
  const activeLevelFilter = ref(0) // 0 = all, 1..4 = level
  const onlyInView = ref(false)
  const volcanoMapFilter = ref('all') // 'all' | 'active' | 'normal'

  // Tray & selected volcano state (hidden until user clicks a volcano)
  const selectedVolcanoCode = ref(null)
  const trayMode = ref('closed') // 'closed' | 'compact' | 'expanded' | 'minimized'
  const detailTab = ref('info') // 'info' | 'learn' | 'hoax'

  // Map layers & basemap
  const basemapIdx = ref(0)
  const legendOpen = ref(false)
  const layerState = ref({
    volcano: true,
    radius: false,
    krb: false,
    var: false,
    vona: false,
    landslide: false,
    quake: false,
    tsunami: false,
  })
  const currentGlossaryIdx = ref(0)

  // Area check & watched areas (null by default so no auto-submit on page load)
  const selectedAreaId = ref(null)
  const watchedAreas = ref(loadWatchedFromStorage())
  const focusedAreaId = ref(null)
  const customMapArea = ref(null)
  const isPickingMapLocation = ref(false)

  // Modals
  const activeModal = ref(null) // 'zona' | 'share' | 'print' | 'level' | 'press' | 'about' | null
  const modalVolcanoCode = ref('SMR')
  const modalPressAlertIdx = ref(0)

  // Map imperative command triggers
  const panCommand = ref(null) // { lat, lng, zoom, animate, seq }
  const focusAreaCommand = ref(null) // { id, seq }
  const resetMapCommand = ref(0)
  const zoomCommand = ref(null) // { dir: 1 | -1, seq }
  const openEventPopupId = ref(null)
  let commandSeq = 0
  let latestLocationRequestId = 0
  let activeLocationAbortController = null

  function abortActiveLocationRequest() {
    if (activeLocationAbortController) {
      activeLocationAbortController.abort('superseded')
      activeLocationAbortController = null
    }
  }

  const selectedVolcano = computed(
    () => volcanoes.value.find((v) => v.ga_code === selectedVolcanoCode.value) || null,
  )

  const selectedArea = computed(() => {
    if (!selectedAreaId.value) return null
    if (selectedAreaId.value === 'custom-map-point' && customMapArea.value) {
      return customMapArea.value
    }
    return areas.value.find((a) => a.id === selectedAreaId.value) || null
  })

  const currentBasemap = computed(() => BASEMAPS[basemapIdx.value % BASEMAPS.length])

  function selectVolcano(code, shouldAnimate = true, initialTab = 'info') {
    const v = volcanoes.value.find((x) => x.ga_code === code)
    if (!v) return
    selectedVolcanoCode.value = v.ga_code
    detailTab.value = initialTab === 'learn' || initialTab === 'hoax' ? initialTab : 'info'
    if (trayMode.value === 'closed' || trayMode.value === 'minimized') {
      trayMode.value = 'compact'
    }
    const r = Number(v.radiusKm) || 3
    const idealZoom = r >= 4 ? 11 : r >= 2 ? 12 : r >= 0.5 ? 13 : 14
    panCommand.value = {
      lat: v.ga_lat_gapi,
      lng: v.ga_lon_gapi,
      zoom: idealZoom,
      useMaxZoom: true,
      offsetForDock: true,
      animate: shouldAnimate,
      seq: ++commandSeq,
    }
  }

  function setTrayMode(mode) {
    trayMode.value = mode
  }

  function toggleTrayExpand() {
    trayMode.value = trayMode.value === 'expanded' ? 'compact' : 'expanded'
  }

  function toggleTrayMinimize() {
    trayMode.value = trayMode.value === 'minimized' ? 'compact' : 'minimized'
  }

  function setPanelTab(tab) {
    activePanelTab.value = tab
    if (!leftSheetOpen.value) leftSheetOpen.value = true
    if (tab === 'desa' && selectedAreaId.value) {
      fetchAreaMyLocation(selectedAreaId.value)
    }
  }

  function filterSheetLevel(lvl) {
    activeLevelFilter.value = activeLevelFilter.value === lvl ? 0 : lvl
  }

  function toggleLayer(k) {
    layerState.value[k] = !layerState.value[k]
    if ((k === 'radius' || k === 'krb' || k === 'var' || k === 'vona') && layerState.value[k]) {
      layerState.value.volcano = true
    }
  }

  function isValidIndonesiaCoord(lat, lng) {
    const numLat = Number(lat)
    const numLng = Number(lng)
    return (
      Number.isFinite(numLat) &&
      Number.isFinite(numLng) &&
      numLat >= -11.5 &&
      numLat <= 6.5 &&
      numLng >= 94.5 &&
      numLng <= 141.5
    )
  }

  async function fetchMyLocation(lat, lng, { signal } = {}) {
    const numLat = Number(lat)
    const numLng = Number(lng)
    if (!isValidIndonesiaCoord(numLat, numLng)) {
      return {
        ok: false,
        outsideIndonesia: true,
        error: 'Di luar jangkauan data kebencanaan Indonesia.',
      }
    }
    const cacheKey = `${numLat.toFixed(4)},${numLng.toFixed(4)}`
    if (myLocationCache.has(cacheKey)) {
      return { ok: true, data: myLocationCache.get(cacheKey), cached: true }
    }
    try {
      const res = await geohazardApi.getMyLocation(numLat, numLng, {
        signal,
        timeout: 10000,
      })
      if (res?.isCanceled) {
        if (signal?.reason === 'timeout') {
          return {
            ok: false,
            timedOut: true,
            error: 'Koneksi ke server PVMBG sedang lambat, silakan coba klik ulang',
          }
        }
        return { ok: false, canceled: true }
      }
      if (res?.status === 408 || /timeout|ETIMEDOUT/i.test(res?.message || '')) {
        return {
          ok: false,
          timedOut: true,
          error: 'Koneksi ke server PVMBG sedang lambat, silakan coba klik ulang',
        }
      }
      if (res?.ok && res.data) {
        myLocationCache.set(cacheKey, res.data)
        return { ok: true, data: res.data, cached: false }
      }
      if (res?.status === 400 || !res?.data) {
        return {
          ok: false,
          outsideIndonesia: res?.status === 400,
          error:
            res?.status === 400
              ? 'Di luar jangkauan data kebencanaan Indonesia.'
              : res?.message || 'Gagal mengambil data lokasi dari PVMBG.',
        }
      }
      return { ok: false, error: res?.message || 'Gagal mengambil data lokasi dari PVMBG.' }
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        if (signal?.reason === 'timeout') {
          return {
            ok: false,
            timedOut: true,
            error: 'Koneksi ke server PVMBG sedang lambat, silakan coba klik ulang',
          }
        }
        return { ok: false, canceled: true }
      }
      return { ok: false, error: 'Koneksi ke server PVMBG sedang lambat, silakan coba klik ulang' }
    }
  }

  async function checkZonaModalLocation(lat, lng, label = '') {
    if (myLocationLoading.value) return { ok: false, skipped: true }
    myLocationLoading.value = true
    myLocationError.value = ''
    myLocationResult.value = null
    const res = await fetchMyLocation(lat, lng)
    myLocationLoading.value = false
    if (res.ok && res.data) {
      myLocationResult.value = {
        ...res.data,
        kab_kota: res.data.kab_kota || '',
        provinsi: res.data.provinsi || '',
        lat: Number(lat),
        lng: Number(lng),
        label,
        cached: res.cached,
      }
    } else {
      myLocationError.value = res.error || 'Gagal memuat data lokasi.'
    }
    return res
  }

  function startPickMapLocation() {
    activeModal.value = null
    isPickingMapLocation.value = true
  }

  function cancelPickMapLocation() {
    isPickingMapLocation.value = false
  }

  async function handleMapPickLocation(lat, lng) {
    isPickingMapLocation.value = false
    leftSheetOpen.value = true
    activePanelTab.value = 'desa'
    await selectCustomMapArea(lat, lng, 'map')
  }

  function locateMyGpsInDesaTab() {
    leftSheetOpen.value = true
    activePanelTab.value = 'desa'
    if (gpsLocating.value || myLocationLoading.value) return
    gpsError.value = ''
    if (!navigator?.geolocation) {
      gpsError.value = 'Browser tidak mendukung geolokasi GPS.'
      return
    }
    gpsLocating.value = true
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        gpsLocating.value = false
        await selectCustomMapArea(pos.coords.latitude, pos.coords.longitude, 'gps')
      },
      (err) => {
        gpsLocating.value = false
        gpsError.value =
          err.code === 1
            ? 'Izin akses lokasi ditolak oleh browser.'
            : 'Tidak dapat memperoleh koordinat GPS saat ini.'
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    )
  }

  async function fetchAreaMyLocation(areaId) {
    const a = areas.value.find((x) => x.id === areaId)
    if (!a) return
    abortActiveLocationRequest()
    const controller = new AbortController()
    activeLocationAbortController = controller
    const timeoutId = setTimeout(() => controller.abort('timeout'), 10000)

    const reqId = ++latestLocationRequestId
    areaLiveHazards.value = {
      ...areaLiveHazards.value,
      [areaId]: {
        loading: true,
        error: '',
        data: null,
        isLive: false,
      },
    }
    try {
      const res = await fetchMyLocation(a.lat, a.lng, { signal: controller.signal })
      if (reqId !== latestLocationRequestId || res?.canceled) return
      if (res.ok && res.data) {
        areaLiveHazards.value = {
          ...areaLiveHazards.value,
          [areaId]: {
            loading: false,
            error: '',
            data: res.data,
            isLive: true,
          },
        }
      } else {
        if (res?.timedOut) {
          gpsError.value = res.error
        }
        areaLiveHazards.value = {
          ...areaLiveHazards.value,
          [areaId]: {
            loading: false,
            error: res.error || '',
            data: null,
            isLive: false,
          },
        }
      }
    } finally {
      clearTimeout(timeoutId)
      if (activeLocationAbortController === controller) {
        activeLocationAbortController = null
      }
    }
  }

  function selectArea(id, panMap = true) {
    const a = areas.value.find((x) => x.id === id)
    if (!a) return
    gpsError.value = ''
    isPickingMapLocation.value = false
    selectedAreaId.value = id
    fetchAreaMyLocation(id)
    if (panMap) {
      focusAreaOnMap(id)
    }
  }

  function clearSelectedArea() {
    abortActiveLocationRequest()
    latestLocationRequestId++
    selectedAreaId.value = null
    customMapArea.value = null
    gpsError.value = ''
    isPickingMapLocation.value = false
    clearAreaFocus()
  }

  async function selectCustomMapArea(
    lat,
    lng,
    sourceType = 'map',
    presetTitle = null,
    presetSubtitle = null,
  ) {
    const numLat = Number(Number(lat).toFixed(5))
    const numLng = Number(Number(lng).toFixed(5))
    if (!isValidIndonesiaCoord(numLat, numLng)) {
      gpsError.value = 'Di luar jangkauan data kebencanaan Indonesia.'
      return
    }

    abortActiveLocationRequest()
    const controller = new AbortController()
    activeLocationAbortController = controller
    const timeoutId = setTimeout(() => controller.abort('timeout'), 10000)

    const reqId = ++latestLocationRequestId
    gpsError.value = ''
    customMapArea.value = {
      id: 'custom-map-point',
      sourceType,
      name: presetTitle || 'Memeriksa lokasi...',
      regency: presetSubtitle || `${numLat.toFixed(4)}, ${numLng.toFixed(4)}`,
      lat: numLat,
      lng: numLng,
      krb: 'Memuat...',
      krbClass: 0,
      groundMove: 'Memuat...',
      quakeMmi: 'Memuat...',
    }
    areaLiveHazards.value = {
      ...areaLiveHazards.value,
      'custom-map-point': {
        loading: true,
        error: '',
        data: null,
        isLive: false,
      },
    }
    selectedAreaId.value = 'custom-map-point'
    focusAreaOnMap('custom-map-point')

    try {
      const [pvmbgSettled, nomSettled] = await Promise.allSettled([
        fetchMyLocation(numLat, numLng, { signal: controller.signal }),
        presetTitle
          ? Promise.resolve(null)
          : reverseGeocodeId(numLat, numLng, { signal: controller.signal }),
      ])

      if (reqId !== latestLocationRequestId) return

      const res = pvmbgSettled.status === 'fulfilled' ? pvmbgSettled.value : null
      if (res?.canceled) return

      const nom = nomSettled.status === 'fulfilled' ? nomSettled.value : null

      const pvmbgAdm =
        res?.ok && res.data
          ? [res.data.kab_kota, res.data.provinsi].filter(Boolean).join(', ')
          : ''

      const finalName =
        presetTitle ||
        nom?.title ||
        pvmbgAdm ||
        (sourceType === 'gps' ? 'Lokasi GPS Anda' : 'Titik Pilihan Peta')

      const finalRegency =
        presetSubtitle ||
        nom?.subtitle ||
        pvmbgAdm ||
        `${numLat.toFixed(4)}, ${numLng.toFixed(4)}`

      if (customMapArea.value) {
        customMapArea.value = {
          ...customMapArea.value,
          name: finalName,
          regency: finalRegency,
        }
      }

      if (res?.ok && res.data) {
        areaLiveHazards.value = {
          ...areaLiveHazards.value,
          'custom-map-point': {
            loading: false,
            error: '',
            data: res.data,
            isLive: true,
          },
        }
      } else {
        if (res?.timedOut || res?.outsideIndonesia) {
          gpsError.value = res.error
        }
        areaLiveHazards.value = {
          ...areaLiveHazards.value,
          'custom-map-point': {
            loading: false,
            error: res?.error || 'Koneksi ke server PVMBG sedang lambat, silakan coba klik ulang',
            data: null,
            isLive: false,
          },
        }
      }
    } finally {
      clearTimeout(timeoutId)
      if (activeLocationAbortController === controller) {
        activeLocationAbortController = null
      }
    }
  }

  async function selectSearchLocation(item) {
    if (!item) return
    leftSheetOpen.value = true
    activePanelTab.value = 'desa'
    isPickingMapLocation.value = false
    await selectCustomMapArea(item.lat, item.lng, 'search', item.name, item.regency)
  }

  function focusAreaOnMap(id) {
    focusedAreaId.value = id
    focusAreaCommand.value = { id, seq: ++commandSeq }
  }

  function clearAreaFocus() {
    focusedAreaId.value = null
    focusAreaCommand.value = { id: null, seq: ++commandSeq }
  }

  function toggleWatchArea(id) {
    let list = [...watchedAreas.value]
    if (list.includes(id)) list = list.filter((x) => x !== id)
    else list = [...list.slice(-2), id]
    watchedAreas.value = list
    try {
      localStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(list))
    } catch {}
  }

  function flyToLocation(lat, lng, zoom, volCode = null, initialTab = 'info') {
    if (volCode) {
      selectVolcano(volCode, true, initialTab)
    } else {
      const matchEv = events.value.find((e) => e.lat === lat && e.lng === lng)
      if (matchEv) {
        if (matchEv.type === 'quake' && !layerState.value.quake) toggleLayer('quake')
        if (matchEv.type === 'landslide' && !layerState.value.landslide) toggleLayer('landslide')
        openEventPopupId.value = matchEv.id
      }
      panCommand.value = {
        lat,
        lng,
        zoom,
        useMaxZoom: true,
        animate: true,
        seq: ++commandSeq,
      }
    }
  }

  function cycleBasemap() {
    basemapIdx.value = (basemapIdx.value + 1) % BASEMAPS.length
  }

  function resetMapView() {
    clearSelectedArea()
    resetMapCommand.value++
  }

  function zoomMap(dir) {
    zoomCommand.value = { dir, seq: ++commandSeq }
  }

  function openZonaModal() {
    locateMyGpsInDesaTab()
  }

  function openAboutModal() {
    activeModal.value = 'about'
  }

  function openLevelGuideModal() {
    activeModal.value = 'level'
  }

  function openShareModal(code) {
    modalVolcanoCode.value = code || selectedVolcanoCode.value || volcanoes.value[0].ga_code
    activeModal.value = 'share'
  }

  function openPrintModal(code) {
    modalVolcanoCode.value = code || selectedVolcanoCode.value || volcanoes.value[0].ga_code
    activeModal.value = 'print'
  }

  function openPressModal(code = 'KRA', alertIdx = 0) {
    modalVolcanoCode.value = code
    modalPressAlertIdx.value = alertIdx
    activeModal.value = 'press'
  }

  function closeModal() {
    activeModal.value = null
  }

  /**
   * Mengambil data live dari MAGMA OPEN API v2 dengan TTL Cache 10 menit (memory + sessionStorage).
   * Zoom/pan peta tidak pernah memicu request baru; otomatis fallback ke fallbackMagmaData.js bila gagal.
   */
  async function fetchLiveMagmaData({ force = false } = {}) {
    const now = Date.now()
    if (!force && lastFetchedAt.value && now - lastFetchedAt.value < CACHE_TTL_MS && isLiveData.value) {
      dataSource.value = 'cache'
      isStale.value = false
      return
    }

    if (!force) {
      const cached = loadCacheFromStorage()
      if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
        volcanoes.value = cached.volcanoes
        if (Array.isArray(cached.events) && cached.events.length > 0) {
          events.value = cached.events
        }
        if (cached.stats) stats.value = cached.stats
        if (Array.isArray(cached.pressReleases)) pressReleases.value = cached.pressReleases
        if (Array.isArray(cached.vonaList)) vonaList.value = cached.vonaList
        lastFetchedAt.value = cached.fetchedAt
        isLiveData.value = true
        isStale.value = false
        dataSource.value = 'cache'
        return
      }
    }

    isLoading.value = true
    try {
      const [
        volListRes,
        volVarRes,
        venRes,
        vonaRes,
        eqRes,
        lsRes,
        prRes,
        statsRes,
      ] = await Promise.allSettled([
        volcanoApi.getRawList({ version: 'v2' }),
        volcanoApi.getVarList({ version: 'v2' }),
        volcanoApi.getVenList({ version: 'v2', page: 1 }),
        volcanoApi.getVonaList({ version: 'v2', page: 1 }),
        earthquakeApi.getList({ version: 'v2' }),
        landslideApi.getList({ version: 'v2' }),
        geohazardApi.getPressReleases({ version: 'v2' }),
        geohazardApi.getStatistics({ version: 'v2', period: 1 }),
      ])

      let anyLive = false

      const rawList =
        volListRes.status === 'fulfilled' && volListRes.value?.ok ? volListRes.value.data : null
      const rawVar =
        volVarRes.status === 'fulfilled' && volVarRes.value?.ok ? volVarRes.value.data : null

      if (Array.isArray(rawList) && rawList.length > 0) {
        const merged = mergeVolcanoListAndVar(rawList, rawVar || [], VOLCANOES)
        if (merged.length > 0) {
          volcanoes.value = merged
          anyLive = true
        }
      }

      const liveEvents = []
      if (venRes.status === 'fulfilled' && venRes.value?.ok && Array.isArray(venRes.value.data)) {
        liveEvents.push(...venRes.value.data)
        if (venRes.value.data.length > 0) anyLive = true
      }
      if (eqRes.status === 'fulfilled' && eqRes.value?.ok && Array.isArray(eqRes.value.data)) {
        liveEvents.push(...eqRes.value.data)
        if (eqRes.value.data.length > 0) anyLive = true
      }
      if (lsRes.status === 'fulfilled' && lsRes.value?.ok && Array.isArray(lsRes.value.data)) {
        liveEvents.push(...lsRes.value.data)
        if (lsRes.value.data.length > 0) anyLive = true
      }
      if (liveEvents.length > 0) {
        const fallbackHoax = EVENTS.filter((e) => e.type === 'hoax')
        events.value = [...liveEvents, ...fallbackHoax]
      }

      if (vonaRes.status === 'fulfilled' && vonaRes.value?.ok && Array.isArray(vonaRes.value.data)) {
        vonaList.value = vonaRes.value.data
        if (vonaRes.value.data.length > 0) anyLive = true
      }

      if (prRes.status === 'fulfilled' && prRes.value?.ok && Array.isArray(prRes.value.data)) {
        pressReleases.value = prRes.value.data
      }

      if (statsRes.status === 'fulfilled' && statsRes.value?.ok && statsRes.value.data) {
        stats.value = statsRes.value.data
      }

      if (anyLive) {
        const fetchedAt = Date.now()
        lastFetchedAt.value = fetchedAt
        isLiveData.value = true
        isStale.value = false
        dataSource.value = 'live'
        saveCacheToStorage({
          fetchedAt,
          volcanoes: volcanoes.value,
          events: events.value,
          stats: stats.value,
          pressReleases: pressReleases.value,
          vonaList: vonaList.value,
        })
      } else {
        isLiveData.value = false
        isStale.value = true
        dataSource.value = 'fallback'
      }
    } catch {
      isLiveData.value = false
      isStale.value = true
      dataSource.value = 'fallback'
    } finally {
      isLoading.value = false
    }
  }

  return {
    volcanoes,
    events,
    areas,
    isLiveData,
    isLoading,
    lastFetchedAt,
    isStale,
    dataSource,
    stats,
    pressReleases,
    vonaList,
    myLocationLoading,
    myLocationError,
    myLocationResult,
    gpsLocating,
    gpsError,
    areaLiveHazards,
    isPickingMapLocation,
    fetchMyLocation,
    checkZonaModalLocation,
    locateMyGpsInDesaTab,
    startPickMapLocation,
    cancelPickMapLocation,
    handleMapPickLocation,
    fetchAreaMyLocation,
    selectCustomMapArea,
    selectSearchLocation,
    clearSelectedArea,
    leftSheetOpen,
    activePanelTab,
    activeLevelFilter,
    onlyInView,
    volcanoMapFilter,
    selectedVolcanoCode,
    selectedVolcano,
    trayMode,
    detailTab,
    basemapIdx,
    currentBasemap,
    legendOpen,
    layerState,
    currentGlossaryIdx,
    selectedAreaId,
    selectedArea,
    watchedAreas,
    focusedAreaId,
    activeModal,
    modalVolcanoCode,
    modalPressAlertIdx,
    panCommand,
    focusAreaCommand,
    resetMapCommand,
    zoomCommand,
    openEventPopupId,
    selectVolcano,
    setTrayMode,
    toggleTrayExpand,
    toggleTrayMinimize,
    setPanelTab,
    filterSheetLevel,
    toggleLayer,
    selectArea,
    focusAreaOnMap,
    clearAreaFocus,
    toggleWatchArea,
    flyToLocation,
    cycleBasemap,
    resetMapView,
    zoomMap,
    openZonaModal,
    openAboutModal,
    openLevelGuideModal,
    openShareModal,
    openPrintModal,
    openPressModal,
    closeModal,
    fetchLiveMagmaData,
  }
})
