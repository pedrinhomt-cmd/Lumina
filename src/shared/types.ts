export interface TabInfo {
  id: string
  title: string
  url: string
  favicon: string
  isLoading: boolean
  canGoBack: boolean
  canGoForward: boolean
  profileId: string
  isTranslated?: boolean
  isTranslating?: boolean
  detectedLang?: string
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
  agentPlan?: {
    tabId: string
    goal: string
    summary: string
    steps: AgentStep[]
    executed?: boolean
    logs?: string[]
    extractedText?: string
  }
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
  autoTranslateToPt: boolean
  localBridgeEnabled?: boolean
  localBridgePort?: number
  localBridgeToken?: string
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

export const LUMINA_BOOKMARKS_URL = 'lumina://bookmarks'

export interface BookmarkCategory {
  id: string
  profileId: string
  title: string
  parentId?: string | null
  fullPath: string
  color: string
  createdAt: number
}

export interface BookmarkItem {
  id: string
  profileId: string
  categoryId: string | null
  title: string
  url: string
  favicon?: string
  createdAt: number
}

export interface BookmarkLinkStatus {
  status: 'online' | 'broken' | 'checking'
  code: string | number
  error?: string
  testedAt: number
}

export interface ProfileBookmarksData {
  categories: BookmarkCategory[]
  bookmarks: BookmarkItem[]
  linkStatuses: Record<string, BookmarkLinkStatus>
  viewMode: 'grid' | 'list'
}

export interface StreamEvent {
  requestId: string
  type: 'chunk' | 'done' | 'error'
  text?: string
  error?: string
}

export type FeedbackType = 'feature' | 'improvement' | 'feedback'

export interface FeedbackPayload {
  type: FeedbackType
  area: string
  message: string
  email?: string
}

export interface FeedbackResponse {
  ok: boolean
  mode: 'remote' | 'local'
  message: string
}

export interface ExtractedPageData {
  url: string
  title: string
  description: string
  extractedAt: string
  wordCount: number
  markdown: string
  json: {
    url: string
    title: string
    description: string
    headings: Array<{ level: number; text: string }>
    links: Array<{ text: string; href: string }>
    tables: Array<string[][]>
    paragraphs: string[]
  }
}

export interface AgentStep {
  id: string
  action: 'click' | 'fill' | 'scroll' | 'extract'
  selector?: string
  value?: string
  description: string
}

export interface AgentPlan {
  goal: string
  summary: string
  steps: AgentStep[]
}

export interface AgentExecResult {
  ok: boolean
  logs: string[]
  extractedText?: string
}

export interface RoutineItem {
  id: string
  name: string
  urls: string[]
  prompt: string
  profileId: string
  lastRunAt?: number
  lastOutput?: string
}

export interface HistorySearchResult {
  entries: HistoryEntry[]
  usedAi: boolean
  aiSummary?: string
}
