export interface TabInfo {
  id: string
  title: string
  url: string
  favicon: string
  isLoading: boolean
  canGoBack: boolean
  canGoForward: boolean
  profileId: string
}

export interface ProfileInfo {
  id: string
  name: string
  color: string
  partition: string
}

export interface Skill {
  id: string
  command: string
  label: string
  description: string
  prompt: string
  requiresPageContext: boolean
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: number
  contextTabs?: { id: string; title: string; url: string }[]
}

export interface PageContext {
  tabId: string
  title: string
  url: string
  content: string
  blocked?: boolean
  blockReason?: string
}

export type UiScaleOption = 'auto' | 100 | 115 | 125 | 135

export interface AppSettings {
  geminiModel: string
  hasApiKey: boolean
  blockedDomains: string[]
  layoutMode: 'topbar' | 'sidebar'
  activeProfileId: string
  uiScale: UiScaleOption
}

export interface LayoutBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface HistoryEntry {
  url: string
  title: string
  visitedAt: number
  profileId: string
}

export interface UpdateStatus {
  state: 'idle' | 'unsupported' | 'checking' | 'up-to-date' | 'downloading' | 'downloaded' | 'error'
  currentVersion: string
  version?: string
  percent?: number
  error?: string
}

export interface StreamEvent {
  requestId: string
  type: 'chunk' | 'done' | 'error'
  text?: string
  error?: string
}
