import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  AtSign,
  Eye,
  EyeOff,
  Loader2,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import { useBrowserStore } from '../store/useBrowserStore'
import type { Skill } from '@shared/types'

interface AiChatPanelProps {
  onSendPrompt: (prompt: string) => Promise<void>
}

export const AiChatPanel: React.FC<AiChatPanelProps> = ({ onSendPrompt }) => {
  const {
    tabs,
    activeTabId,
    skills,
    settings,
    messages,
    isStreaming,
    includeActiveTab,
    extraContextTabIds,
    setIncludeActiveTab,
    toggleExtraContextTab,
    clearChat,
    toggleAiPanel,
    setSettingsOpen
  } = useBrowserStore()

  const [input, setInput] = useState('')
  const [showTabPicker, setShowTabPicker] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const activeTab = tabs.find((t) => t.id === activeTabId)
  const otherTabs = tabs.filter((t) => t.id !== activeTabId)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isStreaming) return
    setInput('')
    await onSendPrompt(trimmed)
  }

  const handleRunSkill = async (skill: Skill): Promise<void> => {
    if (isStreaming) return
    if (skill.requiresPageContext && !includeActiveTab) {
      setIncludeActiveTab(true)
    }
    await onSendPrompt(`${skill.command} — ${skill.prompt}`)
  }

  return (
    <aside className="w-full min-[680px]:w-[20rem] lg:w-[22.5rem] xl:w-[23.75rem] min-[680px]:max-w-[42vw] bg-lunuba-bg border-l border-lunuba-border flex flex-col shrink-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-lunuba-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-lunuba-goldSoft border border-lunuba-gold/30 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-lunuba-gold" />
          </div>
          <div>
            <h2 className="text-xs font-semibold text-lunuba-ink leading-tight">
              Lumina AI
            </h2>
            <p className="text-[0.7rem] text-lunuba-muted">
              {settings?.geminiModel ?? 'gemini-3.5-flash-lite'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={clearChat}
            className="p-1.5 rounded-lg text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors"
            title="Limpar conversa"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => toggleAiPanel(false)}
            className="min-[960px]:hidden p-1.5 rounded-lg text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors"
            title="Fechar painel de IA"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* API Key Banner if missing */}
      {settings && !settings.hasApiKey && (
        <div className="mx-3 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start justify-between gap-2">
          <div className="text-xs text-amber-900">
            <p className="font-semibold">Configure sua chave do Gemini</p>
            <p className="text-[0.7rem] text-amber-800 mt-0.5">
              Adicione sua API Key do Google AI Studio para conversar com suas abas.
            </p>
          </div>
          <button
            onClick={() => setSettingsOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 shrink-0 flex items-center gap-1"
          >
            <Settings className="w-3 h-3" />
            Configurar
          </button>
        </div>
      )}

      {/* Context Controls */}
      <div className="px-3 py-2 border-b border-lunuba-border/70 bg-lunuba-surface/40 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setIncludeActiveTab(!includeActiveTab)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.7rem] font-medium border transition-colors max-w-[14.5rem] ${
              includeActiveTab
                ? 'bg-lunuba-goldSoft border-lunuba-gold/40 text-[#7A5B08]'
                : 'bg-white border-lunuba-border text-lunuba-muted'
            }`}
            title="Alternar leitura automática da aba ativa"
          >
            {includeActiveTab ? (
              <Eye className="w-3 h-3 shrink-0" />
            ) : (
              <EyeOff className="w-3 h-3 shrink-0" />
            )}
            <span className="truncate">
              {includeActiveTab
                ? `Lendo: ${activeTab?.title || 'Aba ativa'}`
                : 'Leitura da aba pausada'}
            </span>
          </button>

          {otherTabs.length > 0 && (
            <button
              onClick={() => setShowTabPicker((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded-full text-[0.7rem] border transition-colors ${
                showTabPicker || extraContextTabIds.length > 0
                  ? 'bg-lunuba-ink text-white border-lunuba-ink'
                  : 'bg-white text-lunuba-muted border-lunuba-border hover:text-lunuba-ink'
              }`}
              title="Anexar outras abas abertas (@abas)"
            >
              <AtSign className="w-3 h-3" />
              <span>Abas{extraContextTabIds.length > 0 ? ` (${extraContextTabIds.length})` : ''}</span>
            </button>
          )}
        </div>

        {/* Multi-tab Picker */}
        {showTabPicker && otherTabs.length > 0 && (
          <div className="p-2 rounded-lg bg-white border border-lunuba-border flex flex-col gap-1 max-h-32 overflow-y-auto">
            <span className="text-[0.65rem] font-semibold uppercase text-lunuba-muted px-1">
              Incluir no contexto:
            </span>
            {otherTabs.map((tab) => {
              const selected = extraContextTabIds.includes(tab.id)
              return (
                <button
                  key={tab.id}
                  onClick={() => toggleExtraContextTab(tab.id)}
                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md text-xs text-left transition-colors ${
                    selected
                      ? 'bg-lunuba-goldSoft text-lunuba-ink font-medium'
                      : 'hover:bg-lunuba-surface text-lunuba-muted'
                  }`}
                >
                  <span className="truncate">{tab.title || tab.url}</span>
                  {selected && <X className="w-3 h-3 shrink-0 text-lunuba-gold" />}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3 select-text">
        {messages.length === 0 ? (
          <div className="my-auto flex flex-col items-center text-center px-4 py-6">
            <div className="w-11 h-11 rounded-2xl bg-lunuba-surface border border-lunuba-border flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5 text-lunuba-gold" />
            </div>
            <h3 className="font-serif text-base font-semibold text-lunuba-ink">
              Converse com suas abas
            </h3>
            <p className="text-xs text-lunuba-muted mt-1 leading-relaxed">
              Peça resumos, compare produtos entre abas usando <span className="font-mono">@Abas</span> ou use uma Skill rápida abaixo.
            </p>

            {/* Quick Skills Grid */}
            <div className="w-full mt-5 flex flex-wrap justify-center gap-1.5">
              {skills.map((skill) => (
                <button
                  key={skill.id}
                  onClick={() => handleRunSkill(skill)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-lunuba-border hover:border-lunuba-gold text-xs text-lunuba-ink transition-all shadow-sm flex items-center gap-1.5"
                  title={skill.description}
                >
                  <span className="font-mono text-[0.7rem] text-lunuba-gold font-medium">
                    {skill.command}
                  </span>
                  <span>{skill.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              {msg.contextTabs && msg.contextTabs.length > 0 && msg.role === 'user' && (
                <div className="flex flex-wrap gap-1 mb-1 justify-end">
                  {msg.contextTabs.map((t) => (
                    <span
                      key={t.id}
                      className="text-[0.65rem] px-1.5 py-0.5 rounded bg-lunuba-surface border border-lunuba-border text-lunuba-muted max-w-[10rem] truncate"
                    >
                      @{t.title}
                    </span>
                  ))}
                </div>
              )}

              <div
                className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed max-w-[92%] ${
                  msg.role === 'user'
                    ? 'bg-lunuba-ink text-lunuba-bg rounded-br-sm'
                    : 'bg-white border border-lunuba-border text-lunuba-ink rounded-bl-sm shadow-sm ai-prose'
                }`}
              >
                {msg.role === 'assistant' ? (
                  msg.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                  ) : (
                    <span className="flex items-center gap-1.5 text-lunuba-muted">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-gold" />
                      Pensando...
                    </span>
                  )
                ) : (
                  msg.content
                )}
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Skills Strip (when chat has messages) */}
      {messages.length > 0 && (
        <div className="px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto border-t border-lunuba-border/60">
          {skills.map((skill) => (
            <button
              key={skill.id}
              disabled={isStreaming}
              onClick={() => handleRunSkill(skill)}
              className="px-2 py-1 rounded-md bg-lunuba-surface hover:bg-lunuba-surfaceHover text-[0.7rem] font-mono text-lunuba-ink shrink-0 transition-colors disabled:opacity-50"
              title={skill.description}
            >
              {skill.command}
            </button>
          ))}
        </div>
      )}

      {/* Prompt Input */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-lunuba-border bg-lunuba-bg">
        <div className="flex items-end gap-2 bg-white border border-lunuba-border focus-within:border-lunuba-gold focus-within:ring-2 focus-within:ring-lunuba-gold/20 rounded-xl p-2 transition-all">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void handleSubmit()
              }
            }}
            placeholder="Pergunte sobre esta página ou digite um comando..."
            className="flex-1 resize-none bg-transparent text-xs text-lunuba-ink placeholder:text-lunuba-muted/70 outline-none select-text max-h-28"
          />
          <button
            type="submit"
            disabled={!input.trim() || isStreaming}
            className="p-2 rounded-lg bg-lunuba-ink text-lunuba-bg hover:bg-black disabled:opacity-40 transition-colors shrink-0"
            title="Enviar (Enter)"
          >
            {isStreaming ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </form>
    </aside>
  )
}
