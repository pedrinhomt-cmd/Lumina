import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipcChannels'
import type {
  AgentExecResult,
  AgentPlan,
  AgentStep,
  AppSettings,
  BookmarkCategory,
  BookmarkLinkStatus,
  ChatMessage,
  ExtractedPageData,
  FeedbackPayload,
  FeedbackResponse,
  HistorySearchResult,
  LayoutBounds,
  PageContext,
  ProfileBookmarksData,
  ProfileInfo,
  RoutineItem,
  Skill,
  StreamEvent,
  TabInfo,
  UpdateStatus
} from '@shared/types'

export interface TabStatePayload {
  tabs: TabInfo[]
  activeTabId: string | null
  activeProfileId: string
}

export interface SendMessageRequest {
  requestId: string
  prompt: string
  history: Pick<ChatMessage, 'role' | 'content'>[]
  contextTabIds: string[]
}

const lunubaApi = {
  tabs: {
    create: (url?: string): Promise<TabInfo> => ipcRenderer.invoke(IPC.TAB_CREATE, url),
    close: (tabId: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_CLOSE, tabId),
    select: (tabId: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_SELECT, tabId),
    navigate: (tabId: string, url: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_NAVIGATE, tabId, url),
    goBack: (tabId: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_GO_BACK, tabId),
    goForward: (tabId: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_GO_FORWARD, tabId),
    reload: (tabId: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_RELOAD, tabId),
    list: (): Promise<TabStatePayload> => ipcRenderer.invoke(IPC.TAB_LIST),
    updateBounds: (bounds: LayoutBounds): Promise<void> => ipcRenderer.invoke(IPC.TAB_UPDATE_BOUNDS, bounds),
    setVisibility: (visible: boolean): Promise<void> => ipcRenderer.invoke(IPC.TAB_SET_VISIBILITY, visible),
    onStateChanged: (callback: (state: TabStatePayload) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, state: TabStatePayload): void => callback(state)
      ipcRenderer.on(IPC.TAB_STATE_CHANGED, listener)
      return () => ipcRenderer.removeListener(IPC.TAB_STATE_CHANGED, listener)
    },
    openBookmarks: (profileId?: string): Promise<TabInfo> =>
      ipcRenderer.invoke(IPC.TAB_OPEN_BOOKMARKS, profileId),
    translate: (tabId: string): Promise<void> => ipcRenderer.invoke(IPC.TAB_TRANSLATE, tabId),
    restoreOriginal: (tabId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.TAB_RESTORE_ORIGINAL, tabId),
    toggleTranslate: (tabId: string): Promise<void> =>
      ipcRenderer.invoke(IPC.TAB_TOGGLE_TRANSLATE, tabId),
    extractStructured: (tabId: string): Promise<ExtractedPageData> =>
      ipcRenderer.invoke(IPC.TAB_EXTRACT_STRUCTURED, tabId)
  },
  translator: {
    translateText: (
      text: string
    ): Promise<{ translatedText: string; detectedLang: string }> =>
      ipcRenderer.invoke(IPC.TRANSLATE_TEXT, text)
  },
  bookmarks: {
    get: (profileId?: string): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_GET, profileId),
    saveItem: (
      profileId: string,
      payload: {
        id?: string
        title: string
        url: string
        categoryId: string | null
        favicon?: string
      }
    ): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_SAVE_ITEM, profileId, payload),
    deleteItems: (profileId: string, ids: string[]): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_DELETE_ITEMS, profileId, ids),
    moveItem: (
      profileId: string,
      bookmarkId: string,
      categoryId: string | null
    ): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_MOVE_ITEM, profileId, bookmarkId, categoryId),
    saveCategory: (
      profileId: string,
      payload: { id?: string; title: string; parentId?: string | null; color: string }
    ): Promise<{ data: ProfileBookmarksData; savedCategory: BookmarkCategory }> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_SAVE_CATEGORY, profileId, payload),
    deleteCategory: (
      profileId: string,
      categoryId: string,
      mode: 'move' | 'delete'
    ): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_DELETE_CATEGORY, profileId, categoryId, mode),
    importBatch: (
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
    ): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_IMPORT_BATCH, profileId, payload),
    clearAll: (profileId: string): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_CLEAR_ALL, profileId),
    checkUrl: (
      profileId: string,
      url: string,
      timeoutMs?: number
    ): Promise<BookmarkLinkStatus> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_CHECK_URL, profileId, url, timeoutMs),
    clearStatuses: (profileId: string): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_CLEAR_STATUSES, profileId),
    setViewMode: (
      profileId: string,
      viewMode: 'grid' | 'list'
    ): Promise<ProfileBookmarksData> =>
      ipcRenderer.invoke(IPC.BOOKMARKS_SET_VIEW_MODE, profileId, viewMode),
    onChanged: (
      callback: (payload: { profileId: string; data: ProfileBookmarksData }) => void
    ): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: { profileId: string; data: ProfileBookmarksData }
      ): void => callback(payload)
      ipcRenderer.on(IPC.BOOKMARKS_CHANGED, listener)
      return () => ipcRenderer.removeListener(IPC.BOOKMARKS_CHANGED, listener)
    },
    onQuickTrigger: (callback: () => void): (() => void) => {
      const listener = (): void => callback()
      ipcRenderer.on(IPC.BOOKMARKS_QUICK_TRIGGER, listener)
      return () => ipcRenderer.removeListener(IPC.BOOKMARKS_QUICK_TRIGGER, listener)
    }
  },
  profiles: {
    list: (): Promise<ProfileInfo[]> => ipcRenderer.invoke(IPC.PROFILE_LIST),
    switch: (profileId: string): Promise<void> => ipcRenderer.invoke(IPC.PROFILE_SWITCH, profileId)
  },
  ai: {
    getPageContext: (tabId: string): Promise<PageContext> => ipcRenderer.invoke(IPC.AI_GET_PAGE_CONTEXT, tabId),
    sendMessage: (
      payload: SendMessageRequest
    ): Promise<{ usedTabs: { id: string; title: string; url: string }[] }> =>
      ipcRenderer.invoke(IPC.AI_SEND_MESSAGE, payload),
    onStreamEvent: (callback: (event: StreamEvent) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, data: StreamEvent): void => callback(data)
      ipcRenderer.on(IPC.AI_STREAM_EVENT, listener)
      return () => ipcRenderer.removeListener(IPC.AI_STREAM_EVENT, listener)
    }
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke(IPC.SETTINGS_GET),
    saveApiKey: (apiKey: string): Promise<boolean> => ipcRenderer.invoke(IPC.SETTINGS_SAVE_API_KEY, apiKey),
    update: (partial: Partial<Omit<AppSettings, 'hasApiKey'>>): Promise<AppSettings> =>
      ipcRenderer.invoke(IPC.SETTINGS_UPDATE, partial)
  },
  skills: {
    list: (): Promise<Skill[]> => ipcRenderer.invoke(IPC.SKILLS_LIST),
    save: (skill: Skill): Promise<Skill[]> => ipcRenderer.invoke(IPC.SKILLS_SAVE, skill),
    delete: (skillId: string): Promise<Skill[]> => ipcRenderer.invoke(IPC.SKILLS_DELETE, skillId)
  },
  updates: {
    getStatus: (): Promise<UpdateStatus> => ipcRenderer.invoke(IPC.UPDATE_GET_STATUS),
    check: (): Promise<UpdateStatus> => ipcRenderer.invoke(IPC.UPDATE_CHECK),
    install: (): Promise<void> => ipcRenderer.invoke(IPC.UPDATE_INSTALL),
    onStatus: (callback: (status: UpdateStatus) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: UpdateStatus): void => callback(status)
      ipcRenderer.on(IPC.UPDATE_STATUS, listener)
      return () => ipcRenderer.removeListener(IPC.UPDATE_STATUS, listener)
    }
  },
  feedback: {
    send: (payload: FeedbackPayload): Promise<FeedbackResponse> =>
      ipcRenderer.invoke(IPC.FEEDBACK_SEND, payload)
  },
  agent: {
    plan: (tabId: string, goal: string): Promise<AgentPlan> =>
      ipcRenderer.invoke(IPC.AGENT_PLAN_STEPS, tabId, goal),
    execute: (tabId: string, steps: AgentStep[]): Promise<AgentExecResult> =>
      ipcRenderer.invoke(IPC.AGENT_EXECUTE_STEPS, tabId, steps)
  },
  history: {
    search: (query: string, useAi = false): Promise<HistorySearchResult> =>
      ipcRenderer.invoke(IPC.HISTORY_SEARCH, query, useAi)
  },
  routines: {
    list: (): Promise<RoutineItem[]> => ipcRenderer.invoke(IPC.ROUTINES_LIST),
    save: (routine: RoutineItem): Promise<RoutineItem[]> =>
      ipcRenderer.invoke(IPC.ROUTINES_SAVE, routine),
    delete: (routineId: string): Promise<RoutineItem[]> =>
      ipcRenderer.invoke(IPC.ROUTINES_DELETE, routineId),
    run: (routineId: string): Promise<RoutineItem> => ipcRenderer.invoke(IPC.ROUTINES_RUN, routineId)
  },
  bridge: {
    getStatus: (): Promise<{ running: boolean; port: number; token: string; url: string }> =>
      ipcRenderer.invoke(IPC.BRIDGE_GET_STATUS)
  },
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
    maximize: (): Promise<void> => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE),
    close: (): Promise<void> => ipcRenderer.invoke(IPC.WINDOW_CLOSE)
  }
}

export type LunubaAPI = typeof lunubaApi

contextBridge.exposeInMainWorld('lunuba', lunubaApi)
