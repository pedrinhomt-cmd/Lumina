import { create } from 'zustand'
import type {
  AppSettings,
  ChatMessage,
  ProfileBookmarksData,
  ProfileInfo,
  Skill,
  TabInfo,
  UpdateStatus
} from '@shared/types'

interface BrowserState {
  tabs: TabInfo[]
  activeTabId: string | null
  activeProfileId: string
  profiles: ProfileInfo[]
  skills: Skill[]
  settings: AppSettings | null
  updateStatus: UpdateStatus | null
  bookmarksData: ProfileBookmarksData | null

  // UI state
  isAiPanelOpen: boolean
  isSettingsOpen: boolean
  isQuickBookmarkOpen: boolean
  isTranslateModalOpen: boolean
  isFeedbackModalOpen: boolean
  isExtractorModalOpen: boolean
  isAgentModalOpen: boolean
  isHistoryModalOpen: boolean
  isRoutinesModalOpen: boolean
  includeActiveTab: boolean
  extraContextTabIds: string[]

  // Chat state
  messages: ChatMessage[]
  streamingMessageId: string | null
  isStreaming: boolean

  // Actions
  setTabState: (payload: { tabs: TabInfo[]; activeTabId: string | null; activeProfileId: string }) => void
  setProfiles: (profiles: ProfileInfo[]) => void
  setSkills: (skills: Skill[]) => void
  setSettings: (settings: AppSettings) => void
  setUpdateStatus: (status: UpdateStatus) => void
  setBookmarksData: (data: ProfileBookmarksData) => void
  toggleAiPanel: (force?: boolean) => void
  setSettingsOpen: (open: boolean) => void
  setQuickBookmarkOpen: (open: boolean) => void
  setTranslateModalOpen: (open: boolean) => void
  setFeedbackModalOpen: (open: boolean) => void
  setExtractorModalOpen: (open: boolean) => void
  setAgentModalOpen: (open: boolean) => void
  setHistoryModalOpen: (open: boolean) => void
  setRoutinesModalOpen: (open: boolean) => void
  setIncludeActiveTab: (include: boolean) => void
  toggleExtraContextTab: (tabId: string) => void
  clearExtraContextTabs: () => void
  addMessage: (msg: ChatMessage) => void
  appendToMessage: (id: string, chunk: string) => void
  updateMessage: (id: string, partial: Partial<ChatMessage>) => void
  setStreaming: (streaming: boolean, messageId?: string | null) => void
  clearChat: () => void
}

export const useBrowserStore = create<BrowserState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  activeProfileId: 'work',
  profiles: [],
  skills: [],
  settings: null,
  updateStatus: null,
  bookmarksData: null,

  isAiPanelOpen: typeof window !== 'undefined' ? window.innerWidth >= 960 : true,
  isSettingsOpen: false,
  isQuickBookmarkOpen: false,
  isTranslateModalOpen: false,
  isFeedbackModalOpen: false,
  isExtractorModalOpen: false,
  isAgentModalOpen: false,
  isHistoryModalOpen: false,
  isRoutinesModalOpen: false,
  includeActiveTab: true,
  extraContextTabIds: [],

  messages: [],
  streamingMessageId: null,
  isStreaming: false,

  setTabState: ({ tabs, activeTabId, activeProfileId }) =>
    set((state) => ({
      tabs,
      activeTabId,
      activeProfileId,
      extraContextTabIds: state.extraContextTabIds.filter((id) => tabs.some((t) => t.id === id))
    })),

  setProfiles: (profiles) => set({ profiles }),
  setSkills: (skills) => set({ skills }),
  setSettings: (settings) => set({ settings }),
  setUpdateStatus: (updateStatus) => set({ updateStatus }),
  setBookmarksData: (bookmarksData) => set({ bookmarksData }),

  toggleAiPanel: (force) =>
    set((state) => ({
      isAiPanelOpen: typeof force === 'boolean' ? force : !state.isAiPanelOpen
    })),

  setSettingsOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isQuickBookmarkOpen ||
      get().isTranslateModalOpen ||
      get().isFeedbackModalOpen ||
      get().isExtractorModalOpen ||
      get().isAgentModalOpen ||
      get().isHistoryModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isSettingsOpen: open })
  },

  setQuickBookmarkOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isTranslateModalOpen ||
      get().isFeedbackModalOpen ||
      get().isExtractorModalOpen ||
      get().isAgentModalOpen ||
      get().isHistoryModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isQuickBookmarkOpen: open })
  },

  setTranslateModalOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isQuickBookmarkOpen ||
      get().isFeedbackModalOpen ||
      get().isExtractorModalOpen ||
      get().isAgentModalOpen ||
      get().isHistoryModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isTranslateModalOpen: open })
  },

  setFeedbackModalOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isQuickBookmarkOpen ||
      get().isTranslateModalOpen ||
      get().isExtractorModalOpen ||
      get().isAgentModalOpen ||
      get().isHistoryModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isFeedbackModalOpen: open })
  },

  setExtractorModalOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isQuickBookmarkOpen ||
      get().isTranslateModalOpen ||
      get().isFeedbackModalOpen ||
      get().isAgentModalOpen ||
      get().isHistoryModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isExtractorModalOpen: open })
  },

  setAgentModalOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isQuickBookmarkOpen ||
      get().isTranslateModalOpen ||
      get().isFeedbackModalOpen ||
      get().isExtractorModalOpen ||
      get().isHistoryModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isAgentModalOpen: open })
  },

  setHistoryModalOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isQuickBookmarkOpen ||
      get().isTranslateModalOpen ||
      get().isFeedbackModalOpen ||
      get().isExtractorModalOpen ||
      get().isAgentModalOpen ||
      get().isRoutinesModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isHistoryModalOpen: open })
  },

  setRoutinesModalOpen: (open) => {
    const anyModalOpen =
      open ||
      get().isSettingsOpen ||
      get().isQuickBookmarkOpen ||
      get().isTranslateModalOpen ||
      get().isFeedbackModalOpen ||
      get().isExtractorModalOpen ||
      get().isAgentModalOpen ||
      get().isHistoryModalOpen
    window.lunuba.tabs.setVisibility(!anyModalOpen)
    set({ isRoutinesModalOpen: open })
  },

  setIncludeActiveTab: (include) => set({ includeActiveTab: include }),

  toggleExtraContextTab: (tabId) =>
    set((state) => ({
      extraContextTabIds: state.extraContextTabIds.includes(tabId)
        ? state.extraContextTabIds.filter((id) => id !== tabId)
        : [...state.extraContextTabIds, tabId]
    })),

  clearExtraContextTabs: () => set({ extraContextTabIds: [] }),

  addMessage: (msg) => set((state) => ({ messages: [...state.messages, msg] })),

  appendToMessage: (id, chunk) =>
    set((state) => ({
      messages: state.messages.map((m) => (m.id === id ? { ...m, content: m.content + chunk } : m))
    })),

  updateMessage: (id, partial) =>
    set((state) => ({
      messages: state.messages.map((m) => (m.id === id ? { ...m, ...partial } : m))
    })),

  setStreaming: (isStreaming, streamingMessageId = null) =>
    set({ isStreaming, streamingMessageId }),

  clearChat: () => set({ messages: [], isStreaming: false, streamingMessageId: null })
}))
