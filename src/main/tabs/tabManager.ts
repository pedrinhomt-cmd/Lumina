import { BrowserWindow, Menu, WebContentsView, clipboard, session } from 'electron'
import { randomUUID } from 'crypto'
import { LUMINA_BOOKMARKS_URL, type LayoutBounds, type TabInfo } from '@shared/types'
import { IPC } from '@shared/ipcChannels'
import type { StorageService } from '../storage/store'
import { isDomainBlocked } from './contextExtractor'
import {
  detectWebContentsLanguage,
  restoreOriginalWebContentsDom,
  showSelectionTranslationOverlay,
  translateSingleTextToPtBr,
  translateWebContentsDom
} from '../translator/translatorService'

interface ManagedTab {
  info: TabInfo
  view: WebContentsView
  manualSkipAutoTranslateUrl?: string
}

const DEFAULT_HOME_URL = 'https://www.google.com'

export function isInternalBookmarksUrl(url: string): boolean {
  return url === LUMINA_BOOKMARKS_URL
}

export function normalizeUrl(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) return DEFAULT_HOME_URL

  const lower = trimmed.toLowerCase()
  if (
    lower === LUMINA_BOOKMARKS_URL ||
    lower === 'lumina://favoritos' ||
    lower === 'about:bookmarks'
  ) {
    return LUMINA_BOOKMARKS_URL
  }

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
    const isBookmarks = isInternalBookmarksUrl(url)

    const info: TabInfo = {
      id,
      title: isBookmarks ? 'Favorito by BookmarkPro' : 'Nova aba',
      url,
      favicon: '',
      isLoading: !isBookmarks,
      canGoBack: false,
      canGoForward: false,
      profileId: profile.id
    }

    const managed: ManagedTab = { info, view }
    this.tabs.set(id, managed)

    this.attachWebContentsEvents(managed)

    if (!isBookmarks) {
      view.webContents.loadURL(url).catch((err) => {
        console.error(`[TabManager] Failed to load URL ${url}:`, err)
      })
    }

    this.selectTab(id)
    return info
  }

  openBookmarksTab(profileId?: string): TabInfo {
    const targetProfileId = profileId ?? this.activeProfileId
    const existing = this.getTabsForProfile(targetProfileId).find((t) =>
      isInternalBookmarksUrl(t.url)
    )
    if (existing) {
      this.selectTab(existing.id)
      return existing
    }
    return this.createTab(LUMINA_BOOKMARKS_URL, targetProfileId)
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

    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return
      const key = input.key.toLowerCase()
      if (input.alt && !input.control && !input.meta && key === 'b') {
        event.preventDefault()
        this.openBookmarksTab(info.profileId)
      } else if (input.alt && !input.control && !input.meta && key === 't') {
        event.preventDefault()
        void this.toggleTranslateTab(info.id)
      } else if (input.control && !input.alt && !input.meta && key === 'd') {
        event.preventDefault()
        if (!this.window.isDestroyed()) {
          this.window.webContents.send(IPC.BOOKMARKS_QUICK_TRIGGER)
        }
      } else if (input.control && !input.alt && !input.meta && key === 't') {
        event.preventDefault()
        this.createTab(undefined, info.profileId)
      } else if (input.control && !input.alt && !input.meta && key === 'w') {
        event.preventDefault()
        this.closeTab(info.id)
      }
    })

    wc.on('context-menu', (_event, params) => {
      if (isInternalBookmarksUrl(info.url)) return

      const selectedText = (params.selectionText || '').trim()
      const template: Electron.MenuItemConstructorOptions[] = []

      if (selectedText) {
        template.push({
          label: '🌐 Traduzir seleção para Português',
          click: () => {
            void (async () => {
              try {
                const { translatedText, detectedLang } =
                  await translateSingleTextToPtBr(selectedText)
                await showSelectionTranslationOverlay(
                  wc,
                  selectedText,
                  translatedText,
                  detectedLang
                )
              } catch (err) {
                console.error('[Translator] Failed to translate selection:', err)
              }
            })()
          }
        })
        template.push({ label: 'Copiar', role: 'copy' })
        template.push({ type: 'separator' })
      } else if (params.isEditable) {
        template.push(
          { label: 'Recortar', role: 'cut' },
          { label: 'Copiar', role: 'copy' },
          { label: 'Colar', role: 'paste' },
          { label: 'Selecionar tudo', role: 'selectAll' },
          { type: 'separator' }
        )
      }

      if (params.linkURL && /^https?:\/\//i.test(params.linkURL)) {
        template.push(
          {
            label: 'Abrir link em nova aba',
            click: () => this.createTab(params.linkURL, info.profileId)
          },
          {
            label: 'Copiar endereço do link',
            click: () => clipboard.writeText(params.linkURL)
          },
          { type: 'separator' }
        )
      }

      template.push({
        label: info.isTranslated
          ? '↩ Mostrar página no idioma original (Alt+T)'
          : '🌐 Traduzir página para Português (Alt+T)',
        click: () => {
          void this.toggleTranslateTab(info.id)
        }
      })

      if (info.isTranslated) {
        template.push({
          label: '↻ Traduzir novos textos carregados',
          click: () => {
            void this.translateTab(info.id)
          }
        })
      }

      template.push(
        { type: 'separator' },
        {
          label: 'Voltar',
          enabled: info.canGoBack,
          click: () => this.goBack(info.id)
        },
        {
          label: 'Avançar',
          enabled: info.canGoForward,
          click: () => this.goForward(info.id)
        },
        {
          label: 'Recarregar página',
          click: () => this.reload(info.id)
        }
      )

      const menu = Menu.buildFromTemplate(template)
      menu.popup({ window: this.window })
    })

    const syncNavState = (): void => {
      if (isInternalBookmarksUrl(info.url)) return
      info.url = wc.getURL() || info.url
      info.title = wc.getTitle() || info.title || 'Nova aba'
      info.canGoBack = wc.navigationHistory.canGoBack()
      info.canGoForward = wc.navigationHistory.canGoForward()
      this.broadcastState()
    }

    wc.on('did-start-loading', () => {
      if (isInternalBookmarksUrl(info.url)) return
      info.isLoading = true
      this.broadcastState()
    })

    wc.on('did-stop-loading', () => {
      if (isInternalBookmarksUrl(info.url)) return
      info.isLoading = false
      syncNavState()

      void (async () => {
        const lang = await detectWebContentsLanguage(wc)
        if (wc.isDestroyed() || isInternalBookmarksUrl(info.url)) return
        info.detectedLang = lang
        this.broadcastState()

        const settings = this.storage.getSettings()
        if (
          settings.autoTranslateToPt &&
          lang &&
          lang !== 'pt' &&
          !info.isTranslated &&
          managed.manualSkipAutoTranslateUrl !== info.url &&
          !isDomainBlocked(info.url, settings.blockedDomains)
        ) {
          await this.translateTab(info.id)
        }
      })()
    })

    wc.on('page-title-updated', (_e, title) => {
      if (isInternalBookmarksUrl(info.url)) return
      info.title = title || info.url
      this.broadcastState()
    })

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (isInternalBookmarksUrl(info.url)) return
      if (favicons.length > 0) {
        info.favicon = favicons[0]
        this.broadcastState()
      }
    })

    wc.on('did-navigate', (_e, url) => {
      if (isInternalBookmarksUrl(info.url)) return
      info.url = url
      info.isTranslated = false
      info.isTranslating = false
      info.detectedLang = undefined
      if (managed.manualSkipAutoTranslateUrl && managed.manualSkipAutoTranslateUrl !== url) {
        managed.manualSkipAutoTranslateUrl = undefined
      }
      syncNavState()
      this.storage.addHistory({
        url,
        title: info.title,
        visitedAt: Date.now(),
        profileId: info.profileId
      })
    })

    wc.on('did-navigate-in-page', (_e, url) => {
      if (isInternalBookmarksUrl(info.url)) return
      info.url = url
      syncNavState()
      if (info.isTranslated) {
        setTimeout(() => {
          if (!wc.isDestroyed() && info.isTranslated) {
            void this.translateTab(info.id)
          }
        }, 400)
      }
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
    if (this.viewsVisible && !isInternalBookmarksUrl(target.info.url)) {
      this.window.contentView.addChildView(target.view)
      target.view.setBounds(this.bounds)
    } else {
      try {
        this.window.contentView.removeChildView(target.view)
      } catch {
        // Ignore if not attached
      }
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

    if (isInternalBookmarksUrl(url)) {
      try {
        this.window.contentView.removeChildView(target.view)
      } catch {
        // Ignore
      }
      if (target.info.isLoading) {
        target.view.webContents.stop()
      }
      target.info.url = LUMINA_BOOKMARKS_URL
      target.info.title = 'Favorito by BookmarkPro'
      target.info.favicon = ''
      target.info.isLoading = false
      this.broadcastState()
      return
    }

    const wasInternal = isInternalBookmarksUrl(target.info.url)
    target.info.url = url
    target.info.isLoading = true

    if (wasInternal && this.activeTabId === tabId && this.viewsVisible) {
      this.window.contentView.addChildView(target.view)
      target.view.setBounds(this.bounds)
    }

    this.broadcastState()
    target.view.webContents.loadURL(url).catch((err) => {
      console.error(`[TabManager] Navigate error:`, err)
    })
  }

  goBack(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (!target || isInternalBookmarksUrl(target.info.url)) return
    if (target.view.webContents.navigationHistory.canGoBack()) {
      target.view.webContents.navigationHistory.goBack()
    }
  }

  goForward(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (!target || isInternalBookmarksUrl(target.info.url)) return
    if (target.view.webContents.navigationHistory.canGoForward()) {
      target.view.webContents.navigationHistory.goForward()
    }
  }

  async translateTab(tabId: string): Promise<void> {
    const target = this.tabs.get(tabId)
    if (!target || isInternalBookmarksUrl(target.info.url) || target.info.isTranslating) return
    if (target.view.webContents.isDestroyed()) return

    target.info.isTranslating = true
    target.manualSkipAutoTranslateUrl = undefined
    this.broadcastState()

    try {
      const { detectedLang } = await translateWebContentsDom(target.view.webContents, (lang) => {
        target.info.detectedLang = lang
        this.broadcastState()
      })
      target.info.detectedLang = detectedLang || target.info.detectedLang
      target.info.isTranslated = true
    } catch (err) {
      console.error(`[TabManager] Translate error on tab ${tabId}:`, err)
    } finally {
      target.info.isTranslating = false
      this.broadcastState()
    }
  }

  async restoreTabOriginal(tabId: string): Promise<void> {
    const target = this.tabs.get(tabId)
    if (!target || isInternalBookmarksUrl(target.info.url)) return
    if (target.view.webContents.isDestroyed()) return

    target.manualSkipAutoTranslateUrl = target.info.url
    try {
      await restoreOriginalWebContentsDom(target.view.webContents)
    } catch (err) {
      console.error(`[TabManager] Restore original error on tab ${tabId}:`, err)
    }
    target.info.isTranslated = false
    target.info.isTranslating = false
    this.broadcastState()
  }

  async toggleTranslateTab(tabId: string): Promise<void> {
    const target = this.tabs.get(tabId)
    if (!target || isInternalBookmarksUrl(target.info.url)) return
    if (target.info.isTranslated) {
      await this.restoreTabOriginal(tabId)
    } else {
      await this.translateTab(tabId)
    }
  }

  reload(tabId: string): void {
    const target = this.tabs.get(tabId)
    if (!target) return
    if (isInternalBookmarksUrl(target.info.url)) {
      this.broadcastState()
      return
    }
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
      if (current && !isInternalBookmarksUrl(current.info.url)) {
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

    if (visible && !isInternalBookmarksUrl(current.info.url)) {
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
