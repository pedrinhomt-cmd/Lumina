import { GoogleGenAI, Type, type Content, type FunctionDeclaration, type Part } from '@google/genai'
import type { BrowserWindow } from 'electron'
import type { ChatMessage, PageContext, StreamEvent } from '@shared/types'
import { IPC } from '@shared/ipcChannels'
import type { StorageService } from '../storage/store'
import type { TabManager } from '../tabs/tabManager'
import { extractTabContext } from '../tabs/contextExtractor'
import { executePageAgentSteps, inspectInteractiveElements } from '../agent/pageAgentService'
import { searchHistorySemantic } from '../history/historySearchService'
import { runRoutine } from '../routines/routineService'

const SYSTEM_INSTRUCTION = `Você é o assistente de IA nativo e agente navegador do Lumina (inspirado no Dia Browser).
Suas características:
- Responda no mesmo idioma do usuário (por padrão, Português do Brasil).
- Seja direto, claro, organizado com Markdown limpo e focado em produtividade.
- Você PODE navegar e interagir de verdade dentro das páginas usando suas ferramentas (open_tab, navigate_tab, close_tab, switch_tab, reload_tab, translate_tab, open_bookmarks, inspect_page, interact_page, search_history, run_routine).
- Para clicar em botões, preencher campos, rolar ou extrair texto de uma página, chame primeiro inspect_page para obter os seletores reais e depois chame interact_page. Você pode encadear várias ações em sequência na mesma conversa!
- Nunca interaja com campos de senha ou pagamentos sem o usuário pedir explicitamente.
- Você TEM acesso real ao contexto do navegador Lumina fornecido na mensagem (lista de abas abertas com seus IDs, histórico de sites acessados hoje e recentes, favoritos do Favorito by BookmarkPro e rotinas salvas). Use esses dados reais para responder perguntas como "quantos sites acessei hoje?", "o que abri mais cedo?" ou "quais favoritos tenho?".
- Nunca diga que não consegue abrir/fechar abas ou que o Lumina não rastreia histórico.
- Quando receber o conteúdo de uma ou mais abas do navegador, baseie sua resposta fielmente nesses conteúdos e cite o título da aba quando estiver comparando ou referenciando páginas.
- Se uma aba estiver bloqueada por privacidade ou sem conteúdo legível, avise o usuário de forma transparente.`

