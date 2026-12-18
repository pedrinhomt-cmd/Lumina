import React, { useCallback, useEffect, useRef } from 'react'
import { LUMINA_BOOKMARKS_URL, type UiScaleOption } from '@shared/types'
import { useBrowserStore } from './store/useBrowserStore'
import { TopChrome } from './components/TopChrome'
import { SidebarTabs } from './components/SidebarTabs'
import { AiChatPanel } from './components/AiChatPanel'
import { SettingsModal } from './components/SettingsModal'
import { BookmarkProView, normalizeUrlKey } from './components/BookmarkProView'
import { QuickBookmarkModal } from './components/QuickBookmarkModal'
import { TranslateModal } from './components/TranslateModal'
import { FeedbackModal } from './components/FeedbackModal'
import { PageExtractorModal } from './components/PageExtractorModal'
import { AgentActionModal } from './components/AgentActionModal'
import { HistorySearchModal } from './components/HistorySearchModal'
import { RoutinesModal } from './components/RoutinesModal'

function computeRootFontSizePercent(uiScale: UiScaleOption | undefined): number {
  if (typeof uiScale === 'number') {
    return uiScale
  }

  const screenWidth = window.screen?.width || window.innerWidth
  const winWidth = window.innerWidth

  if (winWidth < 820) return 100
  if (screenWidth < 1100 || winWidth < 1024) return 105
  if (screenWidth >= 1600 && winWidth >= 1150) return 125
  return 112.5
}

