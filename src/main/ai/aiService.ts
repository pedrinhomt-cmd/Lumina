import { GoogleGenAI } from '@google/genai'
import type { BrowserWindow } from 'electron'
import type { ChatMessage, PageContext, StreamEvent } from '@shared/types'
import { IPC } from '@shared/ipcChannels'
import type { StorageService } from '../storage/store'
import type { TabManager } from '../tabs/tabManager'
import { extractTabContext } from '../tabs/contextExtractor'

const SYSTEM_INSTRUCTION = `Você é o assistente de IA nativo do navegador Lumina (inspirado no Dia Browser).
Suas características:
- Responda no mesmo idioma do usuário (por padrão, Português do Brasil).
- Seja direto, claro, organizado com Markdown limpo e focado em produtividade.
- Você TEM acesso real ao contexto do navegador Lumina fornecido na mensagem (abas abertas, histórico de sites acessados hoje e recentes, favoritos do Favorito by BookmarkPro e rotinas salvas). Use esses dados reais para responder perguntas como "quantos sites acessei hoje?", "o que abri mais cedo?" ou "quais favoritos tenho?".
- Nunca diga que o Lumina não rastreia histórico ou sugira "Ctrl+H" quando os dados reais do histórico estiverem no contexto.
- Quando receber o conteúdo de uma ou mais abas do navegador, baseie sua resposta fielmente nesses conteúdos e cite o título da aba quando estiver comparando ou referenciando páginas.
- Se uma aba estiver bloqueada por privacidade ou sem conteúdo legível, avise o usuário de forma transparente.`

export interface SendMessagePayload {
  requestId: string
  prompt: string
  history: Pick<ChatMessage, 'role' | 'content'>[]
  contextTabIds: string[]
}

export class AIService {
  private storage: StorageService
  private tabManager: TabManager
  private window: BrowserWindow

  constructor(window: BrowserWindow, storage: StorageService, tabManager: TabManager) {
    this.window = window
    this.storage = storage
    this.tabManager = tabManager
  }

  private emit(event: StreamEvent): void {
    if (!this.window.isDestroyed()) {
      this.window.webContents.send(IPC.AI_STREAM_EVENT, event)
    }
  }

