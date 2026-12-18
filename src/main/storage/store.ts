import { app, safeStorage } from 'electron'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type {
  AppSettings,
  BookmarkCategory,
  BookmarkItem,
  BookmarkLinkStatus,
  HistoryEntry,
  ProfileBookmarksData,
  ProfileInfo,
  RoutineItem,
  Skill
} from '@shared/types'

interface PersistedData {
  settings: Omit<AppSettings, 'hasApiKey'>
  encryptedApiKey?: string
  plainApiKeyFallback?: string
  profiles: ProfileInfo[]
  skills: Skill[]
  history: HistoryEntry[]
  routines?: RoutineItem[]
  bookmarksByProfile: Record<string, ProfileBookmarksData>
}

const DEFAULT_PROFILES: ProfileInfo[] = [
  { id: 'work', name: 'Trabalho', color: '#D8A71C', partition: 'persist:lunuba-work' },
  { id: 'personal', name: 'Pessoal', color: '#4A7C59', partition: 'persist:lunuba-personal' }
]

const DEFAULT_SKILLS: Skill[] = [
  {
    id: 'resumir',
    command: '/resumir',
    label: 'Resumir página',
    description: 'Cria um resumo executivo direto ao ponto da aba ativa.',
    prompt:
      'Faça um resumo claro e bem estruturado do conteúdo desta página em tópicos objetivos, destacando as conclusões principais.',
    requiresPageContext: true
  },
  {
    id: 'pontos-chave',
    command: '/pontos-chave',
    label: 'Pontos-chave',
    description: 'Extrai os 5 insights ou fatos mais importantes.',
    prompt:
      'Extraia os 5 pontos-chave mais importantes deste conteúdo em lista numerada, com uma frase explicativa para cada.',
    requiresPageContext: true
  },
  {
    id: 'traduzir',
    command: '/traduzir',
    label: 'Traduzir para PT-BR',
    description: 'Traduz e resume o conteúdo principal para português.',
    prompt:
      'Traduza o conteúdo principal desta página para Português do Brasil de forma natural e bem organizada.',
    requiresPageContext: true
  },
  {
    id: 'comparar',
    command: '/comparar',
    label: 'Comparar abas',
    description: 'Compara informações entre as abas mencionadas com @.',
    prompt:
      'Compare os conteúdos das abas fornecidas em uma tabela clara destacando diferenças, prós, contras e uma recomendação final.',
    requiresPageContext: true
  },
  {
    id: 'email',
    command: '/email',
    label: 'Rascunhar e-mail',
    description: 'Escreve um e-mail profissional baseado na página.',
    prompt:
      'Escreva um rascunho de e-mail profissional, claro e cordial resumindo ou respondendo ao tema desta página.',
    requiresPageContext: true
  }
]

const DEFAULT_DATA: PersistedData = {
  settings: {
    geminiModel: 'gemini-3.5-flash-lite',
    blockedDomains: ['nubank.com.br', 'itau.com.br', 'bradesco.com.br', 'bb.com.br', '1password.com', 'bitwarden.com'],
    layoutMode: 'topbar',
    activeProfileId: 'work',
    uiScale: 'auto',
    autoTranslateToPt: false,
    localBridgeEnabled: false,
    localBridgePort: 47821,
    localBridgeToken: ''
  },
  profiles: DEFAULT_PROFILES,
  skills: DEFAULT_SKILLS,
  history: [],
  routines: [],
  bookmarksByProfile: {}
}

