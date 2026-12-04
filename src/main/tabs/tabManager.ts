import { BrowserWindow, WebContentsView, session } from 'electron'
import { randomUUID } from 'crypto'
import type { LayoutBounds, TabInfo } from '@shared/types'
import { IPC } from '@shared/ipcChannels'
import type { StorageService } from '../storage/store'

interface ManagedTab {
  info: TabInfo
  view: WebContentsView
}

const DEFAULT_HOME_URL = 'https://www.google.com'

export function normalizeUrl(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) return DEFAULT_HOME_URL

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }

  // Domain-like pattern (e.g., diabrowser.com, localhost:3000)
  if (/^(localhost(:\d+)?|([a-z0-9-]+\.)+[a-z]{2,})(\/.*)?$/i.test(trimmed) && !trimmed.includes(' ')) {
    return trimmed.startsWith('localhost') ? `http://${trimmed}` : `https://${trimmed}`
  }

  // Fallback to Google Search
  return `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`
}

export class TabManager {
  private window: BrowserWindow
  private storage: StorageService
  private tabs: Map<string, ManagedTab> = new Map()
  private activeTabId: string | null = null
  private activeProfileId: string
  private bounds: LayoutBounds = { x: 0, y: 92, width: 1200, height: 700 }
  private viewsVisible = true

  constructor(window: BrowserWindow, storage: StorageService) {
    this.window = window
    this.storage = storage
    this.activeProfileId = storage.getSettings().activeProfileId
  }

  createTab(rawUrl?: string, profileId?: string): TabInfo {
    const targetProfileId = profileId ?? this.activeProfileId
    const profile = this.storage.getProfile(targetProfileId)
    const tabSession = session.fromPartition(profile.partition)

    const view = new WebContentsView({
      webPreferences: {
        session: tabSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    })

    const id = randomUUID()
    const url = normalizeUrl(rawUrl ?? DEFAULT_HOME_URL)

    const info: TabInfo = {
      id,
      title: 'Nova aba',
      url,
      favicon: '',
      isLoading: true,
      canGoBack: false,
      canGoForward: false,
      profileId: profile.id
    }

    const managed: ManagedTab = { info, view }
    this.tabs.set(id, managed)

    this.attachWebContentsEvents(managed)

    view.webContents.loadURL(url).catch((err) => {
      console.error(`[TabManager] Failed to load URL ${url}:`, err)
    })

    this.selectTab(id)
    return info
  }

  private attachWebContentsEvents(managed: ManagedTab): void {
    const { view, info } = managed
    const wc = view.webContents

    wc.setWindowOpenHandler(({ url }) => {
      if (url && /^https?:\/\//i.test(url)) {
        this.createTab(url, info.profileId)
      }
      return { action: 'deny' }
    })

    const syncNavState = (): void => {
      info.url = wc.getURL() || info.url
      info.title = wc.getTitle() || info.title || 'Nova aba'
      info.canGoBack = wc.navigationHistory.canGoBack()
      info.canGoForward = wc.navigationHistory.canGoForward()
      this.broadcastState()
    }

    wc.on('did-start-loading', () => {
      info.isLoading = true
      this.broadcastState()
    })

    wc.on('did-stop-loading', () => {
      info.isLoading = false
      syncNavState()
    })

    wc.on('page-title-updated', (_e, title) => {
      info.title = title || info.url
      this.broadcastState()
    })

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (favicons.length > 0) {
        info.favicon = favicons[0]
        this.broadcastState()
      }
    })

    wc.on('did-navigate', (_e, url) => {
      info.url = url
      syncNavState()
      this.storage.addHistory({
        url,
        title: info.title,
        visitedAt: Date.now(),
        profileId: info.profileId
      })
    })

