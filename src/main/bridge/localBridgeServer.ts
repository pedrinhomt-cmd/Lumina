import { app } from 'electron'
import http, { type IncomingMessage, type ServerResponse } from 'node:http'
import type { StorageService } from '../storage/store'
import type { TabManager } from '../tabs/tabManager'
import { extractStructuredTabData } from '../extractor/pageExtractorService'

export interface BridgeStatus {
  running: boolean
  port: number
  token: string
  url: string
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': 'http://127.0.0.1'
  })
  res.end(JSON.stringify(data))
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const raw = Buffer.concat(chunks).toString('utf-8').trim()
  if (!raw) return {}
  return JSON.parse(raw) as Record<string, unknown>
}

export class LocalBridgeServer {
  private server: http.Server | null = null
  private storage: StorageService
  private tabManager: TabManager

  constructor(storage: StorageService, tabManager: TabManager) {
    this.storage = storage
    this.tabManager = tabManager
  }

  getStatus(): BridgeStatus {
    const settings = this.storage.getSettings()
    const port = settings.localBridgePort ?? 47821
    const token = this.storage.ensureBridgeToken()
    return {
      running: Boolean(this.server?.listening),
      port,
      token,
      url: `http://127.0.0.1:${port}`
    }
  }

  syncWithSettings(): BridgeStatus {
    const settings = this.storage.getSettings()
    if (settings.localBridgeEnabled) {
      if (!this.server?.listening) {
        this.start()
      }
    } else if (this.server?.listening) {
      this.stop()
    }
    return this.getStatus()
  }

  start(): void {
    if (this.server?.listening) return
    const settings = this.storage.getSettings()
    const port = settings.localBridgePort ?? 47821
    const token = this.storage.ensureBridgeToken()

    this.server = http.createServer((req, res) => {
      void this.handleRequest(req, res, token)
    })

    this.server.on('error', (err) => {
      console.error('[LocalBridge] Server error:', err)
    })

    this.server.listen(port, '127.0.0.1', () => {
      console.log(`[LocalBridge] Listening on http://127.0.0.1:${port}`)
    })
  }

  stop(): void {
    if (this.server) {
      this.server.close()
      this.server = null
    }
  }

  private async handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
    expectedToken: string
  ): Promise<void> {
    try {
      const auth = req.headers.authorization || ''
      if (auth !== `Bearer ${expectedToken}`) {
        sendJson(res, 401, { error: 'Unauthorized: invalid or missing Bearer token' })
        return
      }

      const urlObj = new URL(req.url || '/', 'http://127.0.0.1')
      const path = urlObj.pathname
      const method = (req.method || 'GET').toUpperCase()

      if (method === 'GET' && path === '/health') {
        sendJson(res, 200, { ok: true, app: 'Lumina', version: app.getVersion() })
        return
      }

      if (method === 'GET' && path === '/tabs') {
        sendJson(res, 200, this.tabManager.getState())
        return
      }

      if (method === 'POST' && path === '/tabs/open') {
        const body = await readJsonBody(req)
        const targetUrl = typeof body.url === 'string' ? body.url : undefined
        const profileId = typeof body.profileId === 'string' ? body.profileId : undefined
        const tab = this.tabManager.createTab(targetUrl, profileId)
        sendJson(res, 200, tab)
        return
      }

      const extractMatch = path.match(/^\/tabs\/([^/]+)\/extract$/)
      if (method === 'GET' && extractMatch) {
        const data = await extractStructuredTabData(
          extractMatch[1],
          this.tabManager,
          this.storage
        )
        sendJson(res, 200, data)
        return
      }

      const translateMatch = path.match(/^\/tabs\/([^/]+)\/translate$/)
      if (method === 'POST' && translateMatch) {
        await this.tabManager.translateTab(translateMatch[1])
        sendJson(res, 200, { ok: true })
        return
      }

      if (method === 'GET' && path === '/bookmarks') {
        const profileId = urlObj.searchParams.get('profileId') || undefined
        sendJson(res, 200, this.storage.getBookmarksData(profileId))
        return
      }

      sendJson(res, 404, { error: 'Not found' })
    } catch (err) {
      sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) })
    }
  }
}
