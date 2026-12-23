const upstreamURL = 'https://api.gdeltproject.org/api/v2/doc/doc'
const allowedQueryPattern = /^"[^"\r\n]{1,180}"(?:\s+(?:AND|OR)\s+"[^"\r\n]{1,180}"){0,7}$/i
const requestWindowMs = 60_000
const maximumRequestsPerWindow = 12
const requestTimesByClient = new Map()

function allowedOrigins(env) {
  return (env.LOOKBOOK_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

function jsonResponse(body, status, origin, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      ...(origin ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept',
        'Access-Control-Max-Age': '600'
      } : {}),
      ...headers
    }
  })
}

function isRateLimited(request, now) {
  const client = request.headers.get('CF-Connecting-IP') || 'unknown'
  const recent = (requestTimesByClient.get(client) ?? []).filter((time) => now - time < requestWindowMs)
  if (recent.length >= maximumRequestsPerWindow) {
    requestTimesByClient.set(client, recent)
    return true
  }
  recent.push(now)
  requestTimesByClient.set(client, recent)

  if (requestTimesByClient.size > 512) {
    for (const [key, timestamps] of requestTimesByClient) {
      if (!timestamps.some((time) => now - time < requestWindowMs)) requestTimesByClient.delete(key)
    }
  }
  return false
}

export default {
  async fetch(request, env) {
    const requestURL = new URL(request.url)
    const origin = request.headers.get('Origin') ?? ''
    const origins = allowedOrigins(env)
    if (!origins.includes(origin)) return new Response('Origin not allowed.', { status: 403 })
    if (requestURL.pathname !== '/api/gdelt') return jsonResponse({ error: 'Not found.' }, 404, origin)

    if (request.method === 'OPTIONS') return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin'
      }
    })
    if (request.method !== 'GET') return jsonResponse({ error: 'Only GET is supported.' }, 405, origin, { Allow: 'GET, OPTIONS' })

    const query = requestURL.searchParams.get('query')?.trim() ?? ''
    if (!allowedQueryPattern.test(query)) return jsonResponse({ error: 'Invalid or missing search query.' }, 400, origin)
    if (isRateLimited(request, Date.now())) {
      return jsonResponse({ error: 'Search rate limit exceeded. Try again in one minute.' }, 429, origin, { 'Retry-After': '60' })
    }

    const upstream = new URL(upstreamURL)
    upstream.search = new URLSearchParams({
      query,
      mode: 'ArtList',
      format: 'json',
      maxrecords: '12',
      sort: 'DateDesc',
      timespan: '3months',
      sourcelang: 'English'
    }).toString()

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8_000)
    try {
      const response = await fetch(upstream, {
        signal: controller.signal,
        headers: { Accept: 'application/json' }
      })
      if (!response.ok) return jsonResponse({ error: 'GDELT search is temporarily unavailable.' }, 502, origin)

      const text = await response.text()
      let payload
      try {
        payload = JSON.parse(text)
      } catch {
        return jsonResponse({ error: 'GDELT returned a non-JSON response. Try again shortly.' }, 502, origin)
      }
      if (!payload || !Array.isArray(payload.articles)) {
        return jsonResponse({ error: 'GDELT returned an invalid article response.' }, 502, origin)
      }
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Accept',
          Vary: 'Origin'
        }
      })
    } catch {
      return jsonResponse({ error: 'GDELT search timed out or could not be reached.' }, 502, origin)
    } finally {
      clearTimeout(timeout)
    }
  }
}
