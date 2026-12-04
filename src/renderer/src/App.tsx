import React, { useCallback, useEffect, useRef } from 'react'
import type { UiScaleOption } from '@shared/types'
import { useBrowserStore } from './store/useBrowserStore'
import { TopChrome } from './components/TopChrome'
import { SidebarTabs } from './components/SidebarTabs'
import { AiChatPanel } from './components/AiChatPanel'
import { SettingsModal } from './components/SettingsModal'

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
    settings,
    isAiPanelOpen,
    isSettingsOpen,
    setTabState,
    setProfiles,
    setSkills,
    setSettings,
    setUpdateStatus,
    toggleAiPanel,
    addMessage,
    appendToMessage,
    setStreaming
  } = useBrowserStore()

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
    })()

    const unsubTabs = window.lunuba.tabs.onStateChanged((state) => {
      setTabState(state)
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
      unsubUpdates()
      unsubStream()
    }
  }, [setTabState, setProfiles, setSkills, setSettings, setUpdateStatus, appendToMessage, setStreaming])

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
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleAiPanel])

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

      streamingIdRef.current = assistantMsgId
      setStreaming(true, assistantMsgId)

      await window.lunuba.ai.sendMessage({
        requestId: assistantMsgId,
        prompt,
        history: historySnapshot,
        contextTabIds: tabIdList
      })
    },
    [addMessage, setStreaming]
  )

  const handleAskAiFromOmnibox = useCallback(
    (question: string) => {
      toggleAiPanel(true)
      void handleSendPrompt(question)
    },
    [toggleAiPanel, handleSendPrompt]
  )

  const layoutMode = settings?.layoutMode ?? 'topbar'

  return (
    <div className="h-screen w-screen flex flex-col bg-lunuba-bg overflow-hidden">
      <TopChrome onAskAiFromOmnibox={handleAskAiFromOmnibox} />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {layoutMode === 'sidebar' && <SidebarTabs />}

        {/* Native Chromium WebContentsView mounts precisely over this slot */}
        <main
          ref={viewportRef}
          className={`${isAiPanelOpen ? 'hidden min-[680px]:block' : 'block'} flex-1 relative bg-white min-w-0`}
          aria-label="Área de navegação"
        />

        {isAiPanelOpen && <AiChatPanel onSendPrompt={handleSendPrompt} />}
      </div>

      {isSettingsOpen && <SettingsModal />}
    </div>
  )
}
