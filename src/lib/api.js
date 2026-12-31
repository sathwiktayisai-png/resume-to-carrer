const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')
let csrfToken = ''

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function ensureCsrfToken() {
  if (csrfToken) return csrfToken
  let response
  try {
    response = await fetch(`${apiBase}/auth/csrf`, { credentials: 'include' })
  } catch {
    throw new ApiError('Jobnexa could not reach its API. Check the backend connection and try again.', 0, 'API_UNAVAILABLE')
  }
  const body = await response.json().catch(() => ({}))
  if (!response.ok || !body.token) {
    throw new ApiError(body.error?.message || 'Could not connect to the Jobnexa API.', response.status, body.error?.code)
  }
  csrfToken = body.token
  return csrfToken
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers || {})
  let body = options.body
  if (body !== undefined && !(body instanceof FormData) && typeof body !== 'string') {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(body)
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers.set('X-CSRF-Token', await ensureCsrfToken())
  }

  let response
  try {
    response = await fetch(`${apiBase}${path.startsWith('/') ? path : `/${path}`}`, {
      ...options,
      method,
      headers,
      body,
      credentials: 'include',
    })
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError('Jobnexa could not reach its API. Check the backend connection and try again.', 0, 'API_UNAVAILABLE')
  }

  if (response.status === 204) return null
  const payload = await response.json().catch(() => ({}))
  if (path.endsWith('/auth/csrf') && typeof payload.token === 'string') csrfToken = payload.token
  if (!response.ok) {
    const statusText = response.statusText ? ` (${response.statusText})` : ''
    const message = payload.error?.message || `The server returned HTTP ${response.status}${statusText}. Please try again.`
    throw new ApiError(message, response.status, payload.error?.code)
  }
  return payload
}

export function apiUrl(path) {
  return `${apiBase}${path.startsWith('/') ? path : `/${path}`}`
}