function createDefaultProfileBookmarks(profileId: string): ProfileBookmarksData {
  const now = Date.now()
  if (profileId === 'personal') {
    return {
      categories: [
        {
          id: `cat_${profileId}_favs`,
          profileId,
          title: 'Favoritos Rápidos',
          parentId: null,
          fullPath: 'Favoritos Rápidos',
          color: '#D8A71C',
          createdAt: now
        },
        {
          id: `cat_${profileId}_study`,
          profileId,
          title: 'Estudos & Leitura',
          parentId: null,
          fullPath: 'Estudos & Leitura',
          color: '#4A7C59',
          createdAt: now + 1
        },
        {
          id: `cat_${profileId}_life`,
          profileId,
          title: 'Pessoal & Compras',
          parentId: null,
          fullPath: 'Pessoal & Compras',
          color: '#0EA5E9',
          createdAt: now + 2
        }
      ],
      bookmarks: [],
      linkStatuses: {},
      viewMode: 'grid'
    }
  }

  return {
    categories: [
      {
        id: `cat_${profileId}_favs`,
        profileId,
        title: 'Favoritos Rápidos',
        parentId: null,
        fullPath: 'Favoritos Rápidos',
        color: '#D8A71C',
        createdAt: now
      },
      {
        id: `cat_${profileId}_projects`,
        profileId,
        title: 'Projetos & Ferramentas',
        parentId: null,
        fullPath: 'Projetos & Ferramentas',
        color: '#4A7C59',
        createdAt: now + 1
      },
      {
        id: `cat_${profileId}_refs`,
        profileId,
        title: 'Referências & Leitura',
        parentId: null,
        fullPath: 'Referências & Leitura',
        color: '#8B5CF6',
        createdAt: now + 2
      }
    ],
    bookmarks: [],
    linkStatuses: {},
    viewMode: 'grid'
  }
}

function recomputeCategoryPaths(categories: BookmarkCategory[]): void {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const buildPath = (cat: BookmarkCategory, visited = new Set<string>()): string => {
    if (!cat.parentId || visited.has(cat.id)) return cat.title
    visited.add(cat.id)
    const parent = byId.get(cat.parentId)
    if (!parent) return cat.title
    return `${buildPath(parent, visited)} / ${cat.title}`
  }
  for (const cat of categories) {
    cat.fullPath = buildPath(cat)
  }
}

export class StorageService {
  private filePath: string
  private data: PersistedData

  constructor() {
    const userDataDir = app.getPath('userData')
    if (!existsSync(userDataDir)) {
      mkdirSync(userDataDir, { recursive: true })
    }
    this.filePath = join(userDataDir, 'lunuba-data.json')
    this.data = this.load()
  }

  private load(): PersistedData {
    try {
      if (existsSync(this.filePath)) {
        const raw = readFileSync(this.filePath, 'utf-8')
        const parsed = JSON.parse(raw) as Partial<PersistedData>
        // Modelos 1.x/2.x foram descontinuados para novos usuários — migra para o padrão atual
        if (parsed.settings?.geminiModel && /^gemini-[12]\./.test(parsed.settings.geminiModel)) {
          parsed.settings.geminiModel = DEFAULT_DATA.settings.geminiModel
        }
        return {
          ...DEFAULT_DATA,
          ...parsed,
          settings: { ...DEFAULT_DATA.settings, ...(parsed.settings ?? {}) },
          profiles: parsed.profiles?.length ? parsed.profiles : DEFAULT_PROFILES,
          skills: parsed.skills?.length ? parsed.skills : DEFAULT_SKILLS,
          history: parsed.history ?? [],
          bookmarksByProfile: parsed.bookmarksByProfile ?? {}
        }
      }
    } catch (err) {
      console.error('[Storage] Failed to load data, using defaults:', err)
    }
    return structuredClone(DEFAULT_DATA)
  }

  private save(): void {
    try {
      writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
    } catch (err) {
      console.error('[Storage] Failed to save data:', err)
    }
  }

  getSettings(): AppSettings {
    return {
      ...this.data.settings,
      hasApiKey: Boolean(this.getGeminiApiKey())
    }
  }

  updateSettings(partial: Partial<Omit<AppSettings, 'hasApiKey'>>): AppSettings {
    this.data.settings = { ...this.data.settings, ...partial }
    this.save()
    return this.getSettings()
  }

