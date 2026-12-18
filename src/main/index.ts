import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'path'
import { IPC } from '@shared/ipcChannels'
import type { AppSettings, LayoutBounds, ProfileBookmarksData, Skill } from '@shared/types'
import { StorageService } from './storage/store'
import { TabManager } from './tabs/tabManager'
import { extractTabContext } from './tabs/contextExtractor'
import { AIService, type SendMessagePayload } from './ai/aiService'
import { UpdaterService } from './updater'
import { checkBookmarkUrlStatus, normalizeBookmarkUrl } from './bookmarks/linkChecker'
import { translateSingleTextToPtBr } from './translator/translatorService'
import { sendFeedback } from './feedback/feedbackService'
import { extractStructuredTabData } from './extractor/pageExtractorService'
import { executePageAgentSteps, planPageAgentSteps } from './agent/pageAgentService'
import { LocalBridgeServer } from './bridge/localBridgeServer'
import { searchHistorySemantic } from './history/historySearchService'
import { runRoutine } from './routines/routineService'
import type { AgentStep, FeedbackPayload, RoutineItem } from '@shared/types'

let mainWindow: BrowserWindow | null = null
let storage: StorageService
let tabManager: TabManager
let aiService: AIService
let updater: UpdaterService
let localBridge: LocalBridgeServer

