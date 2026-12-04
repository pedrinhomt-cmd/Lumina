import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipcChannels'
import type { AppSettings, ChatMessage, LayoutBounds, PageContext, ProfileInfo, Skill, StreamEvent, TabInfo, UpdateStatus } from '@shared/types'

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
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
    maximize: (): Promise<void> => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE),
    close: (): Promise<void> => ipcRenderer.invoke(IPC.WINDOW_CLOSE)
  }
}

export type LunubaAPI = typeof lunubaApi

contextBridge.exposeInMainWorld('lunuba', lunubaApi)