const BROWSER_TOOLS: FunctionDeclaration[] = [
  {
    name: 'open_tab',
    description: 'Abre uma nova aba no navegador Lumina com a URL informada.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'URL completa para abrir (ex.: https://www.youtube.com)' }
      },
      required: ['url']
    }
  },
  {
    name: 'navigate_tab',
    description: 'Navega uma aba existente (ou a aba ativa) para a URL informada.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: 'URL de destino (ex.: https://g1.globo.com)' },
        tabId: { type: Type.STRING, description: 'ID opcional da aba; se omitido, usa a aba ativa.' }
      },
      required: ['url']
    }
  },
  {
    name: 'close_tab',
    description: 'Fecha uma aba aberta do navegador.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: { type: Type.STRING, description: 'ID da aba a fechar; se omitido, fecha a aba ativa.' }
      }
    }
  },
  {
    name: 'switch_tab',
    description: 'Alterna o foco para outra aba aberta pelo tabId.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: { type: Type.STRING, description: 'ID da aba para ativar.' }
      },
      required: ['tabId']
    }
  },
  {
    name: 'reload_tab',
    description: 'Recarrega a aba atual ou a aba especificada.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: { type: Type.STRING, description: 'ID opcional da aba.' }
      }
    }
  },
  {
    name: 'translate_tab',
    description: 'Traduz a página da aba atual para Português (Brasil) usando o Tradutor Nativo.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: { type: Type.STRING, description: 'ID opcional da aba.' }
      }
    }
  },
  {
    name: 'open_bookmarks',
    description: 'Abre o gerenciador nativo Favorito by BookmarkPro em uma aba.',
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  },
  {
    name: 'inspect_page',
    description: 'Lista os elementos interativos visíveis (botões, campos, links, selects) da aba ativa ou tabId com seus seletores CSS para que você possa clicar ou preencher.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tabId: { type: Type.STRING, description: 'ID opcional da aba.' }
      }
    }
  },
  {
    name: 'interact_page',
    description: 'Executa uma interação real dentro da página: clicar em elemento, preencher campo, rolar a página ou extrair texto.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description: 'Tipo de ação: click, fill, scroll ou extract.'
        },
        selector: {
          type: Type.STRING,
          description: 'Seletor CSS obtido via inspect_page (obrigatório para click e fill).'
        },
        value: {
          type: Type.STRING,
          description: 'Texto para fill, ou "up"/"down" para scroll.'
        },
        description: {
          type: Type.STRING,
          description: 'Descrição curta da ação.'
        },
        tabId: { type: Type.STRING, description: 'ID opcional da aba.' }
      },
      required: ['action']
    }
  },
  {
    name: 'search_history',
    description: 'Busca no histórico de navegação do Lumina por termo ou assunto.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Termo ou assunto buscado.' }
      },
      required: ['query']
    }
  },
  {
    name: 'run_routine',
    description: 'Executa uma rotina de monitoramento salva pelo nome.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Nome da rotina salva.' }
      },
      required: ['name']
    }
  }
]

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

    const contents: Content[] = [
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

        for (let round = 0; round < 8; round++) {
          const callStream = async (targetModel: string) =>
            ai.models.generateContentStream({
              model: targetModel,
              contents,
              config: {
                systemInstruction: SYSTEM_INSTRUCTION,
                tools: [{ functionDeclarations: BROWSER_TOOLS }]
              }
            })

          let responseStream
          try {
            responseStream = await callStream(modelName)
          } catch (firstErr) {
            const msg = firstErr instanceof Error ? firstErr.message : String(firstErr)
            if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
              await new Promise((r) => setTimeout(r, 1200))
              const fallbackModel =
                modelName === 'gemini-3.5-flash-lite' ? 'gemini-2.5-flash' : 'gemini-3.5-flash-lite'
              try {
                responseStream = await callStream(modelName)
              } catch {
                responseStream = await callStream(fallbackModel)
              }
            } else {
              throw firstErr
            }
          }

          const pendingCalls: Array<{ name: string; args: Record<string, unknown> }> = []
          const modelParts: Part[] = []

          for await (const chunk of responseStream) {
            const text = chunk.text
            if (text) {
              this.emit({
                requestId: payload.requestId,
                type: 'chunk',
                text
              })
            }

            const candidateParts = chunk.candidates?.[0]?.content?.parts
            if (Array.isArray(candidateParts)) {
              for (const p of candidateParts) {
                if (p.functionCall || (p as Record<string, unknown>).thoughtSignature || p.thought) {
                  modelParts.push(p)
                }
              }
            }

            if (Array.isArray(chunk.functionCalls)) {
              for (const fc of chunk.functionCalls) {
                if (fc.name) {
                  pendingCalls.push({
                    name: fc.name,
                    args: (fc.args as Record<string, unknown>) ?? {}
                  })
                }
              }
            }
          }

          if (pendingCalls.length === 0) break

          contents.push({
            role: 'model',
            parts:
              modelParts.length > 0
                ? modelParts
                : pendingCalls.map((fc) => ({
                    functionCall: { name: fc.name, args: fc.args }
                  }))
          })

          const responseParts = []
          for (const fc of pendingCalls) {
            const result = await this.executeBrowserTool(fc.name, fc.args)
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: result
              }
            })
          }

          contents.push({
            role: 'user',
            parts: responseParts
          })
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

  private async executeBrowserTool(
    name: string,
    args: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const activeId = this.tabManager.getState().activeTabId
    const targetId = typeof args.tabId === 'string' && args.tabId ? args.tabId : activeId

    try {
      switch (name) {
        case 'open_tab': {
          const url = typeof args.url === 'string' ? args.url : undefined
          const tab = this.tabManager.createTab(url)
          return { ok: true, tabId: tab.id, url: tab.url }
        }
        case 'navigate_tab': {
          const url = typeof args.url === 'string' ? args.url : ''
          if (!targetId || !url) return { ok: false, error: 'tabId ou url ausente' }
          this.tabManager.navigate(targetId, url)
          return { ok: true, tabId: targetId, url }
        }
        case 'close_tab': {
          if (!targetId) return { ok: false, error: 'Nenhuma aba para fechar' }
          this.tabManager.closeTab(targetId)
          return { ok: true, closedTabId: targetId }
        }
        case 'switch_tab': {
          const id = typeof args.tabId === 'string' ? args.tabId : ''
          if (!id) return { ok: false, error: 'tabId ausente' }
          this.tabManager.selectTab(id)
          return { ok: true, activeTabId: id }
        }
        case 'reload_tab': {
          if (!targetId) return { ok: false, error: 'Nenhuma aba para recarregar' }
          this.tabManager.reload(targetId)
          return { ok: true, reloadedTabId: targetId }
        }
        case 'translate_tab': {
          if (!targetId) return { ok: false, error: 'Nenhuma aba para traduzir' }
          await this.tabManager.translateTab(targetId)
          return { ok: true, translatedTabId: targetId }
        }
        case 'open_bookmarks': {
          const tab = this.tabManager.openBookmarksTab()
          return { ok: true, tabId: tab.id }
        }
        case 'inspect_page': {
          if (!targetId) return { ok: false, error: 'Nenhuma aba ativa para inspecionar' }
          const snap = await inspectInteractiveElements(targetId, this.tabManager, this.storage)
          return { ok: true, ...snap }
        }
        case 'interact_page': {
          if (!targetId) return { ok: false, error: 'Nenhuma aba ativa para interagir' }
          const action = (typeof args.action === 'string' ? args.action : 'extract') as
            | 'click'
            | 'fill'
            | 'scroll'
            | 'extract'
          const res = await executePageAgentSteps(
            targetId,
            [
              {
                id: 'chat-step',
                action,
                selector: typeof args.selector === 'string' ? args.selector : undefined,
                value: typeof args.value === 'string' ? args.value : undefined,
                description:
                  typeof args.description === 'string' ? args.description : `${action} via chat`
              }
            ],
            this.tabManager,
            this.storage
          )
          return { ok: res.ok, logs: res.logs, extractedText: res.extractedText }
        }
        case 'search_history': {
          const query = typeof args.query === 'string' ? args.query : ''
          const res = await searchHistorySemantic(query, false, this.storage)
          return { ok: true, entries: res.entries.slice(0, 15) }
        }
        case 'run_routine': {
          const name = typeof args.name === 'string' ? args.name.toLowerCase() : ''
          const routine = this.storage
            .getRoutines()
            .find((r) => r.name.toLowerCase().includes(name))
          if (!routine) return { ok: false, error: 'Rotina não encontrada' }
          const ran = await runRoutine(routine.id, this.storage)
          return { ok: true, name: ran.name, output: ran.lastOutput }
        }
        default:
          return { ok: false, error: `Ferramenta desconhecida: ${name}` }
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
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

    const openTabsList = allTabs
      .map(
        (t) =>
          `  • id="${t.id}" | ${t.id === activeTab?.id ? '[ATIVA] ' : ''}${t.title} (${t.url})`
      )
      .join('\n')

    const lines = [
      `MEMÓRIA NATIVA E FERRAMENTAS DO NAVEGADOR LUMINA:`,
      `- Perfil ativo: ${profile.name} | Abas abertas agora: ${allTabs.length}`,
      `Abas abertas:\n${openTabsList || '  (nenhuma)'}`,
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
