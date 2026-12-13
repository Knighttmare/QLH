export type SupabaseServerConfig = { url: string; serviceRoleKey: string }

export function getSupabaseServerConfig(): SupabaseServerConfig {
  const urlValue = process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

  if (!urlValue || !serviceRoleKey) {
    const missing = [
      !urlValue && 'SUPABASE_URL (or the legacy VITE_SUPABASE_URL fallback)',
      !serviceRoleKey && 'SUPABASE_SERVICE_ROLE_KEY',
    ].filter(Boolean).join(' and ')
    throw new Error(`Supabase server settings are incomplete. Set ${missing} in the server environment.`)
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(urlValue)
  } catch {
    throw new Error('SUPABASE_URL must be a valid Supabase project URL, for example https://your-project.supabase.co.')
  }

  const isLocal = ['localhost', '127.0.0.1', '::1'].includes(parsedUrl.hostname)
  if (!['https:', ...(isLocal ? ['http:'] : [])].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password || parsedUrl.search || parsedUrl.hash) {
    throw new Error('SUPABASE_URL must use HTTPS and must not contain credentials, query parameters, or a fragment.')
  }

  return { url: parsedUrl.toString().replace(/\/$/, ''), serviceRoleKey }
}

export function supabaseAuthHeaders(serviceRoleKey: string, extra: Record<string, string> = {}) {
  return { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, ...extra }
}

export async function fetchSupabase(url: string, init: RequestInit, action: string) {
  try {
    return await fetch(url, init)
  } catch {
    throw new Error(`Could not reach Supabase while ${action}. Check SUPABASE_URL and the server's outbound network connection.`)
  }
}

export async function supabaseResponseError(response: Response, action: string) {
  let detail = ''
  try {
    const body = await response.text()
    if (body) {
      try {
        const parsed = JSON.parse(body) as { message?: unknown; error?: unknown; error_description?: unknown; code?: unknown }
        const message = [parsed.message, parsed.error_description, parsed.error].find((value) => typeof value === 'string')
        const code = typeof parsed.code === 'string' ? ` (${parsed.code})` : ''
        if (typeof message === 'string') detail = `${message}${code}`
      } catch {
        detail = body.replace(/\s+/g, ' ').slice(0, 240)
      }
    }
  } catch {
    // Keep the status-based message below if the body cannot be read.
  }

  const statusText = response.statusText || 'request rejected'
  return new Error(`${action} failed (HTTP ${response.status}${detail ? `: ${detail}` : ` — ${statusText}`}).`)
}
