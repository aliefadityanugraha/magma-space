/**
 * Vercel Serverless Function — Proxy Produksi untuk MAGMA PVMBG API (/api/v2/* & /api/public/*)
 * - Menyisipkan MAGMA_BEARER_TOKEN secara aman di server-side (tidak pernah bocor ke bundle browser)
 * - Menambahkan Vercel Edge CDN cache (s-maxage=300) agar tahan lonjakan trafik & rate-limit 429
 */

const ALLOWED_PREFIXES = new Set(['v2', 'public'])

function cleanEnv(val) {
  return typeof val === 'string' ? val.trim().replace(/^["']|["']$/g, '') : ''
}

export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ ok: false, message: 'Method not allowed' })
  }

  const rawPrefix = Array.isArray(req.query.prefix) ? req.query.prefix[0] : req.query.prefix
  const prefix = String(rawPrefix || '').trim()
  if (!ALLOWED_PREFIXES.has(prefix)) {
    return res.status(400).json({ ok: false, message: 'Invalid API prefix' })
  }

  const rawPath = Array.isArray(req.query.path) ? req.query.path.join('/') : req.query.path || ''
  const cleanPath = String(rawPath)
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.\.+/g, '')

  if (!cleanPath) {
    return res.status(400).json({ ok: false, message: 'Missing upstream path' })
  }

  // Teruskan semua query parameter selain parameter internal rewrite (prefix, path)
  const forwardParams = new URLSearchParams()
  for (const [key, val] of Object.entries(req.query || {})) {
    if (key === 'prefix' || key === 'path') continue
    if (Array.isArray(val)) {
      val.forEach((v) => forwardParams.append(key, String(v)))
    } else if (val !== undefined) {
      forwardParams.set(key, String(val))
    }
  }

  const upstreamBase = (
    cleanEnv(process.env.VITE_MAGMA_API_BASE) || 'https://vsi.esdm.go.id/data'
  ).replace(/\/+$/, '')
  const qs = forwardParams.toString()
  const targetUrl = `${upstreamBase}/api/${prefix}/${cleanPath}${qs ? `?${qs}` : ''}`

  const headers = {
    Accept: 'application/json',
    'User-Agent': 'MAGMA-SPACE-Proxy/1.0',
  }

  const bearerToken = cleanEnv(process.env.MAGMA_BEARER_TOKEN)
  if (prefix === 'v2' && bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`
  }

  let body
  if (method === 'POST' && req.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
  }

  try {
    const upstreamRes = await fetch(targetUrl, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(12000),
    })

    const contentType = upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8'
    const rawBody = await upstreamRes.text()

    res.setHeader('Content-Type', contentType)

    if (upstreamRes.ok && method === 'GET') {
      const isPersonalLocation = cleanPath.includes('my-location')
      res.setHeader(
        'Cache-Control',
        isPersonalLocation
          ? 'public, s-maxage=60, stale-while-revalidate=120'
          : 'public, s-maxage=300, stale-while-revalidate=600',
      )
    } else {
      res.setHeader('Cache-Control', 'no-store')
    }

    return res.status(upstreamRes.status).send(rawBody)
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({
      ok: false,
      code: 'UPSTREAM_ERROR',
      message: 'Gagal menghubungi server MAGMA PVMBG.',
      detail: err?.message || String(err),
    })
  }
}
