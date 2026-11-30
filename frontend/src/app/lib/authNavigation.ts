const evaluationPath = '/eval-2026'

export function loginPath(pathname: string, ssoFailed: boolean) {
  const params = new URLSearchParams()
  if (pathname === evaluationPath) params.set('next', evaluationPath)
  if (ssoFailed) params.set('sso', 'retry')
  return params.size ? `/login?${params}` : '/login'
}

export function afterLogin() {
  const next = new URLSearchParams(window.location.search).get('next')
  return next === evaluationPath ? evaluationPath : '/'
}

export async function retryAuthRequest<T>(request: () => Promise<T>) {
  try {
    return await request()
  } catch (error) {
    if (!(error instanceof RetryableAuthError)) throw error
    await new Promise(resolve => setTimeout(resolve, 700))
    return request()
  }
}

export class RetryableAuthError extends Error {}

export async function requestAuth(path: string, init?: RequestInit) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)
  try {
    const response = await fetch(path, {
      ...init, credentials: 'include', cache: 'no-store', signal: controller.signal,
    })
    if (response.status >= 500 || response.status === 408) throw new RetryableAuthError()
    return response
  } catch {
    throw new RetryableAuthError()
  } finally {
    clearTimeout(timeout)
  }
}

export function takeSsoToken() {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  if (!hash.has('sso')) return null
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  return (hash.get('sso') || '').replace(/\s/g, '')
}
