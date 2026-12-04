import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { AppSettings, HistoryEntry, ProfileInfo, Skill } from '@shared/types'

interface PersistedData {
  settings: Omit<AppSettings, 'hasApiKey'>
  encryptedApiKey?: string
  plainApiKeyFallback?: string
  profiles: ProfileInfo[]
  skills: Skill[]
  history: HistoryEntry[]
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
    uiScale: 'auto'
  },
  profiles: DEFAULT_PROFILES,
  skills: DEFAULT_SKILLS,
  history: []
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
          history: parsed.history ?? []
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
    if (!entry.url || entry.url.startsWith('about:') || entry.url.startsWith('chrome:')) return
    this.data.history.unshift(entry)
    if (this.data.history.length > 500) {
      this.data.history = this.data.history.slice(0, 500)
    }
    this.save()
  }
}