  saveGeminiApiKey(apiKey: string): boolean {
    const trimmed = apiKey.trim()
    if (!trimmed) {
      delete this.data.encryptedApiKey
      delete this.data.plainApiKeyFallback
      this.save()
      return false
    }

    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(trimmed)
      this.data.encryptedApiKey = encrypted.toString('base64')
      delete this.data.plainApiKeyFallback
    } else {
      this.data.plainApiKeyFallback = trimmed
    }
    this.save()
    return true
  }

  getGeminiApiKey(): string | null {
    if (process.env.GEMINI_API_KEY) {
      return process.env.GEMINI_API_KEY
    }
    try {
      if (this.data.encryptedApiKey && safeStorage.isEncryptionAvailable()) {
        const buf = Buffer.from(this.data.encryptedApiKey, 'base64')
        return safeStorage.decryptString(buf)
      }
      if (this.data.plainApiKeyFallback) {
        return this.data.plainApiKeyFallback
      }
    } catch (err) {
      console.error('[Storage] Failed to decrypt API key:', err)
    }
    return null
  }

  getProfiles(): ProfileInfo[] {
    return this.data.profiles
  }

  getProfile(profileId: string): ProfileInfo {
    return this.data.profiles.find((p) => p.id === profileId) ?? this.data.profiles[0]
  }

  getSkills(): Skill[] {
    return this.data.skills
  }

  saveSkill(skill: Skill): Skill[] {
    const idx = this.data.skills.findIndex((s) => s.id === skill.id)
    if (idx >= 0) {
      this.data.skills[idx] = skill
    } else {
      this.data.skills.push(skill)
    }
    this.save()
    return this.data.skills
  }

  deleteSkill(skillId: string): Skill[] {
    this.data.skills = this.data.skills.filter((s) => s.id !== skillId)
    this.save()
    return this.data.skills
  }

  addHistory(entry: HistoryEntry): void {
    if (!entry.url || entry.url.startsWith('about:') || entry.url.startsWith('chrome:') || entry.url.startsWith('lumina:')) return
    this.data.history.unshift(entry)
    if (this.data.history.length > 500) {
      this.data.history = this.data.history.slice(0, 500)
    }
    this.save()
  }

  getHistory(): HistoryEntry[] {
    return this.data.history ?? []
  }

  getRoutines(): RoutineItem[] {
    return this.data.routines ?? []
  }

  saveRoutine(routine: RoutineItem): RoutineItem[] {
    const list = this.data.routines ?? []
    const idx = list.findIndex((r) => r.id === routine.id)
    if (idx >= 0) list[idx] = routine
    else list.unshift(routine)
    this.data.routines = list
    this.save()
    return list
  }

  deleteRoutine(routineId: string): RoutineItem[] {
    this.data.routines = (this.data.routines ?? []).filter((r) => r.id !== routineId)
    this.save()
    return this.data.routines
  }

  ensureBridgeToken(): string {
    if (!this.data.settings.localBridgeToken) {
      this.data.settings.localBridgeToken = randomUUID()
      this.save()
    }
    return this.data.settings.localBridgeToken
  }

  private ensureProfileBookmarks(profileId: string): ProfileBookmarksData {
    if (!this.data.bookmarksByProfile) {
      this.data.bookmarksByProfile = {}
    }
    if (!this.data.bookmarksByProfile[profileId]) {
      this.data.bookmarksByProfile[profileId] = createDefaultProfileBookmarks(profileId)
      this.save()
    }
    const bucket = this.data.bookmarksByProfile[profileId]
    bucket.categories = bucket.categories ?? []
    bucket.bookmarks = bucket.bookmarks ?? []
    bucket.linkStatuses = bucket.linkStatuses ?? {}
    bucket.viewMode = bucket.viewMode === 'list' ? 'list' : 'grid'
    recomputeCategoryPaths(bucket.categories)
    return bucket
  }

  getBookmarksData(profileId?: string): ProfileBookmarksData {
    const pid = profileId ?? this.data.settings.activeProfileId
    return this.ensureProfileBookmarks(pid)
  }

  saveBookmarkItem(
    profileId: string,
    payload: {
      id?: string
      title: string
      url: string
      categoryId: string | null
      favicon?: string
    }
  ): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    let cleanUrl = payload.url.trim()
    if (
      cleanUrl &&
      !/^https?:\/\//i.test(cleanUrl) &&
      !cleanUrl.startsWith('chrome://') &&
      !cleanUrl.startsWith('lumina://')
    ) {
      cleanUrl = `https://${cleanUrl}`
    }

    const validCatId =
      payload.categoryId && bucket.categories.some((c) => c.id === payload.categoryId)
        ? payload.categoryId
        : null

    if (payload.id) {
      const idx = bucket.bookmarks.findIndex((b) => b.id === payload.id)
      if (idx >= 0) {
        bucket.bookmarks[idx] = {
          ...bucket.bookmarks[idx],
          title: payload.title.trim() || cleanUrl,
          url: cleanUrl,
          categoryId: validCatId,
          favicon: payload.favicon ?? bucket.bookmarks[idx].favicon
        }
        this.save()
        return bucket
      }
    }

    const item: BookmarkItem = {
      id: `bm_${randomUUID()}`,
      profileId,
      categoryId: validCatId,
      title: payload.title.trim() || cleanUrl,
      url: cleanUrl,
      favicon: payload.favicon || '',
      createdAt: Date.now()
    }
    bucket.bookmarks.unshift(item)
    this.save()
    return bucket
  }

  deleteBookmarkItems(profileId: string, ids: string[]): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    const idSet = new Set(ids)
    bucket.bookmarks = bucket.bookmarks.filter((b) => !idSet.has(b.id))
    this.save()
    return bucket
  }

  moveBookmarkItem(
    profileId: string,
    bookmarkId: string,
    categoryId: string | null
  ): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    const validCatId =
      categoryId && bucket.categories.some((c) => c.id === categoryId) ? categoryId : null
    const bm = bucket.bookmarks.find((b) => b.id === bookmarkId)
    if (bm) {
      bm.categoryId = validCatId
      this.save()
    }
    return bucket
  }

  saveBookmarkCategory(
    profileId: string,
    payload: {
      id?: string
      title: string
      parentId?: string | null
      color: string
    }
  ): { data: ProfileBookmarksData; savedCategory: BookmarkCategory } {
    const bucket = this.ensureProfileBookmarks(profileId)
    const cleanTitle = payload.title.trim()

    if (payload.id) {
      const existing = bucket.categories.find((c) => c.id === payload.id)
      if (existing) {
        existing.title = cleanTitle
        existing.color = payload.color || existing.color
        if (payload.parentId !== undefined && payload.parentId !== existing.id) {
          existing.parentId = payload.parentId || null
        }
        recomputeCategoryPaths(bucket.categories)
        this.save()
        return { data: bucket, savedCategory: existing }
      }
    }

    const parentId =
      payload.parentId && bucket.categories.some((c) => c.id === payload.parentId)
        ? payload.parentId
        : null

    const created: BookmarkCategory = {
      id: `cat_${randomUUID()}`,
      profileId,
      title: cleanTitle,
      parentId,
      fullPath: cleanTitle,
      color: payload.color || '#D8A71C',
      createdAt: Date.now()
    }

    bucket.categories.push(created)
    recomputeCategoryPaths(bucket.categories)
    this.save()
    return { data: bucket, savedCategory: created }
  }

  deleteBookmarkCategory(
    profileId: string,
    categoryId: string,
    mode: 'move' | 'delete'
  ): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    const target = bucket.categories.find((c) => c.id === categoryId)
    if (!target) return bucket

    if (mode === 'move') {
      // Reparenta subpastas para o nível pai e move favoritos para Sem Categoria (ou pasta pai)
      const fallbackParent = target.parentId ?? null
      for (const cat of bucket.categories) {
        if (cat.parentId === categoryId) {
          cat.parentId = fallbackParent
        }
      }
      for (const bm of bucket.bookmarks) {
        if (bm.categoryId === categoryId) {
          bm.categoryId = fallbackParent
        }
      }
      bucket.categories = bucket.categories.filter((c) => c.id !== categoryId)
    } else {
      // Coleta a pasta e todas as subpastas descendentes
      const toRemove = new Set<string>([categoryId])
      let changed = true
      while (changed) {
        changed = false
        for (const cat of bucket.categories) {
          if (cat.parentId && toRemove.has(cat.parentId) && !toRemove.has(cat.id)) {
            toRemove.add(cat.id)
            changed = true
          }
        }
      }
      bucket.categories = bucket.categories.filter((c) => !toRemove.has(c.id))
      bucket.bookmarks = bucket.bookmarks.filter((b) => !b.categoryId || !toRemove.has(b.categoryId))
    }

    recomputeCategoryPaths(bucket.categories)
    this.save()
    return bucket
  }

  importBookmarksBatch(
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
  ): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    const palette = ['#D8A71C', '#4A7C59', '#0EA5E9', '#8B5CF6', '#F43F5E', '#F97316', '#14B8A6']
    const importedCatIdMap = new Map<string, string>()

    if (payload.categories?.length) {
      for (const rawCat of payload.categories) {
        const cleanTitle = rawCat.title?.trim()
        if (!cleanTitle) continue
        let match = bucket.categories.find(
          (c) => c.title.toLowerCase() === cleanTitle.toLowerCase()
        )
        if (!match) {
          match = {
            id: `cat_${randomUUID()}`,
            profileId,
            title: cleanTitle,
            parentId: null,
            fullPath: cleanTitle,
            color: rawCat.color || palette[bucket.categories.length % palette.length],
            createdAt: Date.now()
          }
          bucket.categories.push(match)
        }
        if (rawCat.id) {
          importedCatIdMap.set(rawCat.id, match.id)
        }
      }
    }

    const baseTime = Date.now()
    payload.bookmarks.forEach((rawBm, idx) => {
      const cleanUrl = rawBm.url?.trim()
      if (!cleanUrl) return

      let resolvedCatId: string | null = null
      if (rawBm.categoryId && importedCatIdMap.has(rawBm.categoryId)) {
        resolvedCatId = importedCatIdMap.get(rawBm.categoryId)!
      } else if (rawBm.categoryId && bucket.categories.some((c) => c.id === rawBm.categoryId)) {
        resolvedCatId = rawBm.categoryId
      } else if (
        rawBm.categoryName &&
        rawBm.categoryName.trim() &&
        !/^(sem categoria|outros|importados)$/i.test(rawBm.categoryName.trim())
      ) {
        const folderTitle = rawBm.categoryName.trim()
        let folder = bucket.categories.find(
          (c) =>
            c.title.toLowerCase() === folderTitle.toLowerCase() ||
            c.fullPath.toLowerCase() === folderTitle.toLowerCase()
        )
        if (!folder) {
          folder = {
            id: `cat_${randomUUID()}`,
            profileId,
            title: folderTitle,
            parentId: null,
            fullPath: folderTitle,
            color: palette[bucket.categories.length % palette.length],
            createdAt: Date.now()
          }
          bucket.categories.push(folder)
        }
        resolvedCatId = folder.id
      }

      bucket.bookmarks.push({
        id: `bm_${randomUUID()}`,
        profileId,
        categoryId: resolvedCatId,
        title: rawBm.title?.trim() || cleanUrl,
        url: cleanUrl,
        favicon: '',
        createdAt: rawBm.createdAt || baseTime + idx
      })
    })

    recomputeCategoryPaths(bucket.categories)
    this.save()
    return bucket
  }

  clearProfileBookmarks(profileId: string): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    bucket.bookmarks = []
    bucket.linkStatuses = {}
    this.save()
    return bucket
  }

  setBookmarkLinkStatus(
    profileId: string,
    normalizedUrl: string,
    status: BookmarkLinkStatus
  ): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    bucket.linkStatuses[normalizedUrl] = status
    this.save()
    return bucket
  }

  clearBookmarkLinkStatuses(profileId: string): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    bucket.linkStatuses = {}
    this.save()
    return bucket
  }

  setBookmarkViewMode(profileId: string, viewMode: 'grid' | 'list'): ProfileBookmarksData {
    const bucket = this.ensureProfileBookmarks(profileId)
    bucket.viewMode = viewMode
    this.save()
    return bucket
  }
}