function createWindow(): void {
  const { width: workWidth, height: workHeight } = screen.getPrimaryDisplay().workAreaSize
  const initialWidth = Math.min(1720, Math.round(workWidth * 0.92))
  const initialHeight = Math.min(1020, Math.round(workHeight * 0.92))

  mainWindow = new BrowserWindow({
    width: initialWidth,
    height: initialHeight,
    minWidth: Math.min(600, workWidth),
    minHeight: Math.min(460, workHeight),
        frame: false,
    backgroundColor: '#FAF9F5',
    title: 'Lumina',
    icon: join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  storage = new StorageService()
  tabManager = new TabManager(mainWindow, storage)
  aiService = new AIService(mainWindow, storage, tabManager)
  updater = new UpdaterService(mainWindow)
  localBridge = new LocalBridgeServer(storage, tabManager)

  registerIpcHandlers()
  updater.start()
  localBridge.syncWithSettings()

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.once('ready-to-show', () => {
    if (workWidth <= 1366 || workHeight <= 800) {
      mainWindow?.maximize()
    }
    mainWindow?.show()
    mainWindow?.focus()
  })

  mainWindow.webContents.once('did-finish-load', () => {
    tabManager.createTab('https://www.google.com')
  })

  mainWindow.on('closed', () => {
    updater?.dispose()
    mainWindow = null
  })
}

function registerIpcHandlers(): void {
  // Tabs
  ipcMain.handle(IPC.TAB_CREATE, (_e, url?: string) => tabManager.createTab(url))
  ipcMain.handle(IPC.TAB_CLOSE, (_e, tabId: string) => tabManager.closeTab(tabId))
  ipcMain.handle(IPC.TAB_SELECT, (_e, tabId: string) => tabManager.selectTab(tabId))
  ipcMain.handle(IPC.TAB_NAVIGATE, (_e, tabId: string, url: string) => tabManager.navigate(tabId, url))
  ipcMain.handle(IPC.TAB_GO_BACK, (_e, tabId: string) => tabManager.goBack(tabId))
  ipcMain.handle(IPC.TAB_GO_FORWARD, (_e, tabId: string) => tabManager.goForward(tabId))
  ipcMain.handle(IPC.TAB_RELOAD, (_e, tabId: string) => tabManager.reload(tabId))
  ipcMain.handle(IPC.TAB_LIST, () => tabManager.getState())
  ipcMain.handle(IPC.TAB_UPDATE_BOUNDS, (_e, bounds: LayoutBounds) => tabManager.updateBounds(bounds))
  ipcMain.handle(IPC.TAB_SET_VISIBILITY, (_e, visible: boolean) => tabManager.setViewsVisible(visible))
  ipcMain.handle(IPC.TAB_TRANSLATE, (_e, tabId: string) => tabManager.translateTab(tabId))
  ipcMain.handle(IPC.TAB_RESTORE_ORIGINAL, (_e, tabId: string) =>
    tabManager.restoreTabOriginal(tabId)
  )
  ipcMain.handle(IPC.TAB_TOGGLE_TRANSLATE, (_e, tabId: string) =>
    tabManager.toggleTranslateTab(tabId)
  )
  ipcMain.handle(IPC.TRANSLATE_TEXT, (_e, text: string) => translateSingleTextToPtBr(text))
  ipcMain.handle(IPC.TAB_EXTRACT_STRUCTURED, (_e, tabId: string) =>
    extractStructuredTabData(tabId, tabManager, storage)
  )

  // Profiles
  ipcMain.handle(IPC.PROFILE_LIST, () => storage.getProfiles())
  ipcMain.handle(IPC.PROFILE_SWITCH, (_e, profileId: string) => tabManager.switchProfile(profileId))

  // Bookmarks (BookmarkPro Integrated)
  const broadcastBookmarks = (profileId: string): ProfileBookmarksData => {
    const data = storage.getBookmarksData(profileId)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC.BOOKMARKS_CHANGED, { profileId, data })
    }
    return data
  }

  ipcMain.handle(IPC.TAB_OPEN_BOOKMARKS, (_e, profileId?: string) =>
    tabManager.openBookmarksTab(profileId)
  )
  ipcMain.handle(IPC.BOOKMARKS_GET, (_e, profileId?: string) =>
    storage.getBookmarksData(profileId)
  )
  ipcMain.handle(
    IPC.BOOKMARKS_SAVE_ITEM,
    (
      _e,
      profileId: string,
      payload: {
        id?: string
        title: string
        url: string
        categoryId: string | null
        favicon?: string
      }
    ) => {
      storage.saveBookmarkItem(profileId, payload)
      return broadcastBookmarks(profileId)
    }
  )
  ipcMain.handle(IPC.BOOKMARKS_DELETE_ITEMS, (_e, profileId: string, ids: string[]) => {
    storage.deleteBookmarkItems(profileId, ids)
    return broadcastBookmarks(profileId)
  })
  ipcMain.handle(
    IPC.BOOKMARKS_MOVE_ITEM,
    (_e, profileId: string, bookmarkId: string, categoryId: string | null) => {
      storage.moveBookmarkItem(profileId, bookmarkId, categoryId)
      return broadcastBookmarks(profileId)
    }
  )
  ipcMain.handle(
    IPC.BOOKMARKS_SAVE_CATEGORY,
    (
      _e,
      profileId: string,
      payload: { id?: string; title: string; parentId?: string | null; color: string }
    ) => {
      const result = storage.saveBookmarkCategory(profileId, payload)
      broadcastBookmarks(profileId)
      return result
    }
  )
  ipcMain.handle(
    IPC.BOOKMARKS_DELETE_CATEGORY,
    (_e, profileId: string, categoryId: string, mode: 'move' | 'delete') => {
      storage.deleteBookmarkCategory(profileId, categoryId, mode)
      return broadcastBookmarks(profileId)
    }
  )
  ipcMain.handle(
    IPC.BOOKMARKS_IMPORT_BATCH,
    (
      _e,
      profileId: string,
      payload: {
        categories?: { id?: string; title: string; color?: string; parentId?: string | null }[]
        bookmarks: {
          title: string
          url: string
          categoryId?: string | null
          categoryName?: string
          createdAt?: number
        }[]
      }
    ) => {
      storage.importBookmarksBatch(profileId, payload)
      return broadcastBookmarks(profileId)
    }
  )
  ipcMain.handle(IPC.BOOKMARKS_CLEAR_ALL, (_e, profileId: string) => {
    storage.clearProfileBookmarks(profileId)
    return broadcastBookmarks(profileId)
  })
  ipcMain.handle(
    IPC.BOOKMARKS_CHECK_URL,
    async (_e, profileId: string, url: string, timeoutMs = 8000) => {
      const status = await checkBookmarkUrlStatus(url, timeoutMs)
      storage.setBookmarkLinkStatus(profileId, normalizeBookmarkUrl(url), status)
      broadcastBookmarks(profileId)
      return status
    }
  )
  ipcMain.handle(IPC.BOOKMARKS_CLEAR_STATUSES, (_e, profileId: string) => {
    storage.clearBookmarkLinkStatuses(profileId)
    return broadcastBookmarks(profileId)
  })
  ipcMain.handle(
    IPC.BOOKMARKS_SET_VIEW_MODE,
    (_e, profileId: string, viewMode: 'grid' | 'list') => {
      storage.setBookmarkViewMode(profileId, viewMode)
      return broadcastBookmarks(profileId)
    }
  )

  // AI & Context
  ipcMain.handle(IPC.AI_GET_PAGE_CONTEXT, (_e, tabId: string) =>
    extractTabContext(tabId, tabManager, storage)
  )
  ipcMain.handle(IPC.AI_SEND_MESSAGE, (_e, payload: SendMessagePayload) =>
    aiService.sendMessage(payload)
  )

  // Settings & Skills
  ipcMain.handle(IPC.SETTINGS_GET, () => storage.getSettings())
  ipcMain.handle(IPC.SETTINGS_SAVE_API_KEY, (_e, apiKey: string) => storage.saveGeminiApiKey(apiKey))
  ipcMain.handle(IPC.SETTINGS_UPDATE, (_e, partial: Partial<Omit<AppSettings, 'hasApiKey'>>) => {
    const updated = storage.updateSettings(partial)
    localBridge.syncWithSettings()
    return updated
  })
  ipcMain.handle(IPC.SKILLS_LIST, () => storage.getSkills())
  ipcMain.handle(IPC.SKILLS_SAVE, (_e, skill: Skill) => storage.saveSkill(skill))
  ipcMain.handle(IPC.SKILLS_DELETE, (_e, skillId: string) => storage.deleteSkill(skillId))

  // Auto-update
  ipcMain.handle(IPC.UPDATE_GET_STATUS, () => updater.getStatus())
  ipcMain.handle(IPC.UPDATE_CHECK, () => updater.check())
  ipcMain.handle(IPC.UPDATE_INSTALL, () => updater.install())

  // Feedback & Suggestions
  ipcMain.handle(IPC.FEEDBACK_SEND, (_e, payload: FeedbackPayload) => sendFeedback(payload))

  // Page Agent Executor
  ipcMain.handle(IPC.AGENT_PLAN_STEPS, (_e, tabId: string, goal: string) =>
    planPageAgentSteps(tabId, goal, tabManager, storage)
  )
  ipcMain.handle(IPC.AGENT_EXECUTE_STEPS, (_e, tabId: string, steps: AgentStep[]) =>
    executePageAgentSteps(tabId, steps, tabManager, storage)
  )

  // Semantic History Search
  ipcMain.handle(IPC.HISTORY_SEARCH, (_e, query: string, useAi = false) =>
    searchHistorySemantic(query, useAi, storage)
  )

  // Routines & Monitoring
  ipcMain.handle(IPC.ROUTINES_LIST, () => storage.getRoutines())
  ipcMain.handle(IPC.ROUTINES_SAVE, (_e, routine: RoutineItem) => storage.saveRoutine(routine))
  ipcMain.handle(IPC.ROUTINES_DELETE, (_e, routineId: string) => storage.deleteRoutine(routineId))
  ipcMain.handle(IPC.ROUTINES_RUN, (_e, routineId: string) => runRoutine(routineId, storage))

  // Local Bridge (MCP / HTTP API)
  ipcMain.handle(IPC.BRIDGE_GET_STATUS, () => localBridge.getStatus())

  // Window Controls
  ipcMain.handle(IPC.WINDOW_MINIMIZE, () => mainWindow?.minimize())
  ipcMain.handle(IPC.WINDOW_MAXIMIZE, () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle(IPC.WINDOW_CLOSE, () => mainWindow?.close())
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