export default function App(): React.ReactElement {
  const viewportRef = useRef<HTMLDivElement>(null)
  const streamingIdRef = useRef<string | null>(null)

  const {
    tabs,
    activeTabId,
    activeProfileId,
    settings,
    isAiPanelOpen,
    isSettingsOpen,
    isQuickBookmarkOpen,
    isTranslateModalOpen,
    isFeedbackModalOpen,
    isExtractorModalOpen,
    isAgentModalOpen,
    isHistoryModalOpen,
    isRoutinesModalOpen,
    setTabState,
    setProfiles,
    setSkills,
    setSettings,
    setUpdateStatus,
    setBookmarksData,
    setQuickBookmarkOpen,
    setTranslateModalOpen,
    toggleAiPanel,
    addMessage,
    appendToMessage,
    updateMessage,
    setStreaming
  } = useBrowserStore()

  const handleQuickBookmarkActiveTab = useCallback(async () => {
    const state = useBrowserStore.getState()
    const currentTab = state.tabs.find((t) => t.id === state.activeTabId)
    if (!currentTab || currentTab.url === LUMINA_BOOKMARKS_URL) return

    const existing = state.bookmarksData?.bookmarks.find(
      (b) => normalizeUrlKey(b.url) === normalizeUrlKey(currentTab.url)
    )

    // Se ainda não está nos favoritos, salva imediatamente com 1 clique e abre o modal para ajustar pasta/nome
    if (!existing) {
      const defaultCatId = state.bookmarksData?.categories[0]?.id ?? null
      const updated = await window.lunuba.bookmarks.saveItem(state.activeProfileId, {
        title: currentTab.title || currentTab.url,
        url: currentTab.url,
        categoryId: defaultCatId,
        favicon: currentTab.favicon
      })
      state.setBookmarksData(updated)
    }

    state.setQuickBookmarkOpen(true)
  }, [])

  // Bootstrap initial data + IPC subscriptions
  useEffect(() => {
    void (async () => {
      const [tabState, profiles, skills, loadedSettings, initialUpdateStatus] = await Promise.all([
        window.lunuba.tabs.list(),
        window.lunuba.profiles.list(),
        window.lunuba.skills.list(),
        window.lunuba.settings.get(),
        window.lunuba.updates.getStatus()
      ])
      setTabState(tabState)
      setProfiles(profiles)
      setSkills(skills)
      setSettings(loadedSettings)
      setUpdateStatus(initialUpdateStatus)

      const initialBookmarks = await window.lunuba.bookmarks.get(tabState.activeProfileId)
      setBookmarksData(initialBookmarks)
    })()

    const unsubTabs = window.lunuba.tabs.onStateChanged((state) => {
      setTabState(state)
    })

    const unsubBookmarks = window.lunuba.bookmarks.onChanged(({ profileId, data }) => {
      if (profileId === useBrowserStore.getState().activeProfileId) {
        setBookmarksData(data)
      }
    })

    const unsubQuickTrigger = window.lunuba.bookmarks.onQuickTrigger(() => {
      void handleQuickBookmarkActiveTab()
    })

    const unsubUpdates = window.lunuba.updates.onStatus((status) => {
      setUpdateStatus(status)
    })

    const unsubStream = window.lunuba.ai.onStreamEvent((event) => {
      const targetMsgId = streamingIdRef.current
      if (!targetMsgId || event.requestId !== targetMsgId) return

      if (event.type === 'chunk' && event.text) {
        appendToMessage(targetMsgId, event.text)
      } else if (event.type === 'error' && event.error) {
        appendToMessage(targetMsgId, `\n\n> ⚠️ ${event.error}`)
        streamingIdRef.current = null
        setStreaming(false, null)
      } else if (event.type === 'done') {
        streamingIdRef.current = null
        setStreaming(false, null)
      }
    })

    return () => {
      unsubTabs()
      unsubBookmarks()
      unsubQuickTrigger()
      unsubUpdates()
      unsubStream()
    }
  }, [
    setTabState,
    setProfiles,
    setSkills,
    setSettings,
    setUpdateStatus,
    setBookmarksData,
    handleQuickBookmarkActiveTab,
    appendToMessage,
    setStreaming
  ])

  // Reload bookmarks whenever user switches profile (Trabalho <-> Pessoal)
  useEffect(() => {
    void (async () => {
      const data = await window.lunuba.bookmarks.get(activeProfileId)
      setBookmarksData(data)
    })()
  }, [activeProfileId, setBookmarksData])

  // Sync WebContentsView bounds with the exact viewport container rect
  const syncViewportBounds = useCallback(() => {
    const el = viewportRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    void window.lunuba.tabs.updateBounds({
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height
    })
  }, [])

  // Responsive root UI scaling (+25% on large monitors, adaptive on notebooks/tablets)
  const applyResponsiveScale = useCallback(() => {
    const percent = computeRootFontSizePercent(settings?.uiScale)
    document.documentElement.style.fontSize = `${percent}%`
    requestAnimationFrame(() => syncViewportBounds())
  }, [settings?.uiScale, syncViewportBounds])

  useEffect(() => {
    applyResponsiveScale()
    window.addEventListener('resize', applyResponsiveScale)
    return () => window.removeEventListener('resize', applyResponsiveScale)
  }, [applyResponsiveScale])

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return

    syncViewportBounds()
    const observer = new ResizeObserver(() => syncViewportBounds())
    observer.observe(el)
    window.addEventListener('resize', syncViewportBounds)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', syncViewportBounds)
    }
  }, [syncViewportBounds, isAiPanelOpen, settings?.layoutMode, settings?.uiScale])

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey && e.key.toLowerCase() === 't') {
        e.preventDefault()
        void window.lunuba.tabs.create()
      } else if (e.ctrlKey && e.key.toLowerCase() === 'w') {
        e.preventDefault()
        const activeId = useBrowserStore.getState().activeTabId
        if (activeId) void window.lunuba.tabs.close(activeId)
      } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
        e.preventDefault()
        document.getElementById('lunuba-omnibox')?.focus()
      } else if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        toggleAiPanel()
      } else if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        void handleQuickBookmarkActiveTab()
      } else if (e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        setQuickBookmarkOpen(false)
        setTranslateModalOpen(false)
        void window.lunuba.tabs.openBookmarks()
      } else if (e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault()
        const activeId = useBrowserStore.getState().activeTabId
        if (activeId) void window.lunuba.tabs.toggleTranslate(activeId)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleAiPanel, handleQuickBookmarkActiveTab, setQuickBookmarkOpen, setTranslateModalOpen])

  const handleSendPrompt = useCallback(
    async (prompt: string) => {
      const state = useBrowserStore.getState()
      const contextTabIds = new Set<string>()
      if (state.includeActiveTab && state.activeTabId) {
        contextTabIds.add(state.activeTabId)
      }
      for (const id of state.extraContextTabIds) {
        contextTabIds.add(id)
      }

      const tabIdList = Array.from(contextTabIds)
      const attachedTabs = state.tabs
        .filter((t) => tabIdList.includes(t.id))
        .map((t) => ({ id: t.id, title: t.title, url: t.url }))

      const userMsgId = crypto.randomUUID()
      const assistantMsgId = crypto.randomUUID()

      const historySnapshot = state.messages.map((m) => ({
        role: m.role,
        content: m.content
      }))

      addMessage({
        id: userMsgId,
        role: 'user',
        content: prompt,
        timestamp: Date.now(),
        contextTabs: attachedTabs
      })

      addMessage({
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now()
      })

      const trimmedPrompt = prompt.trim()

      // Slash tool integrations directly inside Lumina AI chat
      if (/^\/agir\b/i.test(trimmedPrompt)) {
        const goal = trimmedPrompt.replace(/^\/agir\s*/i, '').trim()
        if (!state.activeTabId || !goal) {
          updateMessage(assistantMsgId, {
            content:
              'Digite o objetivo após `/agir`. Exemplo:\n`/agir preencha nome com Pedro e e-mail com pedro@exemplo.com`'
          })
          return
        }
        try {
          const plan = await window.lunuba.agent.plan(state.activeTabId, goal)
          updateMessage(assistantMsgId, {
            content: plan.summary,
            agentPlan: {
              tabId: state.activeTabId,
              goal: plan.goal,
              summary: plan.summary,
              steps: plan.steps
            }
          })
        } catch (err) {
          updateMessage(assistantMsgId, {
            content: `Erro no Agente Executor: ${err instanceof Error ? err.message : String(err)}`
          })
        }
        return
      }

      if (/^\/extrair\b/i.test(trimmedPrompt)) {
        if (!state.activeTabId) {
          updateMessage(assistantMsgId, { content: 'Nenhuma aba ativa para extrair.' })
          return
        }
        try {
          const data = await window.lunuba.tabs.extractStructured(state.activeTabId)
          const preview =
            data.markdown.length > 6000
              ? `${data.markdown.slice(0, 6000)}\n\n... *(truncado em 6000 caracteres — use o ícone Extrator na barra para baixar completo)*`
              : data.markdown
          updateMessage(assistantMsgId, {
            content: `**Extração concluída** (${data.wordCount} palavras • ${data.json.links.length} links • ${data.json.tables.length} tabelas)\n\n${preview}`
          })
        } catch (err) {
          updateMessage(assistantMsgId, {
            content: `Erro ao extrair página: ${err instanceof Error ? err.message : String(err)}`
          })
        }
        return
      }

      if (/^\/historico\b/i.test(trimmedPrompt)) {
        const query = trimmedPrompt.replace(/^\/historico\s*/i, '').trim()
        try {
          const res = await window.lunuba.history.search(query, Boolean(query))
          const lines = res.entries
            .slice(0, 10)
            .map((e) => `- [${e.title || e.url}](${e.url})`)
            .join('\n')
          updateMessage(assistantMsgId, {
            content:
              (res.aiSummary ? `${res.aiSummary}\n\n` : '') +
              (lines || 'Nenhuma página encontrada no histórico.')
          })
        } catch (err) {
          updateMessage(assistantMsgId, {
            content: `Erro ao buscar histórico: ${err instanceof Error ? err.message : String(err)}`
          })
        }
        return
      }

      if (/^\/rotinas\b/i.test(trimmedPrompt)) {
        const arg = trimmedPrompt.replace(/^\/rotinas\s*/i, '').trim().toLowerCase()
        try {
          const list = await window.lunuba.routines.list()
          if (list.length === 0) {
            updateMessage(assistantMsgId, {
              content:
                'Você ainda não tem rotinas salvas. Crie uma no ícone de **Rotinas** na barra superior!'
            })
            return
          }
          const matched = arg
            ? list.find((r) => r.name.toLowerCase().includes(arg))
            : null
          if (matched) {
            const ran = await window.lunuba.routines.run(matched.id)
            updateMessage(assistantMsgId, {
              content: `**Rotina "${ran.name}" executada:**\n\n${ran.lastOutput || ''}`
            })
          } else {
            const summary = list
              .map((r) => `- **${r.name}** (${r.urls.length} URL(s)) — use \`/rotinas ${r.name}\``)
              .join('\n')
            updateMessage(assistantMsgId, {
              content: `**Suas rotinas salvas:**\n${summary}`
            })
          }
        } catch (err) {
          updateMessage(assistantMsgId, {
            content: `Erro nas rotinas: ${err instanceof Error ? err.message : String(err)}`
          })
        }
        return
      }

      if (/^\/traduzir-pagina\b/i.test(trimmedPrompt)) {
        if (!state.activeTabId) return
        await window.lunuba.tabs.toggleTranslate(state.activeTabId)
        updateMessage(assistantMsgId, {
          content: 'Tradução nativa da página alternada (`Alt+T`).'
        })
        return
      }

      streamingIdRef.current = assistantMsgId
      setStreaming(true, assistantMsgId)

      await window.lunuba.ai.sendMessage({
        requestId: assistantMsgId,
        prompt,
        history: historySnapshot,
        contextTabIds: tabIdList
      })
    },
    [addMessage, updateMessage, setStreaming]
  )

  const handleAskAiFromOmnibox = useCallback(
    (question: string) => {
      toggleAiPanel(true)
      void handleSendPrompt(question)
    },
    [toggleAiPanel, handleSendPrompt]
  )

  const layoutMode = settings?.layoutMode ?? 'topbar'
  const activeTab = tabs.find((t) => t.id === activeTabId)
  const isBookmarksTabActive = activeTab?.url === LUMINA_BOOKMARKS_URL

  return (
    <div className="h-screen w-screen flex flex-col bg-lunuba-bg overflow-hidden">
      <TopChrome
        onAskAiFromOmnibox={handleAskAiFromOmnibox}
        onQuickBookmark={handleQuickBookmarkActiveTab}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {layoutMode === 'sidebar' && <SidebarTabs />}

        {/* Native Chromium WebContentsView mounts precisely over this slot (or BookmarkPro internal view) */}
        <main
          ref={viewportRef}
          className={`${isAiPanelOpen ? 'hidden min-[680px]:block' : 'block'} flex-1 relative bg-white min-w-0 overflow-hidden`}
          aria-label="Área de navegação"
        >
          {isBookmarksTabActive && <BookmarkProView />}
        </main>

        {isAiPanelOpen && <AiChatPanel onSendPrompt={handleSendPrompt} />}
      </div>

      {isTranslateModalOpen && <TranslateModal />}
      {isFeedbackModalOpen && <FeedbackModal />}
      {isExtractorModalOpen && <PageExtractorModal />}
      {isAgentModalOpen && <AgentActionModal />}
      {isHistoryModalOpen && <HistorySearchModal />}
      {isRoutinesModalOpen && <RoutinesModal />}
      {isQuickBookmarkOpen && <QuickBookmarkModal />}
      {isSettingsOpen && <SettingsModal />}
    </div>
  )
}
