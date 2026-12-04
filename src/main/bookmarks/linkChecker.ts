import type { BookmarkLinkStatus } from '@shared/types'

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Lumina/0.1'

export function normalizeBookmarkUrl(url: string): string {
  if (!url) return ''
  return url.trim().replace(/\/+$/, '').toLowerCase()
}

export async function checkBookmarkUrlStatus(
  url: string,
  timeoutMs = 8000
): Promise<BookmarkLinkStatus> {
  const testedAt = Date.now()
  if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
    return { status: 'online', code: 'Local', testedAt }
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    let response: Response
    try {
      response = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      })

      // Alguns servidores bloqueiam HEAD (405/403/400/501) mas respondem normalmente via GET
      if (response.status === 405 || response.status === 403 || response.status === 501 || response.status === 400) {
        response = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: {
            'User-Agent': BROWSER_USER_AGENT,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          }
        })
      }
    } catch (headErr) {
      if (headErr instanceof Error && headErr.name === 'AbortError') {
        throw headErr
      }
      response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      })
    }

    clearTimeout(timeoutId)

    // 2xx-3xx = online; 401/403/429 = servidor ativo (painel autenticado ou proteção anti-bot)
    if (
      (response.status >= 200 && response.status < 400) ||
      response.status === 401 ||
      response.status === 403 ||
      response.status === 429
    ) {
      return { status: 'online', code: response.status, testedAt }
    }

    return {
      status: 'broken',
      code: response.status,
      error: `Código HTTP ${response.status}`,
      testedAt
    }
  } catch (err) {
    clearTimeout(timeoutId)
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        status: 'broken',
        code: 'Timeout',
        error: 'Tempo limite esgotado (+8s)',
        testedAt
      }
    }
    return {
      status: 'broken',
      code: 'Offline',
      error: 'Servidor inacessível ou fora do ar',
      testedAt
    }
  }
}
