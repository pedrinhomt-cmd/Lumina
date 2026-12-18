import React, { useEffect, useState } from 'react'
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Bot,
  CalendarClock,
  ChevronDown,
  FileCode2,
  Globe,
  History,
  Languages,
  Loader2,
  MessageSquarePlus,
  Minus,
  PanelLeft,
  PanelRight,
  Plus,
  RotateCw,
  Settings,
  Sparkles,
  Square,
  Star,
  X
} from 'lucide-react'
import { LUMINA_BOOKMARKS_URL } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'
import { normalizeUrlKey } from './BookmarkProView'

interface TopChromeProps {
  onAskAiFromOmnibox: (question: string) => void
  onQuickBookmark: () => Promise<void> | void
}

export const TopChrome: React.FC<TopChromeProps> = ({
  onAskAiFromOmnibox,
  onQuickBookmark
}) => {
  const {
    tabs,
    activeTabId,
    activeProfileId,
    profiles,
    settings,
    updateStatus,
    bookmarksData,
    isAiPanelOpen,
    toggleAiPanel,
    setSettingsOpen,
    setTranslateModalOpen,
    setFeedbackModalOpen,
    setExtractorModalOpen,
    setAgentModalOpen,
    setHistoryModalOpen,
    setRoutinesModalOpen,
    setSettings
  } = useBrowserStore()

  const activeTab = tabs.find((t) => t.id === activeTabId)
  const isBookmarksTab = activeTab?.url === LUMINA_BOOKMARKS_URL
  const isCurrentTabBookmarked = Boolean(
    activeTab &&
      !isBookmarksTab &&
      bookmarksData?.bookmarks.some(
        (b) => normalizeUrlKey(b.url) === normalizeUrlKey(activeTab.url)
      )
  )
  const [address, setAddress] = useState('')
  const [isFocused, setIsFocused] = useState(false)

  useEffect(() => {
    if (!isFocused && activeTab) {
      setAddress(activeTab.url)
    }
  }, [activeTab?.url, activeTabId, isFocused])

  const layoutMode = settings?.layoutMode ?? 'topbar'

  const handleToggleLayout = async (): Promise<void> => {
    const next = layoutMode === 'topbar' ? 'sidebar' : 'topbar'
    const updated = await window.lunuba.settings.update({ layoutMode: next })
    setSettings(updated)
  }

  const handleAddressSubmit = (e: React.FormEvent): void => {
    e.preventDefault()
    const value = address.trim()
    if (!value || !activeTabId) return

    if (value.startsWith('?')) {
      const question = value.slice(1).trim()
      if (question) {
        onAskAiFromOmnibox(question)
        setAddress(activeTab?.url ?? '')
      }
      return
    }

    window.lunuba.tabs.navigate(activeTabId, value)
    setIsFocused(false)
  }

  return (
    <header className="flex flex-col bg-lunuba-bg border-b border-lunuba-border shrink-0">
      {/* Row 1: Titlebar + Tabs (when in topbar mode) + Window Controls */}
      <div className="h-10 flex items-center justify-between px-2.5 gap-2 drag-region">
        {/* Brand + Profile Switcher */}
        <div className="flex items-center gap-2 no-drag shrink-0">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-lunuba-surface border border-lunuba-border">
            <span className="w-2.5 h-2.5 rounded-full bg-lunuba-gold shadow-sm" />
            <span className="font-serif font-semibold text-sm tracking-tight text-lunuba-ink">
              Lumina
            </span>
          </div>

          <div className="flex items-center gap-1 bg-lunuba-surface/80 p-0.5 rounded-lg border border-lunuba-border/80">
            {profiles.map((p) => {
              const active = p.id === activeProfileId
              return (
                <button
                  key={p.id}
                  onClick={() => window.lunuba.profiles.switch(p.id)}
                  className={`px-2 py-0.5 text-xs rounded-md transition-colors flex items-center gap-1.5 ${
                    active
                      ? 'bg-white text-lunuba-ink font-medium shadow-sm'
                      : 'text-lunuba-muted hover:text-lunuba-ink'
                  }`}
                  title={`Perfil ${p.name}`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="hidden sm:inline">{p.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Horizontal Tab Strip (only in topbar mode) */}
        {layoutMode === 'topbar' ? (
          <div className="flex-1 flex items-center gap-1 overflow-x-auto no-drag px-1 min-w-0">
            {tabs.map((tab) => {
              const isActive = tab.id === activeTabId
              return (
                <div
                  key={tab.id}
                  onClick={() => window.lunuba.tabs.select(tab.id)}
                  className={`group flex items-center gap-2 h-7 px-2.5 rounded-lg cursor-pointer max-w-[12.5rem] min-w-[5rem] sm:min-w-[6.875rem] transition-all text-xs border ${
                    isActive
                      ? 'bg-white border-lunuba-border text-lunuba-ink font-medium shadow-sm'
                      : 'bg-transparent border-transparent text-lunuba-muted hover:bg-lunuba-surface'
                  }`}
                >
                  {tab.isLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-gold shrink-0" />
                  ) : tab.url === LUMINA_BOOKMARKS_URL ? (
                    <Bookmark className="w-3.5 h-3.5 text-lunuba-gold fill-lunuba-gold shrink-0" />
                  ) : tab.favicon ? (
                    <img src={tab.favicon} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0" />
                  ) : (
                    <Globe className="w-3.5 h-3.5 text-lunuba-muted shrink-0" />
                  )}
                  <span className="truncate flex-1">{tab.title || 'Nova aba'}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      window.lunuba.tabs.close(tab.id)
                    }}
                    className={`${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} p-0.5 rounded hover:bg-lunuba-surfaceHover text-lunuba-muted hover:text-lunuba-ink transition-opacity`}
                    title="Fechar aba"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )
            })}

            <button
              onClick={() => window.lunuba.tabs.create()}
              className="p-1.5 rounded-lg text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors shrink-0"
              title="Nova aba (Ctrl+T)"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex-1" />
        )}

        {/* Windows Native-Style Controls */}
        <div className="flex items-center gap-1 no-drag shrink-0">
          <button
            onClick={() => window.lunuba.window.minimize()}
            className="w-8 h-7 flex items-center justify-center rounded-md text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            title="Minimizar"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.lunuba.window.maximize()}
            className="w-8 h-7 flex items-center justify-center rounded-md text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            title="Maximizar"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => window.lunuba.window.close()}
            className="w-8 h-7 flex items-center justify-center rounded-md text-lunuba-muted hover:bg-red-500 hover:text-white transition-colors"
            title="Fechar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Navigation Controls + Smart Omnibox + AI Toggle */}
      <div className="h-11 flex items-center gap-2 px-3 pb-1.5">
        <button
          onClick={handleToggleLayout}
          className={`p-1.5 rounded-lg transition-colors ${
            layoutMode === 'sidebar'
              ? 'bg-lunuba-goldSoft text-lunuba-ink'
              : 'text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink'
          }`}
          title="Alternar abas: Topo / Barra Lateral"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-0.5">
          <button
            onClick={() => activeTabId && window.lunuba.tabs.goBack(activeTabId)}
            disabled={!activeTab?.canGoBack}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink disabled:opacity-30 transition-colors"
            title="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => activeTabId && window.lunuba.tabs.goForward(activeTabId)}
            disabled={!activeTab?.canGoForward}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink disabled:opacity-30 transition-colors"
            title="Avançar"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => activeTabId && window.lunuba.tabs.reload(activeTabId)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            title="Recarregar"
          >
            <RotateCw className={`w-3.5 h-3.5 ${activeTab?.isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Smart Omnibox */}
        <form onSubmit={handleAddressSubmit} className="flex-1 max-w-3xl mx-auto">
          <div
            className={`flex items-center gap-2 h-8 px-3 rounded-xl border transition-all bg-white ${
              isFocused
                ? 'border-lunuba-gold ring-2 ring-lunuba-gold/20'
                : 'border-lunuba-border hover:border-[#CFCBC0]'
            }`}
          >
            {address.trim().startsWith('?') ? (
              <Sparkles className="w-3.5 h-3.5 text-lunuba-gold shrink-0" />
            ) : isBookmarksTab && !isFocused ? (
              <Bookmark className="w-3.5 h-3.5 text-lunuba-gold fill-lunuba-gold shrink-0" />
            ) : (
              <Globe className="w-3.5 h-3.5 text-lunuba-muted shrink-0" />
            )}
            <input
              id="lunuba-omnibox"
              type="text"
              value={address}
              onFocus={(e) => {
                setIsFocused(true)
                e.currentTarget.select()
              }}
              onBlur={() => setIsFocused(false)}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Digite um endereço, pesquise ou comece com ? para perguntar à IA..."
              className="flex-1 bg-transparent text-xs text-lunuba-ink placeholder:text-lunuba-muted/70 outline-none select-text"
            />
            {address.trim().startsWith('?') ? (
              <span className="hidden sm:inline-block text-[0.65rem] font-medium px-1.5 py-0.5 rounded bg-lunuba-goldSoft text-[#9A740E] shrink-0">
                Perguntar ao Gemini
              </span>
            ) : (
              activeTab &&
              !isBookmarksTab && (
                <div className="flex items-center gap-1 shrink-0">
                  {/* Native Page Translator (1-click live toggle + options caret) */}
                  <div
                    className={`inline-flex items-center rounded-lg border transition-colors ${
                      activeTab.isTranslated || activeTab.isTranslating
                        ? 'bg-lunuba-goldSoft border-lunuba-gold/40 text-[#9A740E]'
                        : activeTab.detectedLang && activeTab.detectedLang !== 'pt'
                          ? 'bg-lunuba-surface/80 border-lunuba-border text-lunuba-ink'
                          : 'border-transparent text-lunuba-muted hover:bg-lunuba-surface'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={activeTab.isTranslating}
                      onClick={() => void window.lunuba.tabs.toggleTranslate(activeTab.id)}
                      className="px-1.5 py-0.5 flex items-center gap-1 text-[0.68rem] font-medium hover:text-[#9A740E] transition-colors"
                      title={
                        activeTab.isTranslated
                          ? 'Página traduzida — Clique para voltar ao original (Alt+T)'
                          : 'Traduzir esta página para Português (Alt+T)'
                      }
                      aria-label="Traduzir página para Português"
                    >
                      {activeTab.isTranslating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-gold" />
                      ) : (
                        <Languages className="w-3.5 h-3.5 text-lunuba-gold" />
                      )}
                      {activeTab.isTranslating ? (
                        <span className="hidden sm:inline">Traduzindo...</span>
                      ) : activeTab.isTranslated ? (
                        <span className="hidden sm:inline font-semibold">PT-BR</span>
                      ) : activeTab.detectedLang && activeTab.detectedLang !== 'pt' ? (
                        <span className="hidden sm:inline">Traduzir</span>
                      ) : null}
                    </button>

                    <button
                      type="button"
                      onClick={() => setTranslateModalOpen(true)}
                      className="pr-1 pl-0.5 py-0.5 text-lunuba-muted hover:text-lunuba-ink transition-colors"
                      title="Opções do tradutor & Traduzir textos"
                      aria-label="Abrir opções do tradutor"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Page Agent Executor */}
                  <button
                    type="button"
                    onClick={() => setAgentModalOpen(true)}
                    className="p-1 rounded-md text-lunuba-muted hover:text-[#9A740E] hover:bg-lunuba-goldSoft transition-colors shrink-0"
                    title="Agente Executor na Aba (com aprovação)"
                    aria-label="Agente Executor na Aba"
                  >
                    <Bot className="w-3.5 h-3.5" />
                  </button>

                  {/* Structured Extractor (Markdown / JSON for AI & Agents) */}
                  <button
                    type="button"
                    onClick={() => setExtractorModalOpen(true)}
                    className="p-1 rounded-md text-lunuba-muted hover:text-[#9A740E] hover:bg-lunuba-goldSoft transition-colors shrink-0"
                    title="Extrair página para IA / Agente (Markdown & JSON)"
                    aria-label="Extrair página em Markdown ou JSON"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                  </button>

                  {/* Favorite Star */}
                  <button
                    type="button"
                    onClick={() => void onQuickBookmark()}
                    className={`p-1 rounded-md transition-colors shrink-0 ${
                      isCurrentTabBookmarked
                        ? 'text-lunuba-gold hover:bg-lunuba-goldSoft'
                        : 'text-lunuba-muted hover:text-lunuba-gold hover:bg-lunuba-surface'
                    }`}
                    title={
                      isCurrentTabBookmarked
                        ? 'Editar favorito salvo (Ctrl+D)'
                        : 'Salvar esta página nos favoritos (Ctrl+D)'
                    }
                    aria-label="Favoritar página atual"
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${isCurrentTabBookmarked ? 'fill-lunuba-gold' : ''}`}
                    />
                  </button>
                </div>
              )
            )}
          </div>
        </form>

        {/* Right Actions: Update Badge + Settings + AI Sidebar Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          {updateStatus?.state === 'downloading' && (
            <button
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[0.7rem] font-medium bg-lunuba-goldSoft text-[#9A740E] border border-lunuba-gold/30 transition-colors"
              title="Baixando nova versão em segundo plano"
            >
              <Loader2 className="w-3 h-3 animate-spin" />
              <span className="hidden md:inline">Baixando</span>
              <span>{updateStatus.percent ?? 0}%</span>
            </button>
          )}

          {updateStatus?.state === 'downloaded' && (
            <button
              onClick={() => void window.lunuba.updates.install()}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[0.7rem] font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors"
              title="Clique para reiniciar o Lumina e aplicar a atualização"
            >
              <ArrowDownToLine className="w-3 h-3" />
              <span>Atualizar{updateStatus.version ? ` v${updateStatus.version}` : ''}</span>
            </button>
          )}

          <button
            onClick={() => void window.lunuba.tabs.openBookmarks(activeProfileId)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              isBookmarksTab
                ? 'bg-lunuba-goldSoft text-[#9A740E] border-lunuba-gold/40 shadow-sm'
                : 'bg-white text-lunuba-ink border-lunuba-border hover:bg-lunuba-surface'
            }`}
            title="Abrir Favorito by BookmarkPro (Alt+B)"
          >
            <Bookmark
              className={`w-3.5 h-3.5 ${
                isBookmarksTab ? 'text-lunuba-gold fill-lunuba-gold' : 'text-lunuba-gold'
              }`}
            />
            <span className="hidden lg:inline">
              Favorito{' '}
              <span className="text-[0.65rem] font-normal text-lunuba-muted/75">
                by BookmarkPro
              </span>
            </span>
          </button>

          <button
            onClick={() => setHistoryModalOpen(true)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            title="Busca Semântica no Histórico"
            aria-label="Busca Semântica no Histórico"
          >
            <History className="w-4 h-4" />
          </button>

          <button
            onClick={() => setRoutinesModalOpen(true)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            title="Rotinas & Monitoramento de Páginas"
            aria-label="Rotinas & Monitoramento"
          >
            <CalendarClock className="w-4 h-4" />
          </button>

          <button
            onClick={() => setFeedbackModalOpen(true)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            title="Enviar sugestão ou feedback"
            aria-label="Enviar sugestão ou feedback"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors relative"
            title="Configurações & Chave Gemini"
          >
            <Settings className="w-4 h-4" />
            {settings && !settings.hasApiKey && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>

          <button
            onClick={() => toggleAiPanel()}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all border ${
              isAiPanelOpen
                ? 'bg-lunuba-ink text-lunuba-bg border-lunuba-ink shadow-sm'
                : 'bg-white text-lunuba-ink border-lunuba-border hover:bg-lunuba-surface'
            }`}
            title="Alternar Painel de IA (Ctrl+K)"
          >
            <Sparkles className="w-3.5 h-3.5 text-lunuba-goldLight" />
            <span>IA</span>
            <PanelRight className="w-3.5 h-3.5 opacity-70" />
          </button>
        </div>
      </div>
    </header>
  )
}
