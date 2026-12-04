import { app, type BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import { IPC } from '@shared/ipcChannels'
import type { UpdateStatus } from '@shared/types'

const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000 // a cada 4 horas
const FIRST_CHECK_DELAY_MS = 8 * 1000

/**
 * Atualização automática via GitHub Releases (electron-updater).
 * Só funciona na versão instalada (NSIS). Em modo dev ou no .exe portátil fica desativado.
 */
export class UpdaterService {
  private window: BrowserWindow
  private status: UpdateStatus
  private timer: NodeJS.Timeout | null = null

  constructor(window: BrowserWindow) {
    this.window = window
    this.status = { state: 'idle', currentVersion: app.getVersion() }
  }

  get isSupported(): boolean {
    // PORTABLE_EXECUTABLE_DIR é definido pelo electron-builder quando roda o .exe portátil
    return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR
  }

  start(): void {
    if (!this.isSupported) {
      this.setStatus({ state: 'unsupported' })
      return
    }

    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true

    autoUpdater.on('checking-for-update', () => this.setStatus({ state: 'checking' }))
    autoUpdater.on('update-available', (info) =>
      this.setStatus({ state: 'downloading', version: info.version, percent: 0 })
    )
    autoUpdater.on('update-not-available', () => this.setStatus({ state: 'up-to-date' }))
    autoUpdater.on('download-progress', (p) =>
      this.setStatus({ state: 'downloading', percent: Math.round(p.percent) })
    )
    autoUpdater.on('update-downloaded', (info) =>
      this.setStatus({ state: 'downloaded', version: info.version, percent: 100 })
    )
    autoUpdater.on('error', (err) => {
      console.error('[Updater] Error:', err)
      this.setStatus({ state: 'error', error: err?.message ?? String(err) })
    })

    setTimeout(() => void this.check(), FIRST_CHECK_DELAY_MS)
    this.timer = setInterval(() => void this.check(), CHECK_INTERVAL_MS)
  }

  async check(): Promise<UpdateStatus> {
    if (!this.isSupported) return this.status
    // Não interrompe um download em andamento ou uma atualização já baixada
    if (this.status.state === 'downloading' || this.status.state === 'downloaded') return this.status
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      this.setStatus({ state: 'error', error: err instanceof Error ? err.message : String(err) })
    }
    return this.status
  }

  install(): void {
    if (this.status.state !== 'downloaded') return
    // isSilent=true (atualização rápida one-click sem assistente), isForceRunAfter=true (reabre o Lumina)
    autoUpdater.quitAndInstall(true, true)
  }

  getStatus(): UpdateStatus {
    return this.status
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer)
  }

  private setStatus(partial: Partial<UpdateStatus>): void {
    const next: UpdateStatus = { ...this.status, ...partial }
    if (partial.state && partial.state !== 'error') delete next.error
    this.status = next
    if (!this.window.isDestroyed()) {
      this.window.webContents.send(IPC.UPDATE_STATUS, this.status)
    }
  }
}