    wc.on('did-navigate-in-page', (_e, url) => {
      info.url = url
      syncNavState()
    })
  }

  selectTab(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (!target) return

    // Detach current active view
    if (this.activeTabId && this.activeTabId !== tabId) {
      const current = this.tabs.get(this.activeTabId)
      if (current) {
        try {
          this.window.contentView.removeChildView(current.view)
        } catch {
          // Ignore if already detached
        }
      }
    }

    this.activeTabId = tabId
    if (this.viewsVisible) {
      this.window.contentView.addChildView(target.view)
      target.view.setBounds(this.bounds)
    }

    this.broadcastState()
  }

  closeTab(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (!target) return

    try {
      this.window.contentView.removeChildView(target.view)
    } catch {
      // Ignore
    }

    if (!target.view.webContents.isDestroyed()) {
      target.view.webContents.close()
    }

    const profileId = target.info.profileId
    this.tabs.delete(tabId)

    if (this.activeTabId === tabId) {
      this.activeTabId = null
      const remainingInProfile = this.getTabsForProfile(profileId)
      if (remainingInProfile.length > 0) {
        this.selectTab(remainingInProfile[remainingInProfile.length - 1].id)
      } else {
        this.createTab(DEFAULT_HOME_URL, profileId)
      }
    } else {
      this.broadcastState()
    }
  }

  navigate(tabId: string, rawUrl: string): void {
    const target = this.tabs.get(tabId)
    if (!target) return
    const url = normalizeUrl(rawUrl)
    target.view.webContents.loadURL(url).catch((err) => {
      console.error(`[TabManager] Navigate error:`, err)
    })
  }

  goBack(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (target?.view.webContents.navigationHistory.canGoBack()) {
      target.view.webContents.navigationHistory.goBack()
    }
  }

  goForward(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (target?.view.webContents.navigationHistory.canGoForward()) {
      target.view.webContents.navigationHistory.goForward()
    }
  }

  reload(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (!target) return
    if (target.info.isLoading) {
      target.view.webContents.stop()
    } else {
      target.view.webContents.reload()
    }
  }

  updateBounds(bounds: LayoutBounds): void {
    this.bounds = {
      x: Math.max(0, Math.round(bounds.x)),
      y: Math.max(0, Math.round(bounds.y)),
      width: Math.max(0, Math.round(bounds.width)),
      height: Math.max(0, Math.round(bounds.height))
    }

    if (this.activeTabId && this.viewsVisible) {
      const current = this.tabs.get(this.activeTabId)
      if (current) {
        current.view.setBounds(this.bounds)
      }
    }
  }

  setViewsVisible(visible: boolean): void {
    if (this.viewsVisible === visible) return
    this.viewsVisible = visible

    if (!this.activeTabId) return
    const current = this.tabs.get(this.activeTabId)
    if (!current) return

    if (visible) {
      this.window.contentView.addChildView(current.view)
      current.view.setBounds(this.bounds)
    } else {
      try {
        this.window.contentView.removeChildView(current.view)
      } catch {
        // Ignore
      }
    }
  }

  switchProfile(profileId: string): void {
    const profile = this.storage.getProfile(profileId)
    this.activeProfileId = profile.id
    this.storage.updateSettings({ activeProfileId: profile.id })

    // Detach current tab view
    if (this.activeTabId) {
      const current = this.tabs.get(this.activeTabId)
      if (current) {
        try {
          this.window.contentView.removeChildView(current.view)
        } catch {
          // Ignore
        }
      }
      this.activeTabId = null
    }

    const profileTabs = this.getTabsForProfile(profile.id)
    if (profileTabs.length > 0) {
      this.selectTab(profileTabs[0].id)
    } else {
      this.createTab(DEFAULT_HOME_URL, profile.id)
    }
  }

  getTabView(tabId: string): WebContentsView | undefined {
    return this.tabs.get(tabId)?.view
  }

  getTabInfo(tabId: string): TabInfo | undefined {
    return this.tabs.get(tabId)?.info
  }

  getActiveTabId(): string | null {
    return this.activeTabId
  }

  getTabsForProfile(profileId?: string): TabInfo[] {
    const pid = profileId ?? this.activeProfileId
    return Array.from(this.tabs.values())
      .filter((t) => t.info.profileId === pid)
      .map((t) => ({ ...t.info }))
  }

  getState(): { tabs: TabInfo[]; activeTabId: string | null; activeProfileId: string } {
    return {
      tabs: this.getTabsForProfile(this.activeProfileId),
      activeTabId: this.activeTabId,
      activeProfileId: this.activeProfileId
    }
  }

  private broadcastState(): void {
    if (!this.window.isDestroyed()) {
      this.window.webContents.send(IPC.TAB_STATE_CHANGED, this.getState())
    }
  }
}