  async sendMessage(payload: SendMessagePayload): Promise<{ usedTabs: { id: string; title: string; url: string }[] }> {
    const apiKey = this.storage.getGeminiApiKey()
    if (!apiKey) {
      this.emit({
        requestId: payload.requestId,
        type: 'error',
        error: 'Chave da API do Gemini não configurada. Clique no ícone de Configurações (engrenagem) para adicionar sua chave.'
      })
      return { usedTabs: [] }
    }

    const contexts: PageContext[] = []
    for (const tabId of payload.contextTabIds) {
      const ctx = await extractTabContext(tabId, this.tabManager, this.storage)
      contexts.push(ctx)
    }

    const usedTabs = contexts
      .filter((c) => !c.blocked && c.url)
      .map((c) => ({ id: c.tabId, title: c.title, url: c.url }))

    const contextBlock = this.buildContextBlock(contexts)
    const memoryBlock = this.buildBrowserMemoryBlock()
    const combinedContext = [memoryBlock, contextBlock].filter(Boolean).join('\n\n')
    const finalUserPrompt = combinedContext
      ? `${combinedContext}\n\n---\nPERGUNTA DO USUÁRIO:\n${payload.prompt}`
      : payload.prompt

    const contents = [
      ...payload.history.slice(-10).map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      })),
      {
        role: 'user',
        parts: [{ text: finalUserPrompt }]
      }
    ]

    const modelName = this.storage.getSettings().geminiModel || 'gemini-3.5-flash-lite'

    // Fire streaming in background so IPC call returns metadata immediately
    void (async () => {
      try {
        const ai = new GoogleGenAI({ apiKey })
        const responseStream = await ai.models.generateContentStream({
          model: modelName,
          contents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION
          }
        })

        for await (const chunk of responseStream) {
          const text = chunk.text
          if (text) {
            this.emit({
              requestId: payload.requestId,
              type: 'chunk',
              text
            })
          }
        }

        this.emit({ requestId: payload.requestId, type: 'done' })
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro desconhecido ao chamar o Gemini.'
        console.error('[AIService] Stream error:', err)
        this.emit({
          requestId: payload.requestId,
          type: 'error',
          error: `Falha na resposta do Gemini: ${message}`
        })
      }
    })()

    return { usedTabs }
  }

  private buildBrowserMemoryBlock(): string {
    const settings = this.storage.getSettings()
    const profile = this.storage.getProfile(settings.activeProfileId)
    const allTabs = this.tabManager.getState().tabs
    const history = this.storage.getHistory()

    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)
    const todayEntries = history.filter((h) => h.visitedAt >= startOfToday.getTime())
    const todayUniqueUrls = Array.from(new Set(todayEntries.map((h) => h.url)))

    const recentUnique: typeof history = []
    const seen = new Set<string>()
    for (const h of history) {
      if (!seen.has(h.url)) {
        seen.add(h.url)
        recentUnique.push(h)
        if (recentUnique.length >= 25) break
      }
    }

    const bookmarksData = this.storage.getBookmarksData(settings.activeProfileId)
    const routines = this.storage.getRoutines()
    const skills = this.storage.getSkills()
    const activeTab = allTabs.find((t) => t.id === this.tabManager.getState().activeTabId)

    const lines = [
      `MEMÓRIA NATIVA E FERRAMENTAS DO NAVEGADOR LUMINA:`,
      `- Perfil ativo: ${profile.name} | Abas abertas agora: ${allTabs.length}`,
      `- Aba ativa: ${activeTab ? `${activeTab.title} (${activeTab.url}) | Traduzida: ${activeTab.isTranslated ? 'Sim' : 'Não'} | Idioma: ${activeTab.detectedLang ?? 'auto'}` : 'nenhuma'}`,
      `- Acessos hoje: ${todayEntries.length} visita(s) em ${todayUniqueUrls.length} site(s) único(s)`,
      `- Favoritos no perfil (Favorito by BookmarkPro): ${bookmarksData.bookmarks.length} salvo(s) em ${bookmarksData.categories.length} categoria(s)`,
      `- Auto-tradução para PT-BR: ${settings.autoTranslateToPt ? 'Ativada' : 'Desativada'}`,
      `- Ponte Local para Agentes (MCP/API): ${settings.localBridgeEnabled ? `Ativada em http://127.0.0.1:${settings.localBridgePort ?? 47821}` : 'Desativada'}`,
      `- Rotinas salvas: ${routines.length > 0 ? routines.map((r) => `${r.name} (${r.urls.length} URLs)`).join(', ') : 'nenhuma'}`,
      `- Skills & Comandos no Chat: ${skills.map((s) => s.command).join(', ')}, /agir, /extrair, /historico, /rotinas, /traduzir-pagina`
    ]

    if (recentUnique.length > 0) {
      lines.push(
        `Histórico recente (mais novos primeiro):\n` +
          recentUnique
            .map(
              (h) =>
                `  • [${new Date(h.visitedAt).toLocaleString('pt-BR')}] ${h.title || h.url} (${h.url})`
            )
            .join('\n')
      )
    }

    return lines.join('\n')
  }

  private buildContextBlock(contexts: PageContext[]): string {
    if (contexts.length === 0) return ''

    const blocks = contexts.map((ctx, idx) => {
      if (ctx.blocked) {
        return `[ABA ${idx + 1}: "${ctx.title}" (${ctx.url}) — BLOQUEADA POR PRIVACIDADE: ${ctx.blockReason}]`
      }
      return `[ABA ${idx + 1}: "${ctx.title}" | URL: ${ctx.url}]\n${ctx.content || '(Sem conteúdo textual extraído)'}`
    })

    return `CONTEXTO DAS ABAS ABERTAS NO LUMINA:\n\n${blocks.join('\n\n========\n\n')}`
  }
}
