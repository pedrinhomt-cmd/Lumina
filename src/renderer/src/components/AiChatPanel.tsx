import React, { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  AtSign,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Play,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import { useBrowserStore } from '../store/useBrowserStore'
import type { ChatMessage, Skill } from '@shared/types'
import { LuminaMascot } from './LuminaMascot'

const InlineAgentCard: React.FC<{ msg: ChatMessage }> = ({ msg }) => {
  const { updateMessage } = useBrowserStore()
  const plan = msg.agentPlan
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(plan?.steps.map((s) => s.id) ?? [])
  )
  const [isExecuting, setIsExecuting] = useState(false)
  const [execError, setExecError] = useState('')

  if (!plan) return null

  const toggleStep = (id: string): void => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  const handleExecute = async (): Promise<void> => {
    const approved = plan.steps.filter((s) => selectedIds.has(s.id))
    if (approved.length === 0) return
    setIsExecuting(true)
    setExecError('')
    try {
      const res = await window.lunuba.agent.execute(plan.tabId, approved)
      updateMessage(msg.id, {
        agentPlan: {
          ...plan,
          executed: true,
          logs: res.logs,
          extractedText: res.extractedText
        }
      })
    } catch (err) {
      setExecError(err instanceof Error ? err.message : 'Erro ao executar ações.')
    } finally {
      setIsExecuting(false)
    }
  }

  return (
    <div className="mt-2 p-2.5 rounded-xl bg-lunuba-surface/60 border border-lunuba-border space-y-2">
      <div className="flex items-center justify-between text-[0.68rem] font-semibold text-lunuba-ink">
        <span className="flex items-center gap-1">
          <Bot className="w-3.5 h-3.5 text-lunuba-gold" />
          <span>Plano de ação ({plan.steps.length})</span>
        </span>
        {plan.executed && (
          <span className="text-emerald-700 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Executado
          </span>
        )}
      </div>

      <div className="space-y-1">
        {plan.steps.map((step, i) => (
          <label
            key={step.id}
            className="flex items-start gap-1.5 p-1.5 rounded-lg bg-white border border-lunuba-border/70 cursor-pointer text-[0.7rem]"
          >
            <input
              type="checkbox"
              disabled={plan.executed}
              checked={selectedIds.has(step.id)}
              onChange={() => toggleStep(step.id)}
              className="mt-0.5 accent-[#D8A71C]"
            />
            <span>
              <strong>{i + 1}. [{step.action}]</strong> {step.description}
            </span>
          </label>
        ))}
      </div>

      {execError && <p className="text-[0.68rem] text-rose-600">{execError}</p>}

      {!plan.executed ? (
        <button
          type="button"
          disabled={isExecuting || selectedIds.size === 0}
          onClick={() => void handleExecute()}
          className="w-full py-1.5 px-3 rounded-lg text-[0.72rem] font-semibold bg-lunuba-gold text-lunuba-ink hover:brightness-95 disabled:opacity-40 flex items-center justify-center gap-1.5"
        >
          {isExecuting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
          <span>Aprovar e Executar</span>
        </button>
      ) : (
        <div className="text-[0.68rem] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-2 space-y-1">
          {(plan.logs ?? []).map((l, idx) => (
            <div key={idx}>• {l}</div>
          ))}
          {plan.extractedText && (
            <pre className="mt-1 p-2 rounded bg-white border border-emerald-200 text-[0.66rem] whitespace-pre-wrap max-h-32 overflow-y-auto">
              {plan.extractedText}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}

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
  const [isInputFocused, setIsInputFocused] = useState(false)
  const [showTabPicker, setShowTabPicker] = useState(false)
  const [activeToolMode, setActiveToolMode] = useState<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const activeTab = tabs.find((t) => t.id === activeTabId)
  const otherTabs = tabs.filter((t) => t.id !== activeTabId)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Auto-resize textarea cleanly between 1 and 5 lines
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`
  }, [input])

  const handleSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isStreaming) return
    setInput('')
    setShowTabPicker(false)
    const finalPrompt =
      activeToolMode && !trimmed.startsWith('/') ? `${activeToolMode} ${trimmed}` : trimmed
    await onSendPrompt(finalPrompt)
  }

  const handleRunSkill = async (skill: Skill): Promise<void> => {
    if (isStreaming) return
    setActiveToolMode(null)
    if (skill.requiresPageContext && !includeActiveTab) {
      setIncludeActiveTab(true)
    }
    await onSendPrompt(`${skill.command} — ${skill.prompt}`)
  }

  const handleSelectToolShortcut = (cmd: string, sticky: boolean): void => {
    if (sticky) {
      setActiveToolMode((prev) => (prev === cmd ? null : cmd))
      textareaRef.current?.focus()
    } else {
      setActiveToolMode(null)
      void onSendPrompt(cmd)
    }
  }

  const mascotMood = isStreaming
    ? 'thinking'
    : isInputFocused || input.length > 0
      ? 'focused'
      : 'idle'

  return (
    <aside className="w-full min-[680px]:w-[20rem] lg:w-[22.5rem] xl:w-[23.75rem] min-[680px]:max-w-[42vw] bg-lunuba-bg border-l border-lunuba-border flex flex-col shrink-0 relative">
      {/* Minimalist Header */}
      <div className="px-4 pt-3.5 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-lunuba-gold shrink-0" />
          <div className="flex items-baseline gap-1.5">
            <h2 className="text-xs font-semibold text-lunuba-ink tracking-tight">
              Lumina AI
            </h2>
            <span className="text-[0.65rem] text-lunuba-muted/80 truncate max-w-[9rem]">
              {settings?.geminiModel ?? 'gemini-3.5-flash-lite'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <button
              onClick={clearChat}
              className="p-1.5 rounded-full text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors"
              title="Limpar conversa"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            onClick={() => toggleAiPanel(false)}
            className="min-[960px]:hidden p-1.5 rounded-full text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors"
            title="Fechar painel de IA"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* API Key Banner if missing */}
      {settings && !settings.hasApiKey && (
        <div className="mx-3 mt-1 p-3 rounded-2xl bg-amber-50/90 border border-amber-200/80 flex items-start justify-between gap-2">
          <div className="text-xs text-amber-900">
            <p className="font-semibold">Configure sua chave do Gemini</p>
            <p className="text-[0.7rem] text-amber-800 mt-0.5">
              Adicione sua API Key do Google AI Studio para conversar com suas abas.
            </p>
          </div>
          <button
            onClick={() => setSettingsOpen(true)}
            className="px-2.5 py-1.5 rounded-full bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 shrink-0 flex items-center gap-1 transition-colors"
          >
            <Settings className="w-3 h-3" />
            Configurar
          </button>
        </div>
      )}

      {/* Messages / Empty State Area */}
      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-4 flex flex-col gap-3 select-text">
        {messages.length === 0 ? (
          <div className="my-auto flex flex-col items-center text-center px-2 py-4">
            <LuminaMascot mood={mascotMood} size={86} />

            <h3 className="mt-3 text-base font-bold text-lunuba-ink tracking-tight">
              Deixe o Lumina ajudar!
            </h3>
            <p className="text-xs text-lunuba-muted mt-1.5 max-w-[16.5rem] leading-relaxed">
              Pergunte sobre esta página, compare abas com{' '}
              <span className="font-mono text-[0.7rem] text-lunuba-ink/80">@Abas</span> ou escolha um atalho abaixo.
            </p>

            {/* Quick Skills Pills */}
            {skills.length > 0 && (
              <div className="w-full mt-5 flex flex-wrap justify-center gap-1.5">
                {skills.map((skill) => (
                  <button
                    key={skill.id}
                    onClick={() => handleRunSkill(skill)}
                    className="px-3 py-1.5 rounded-full bg-white/90 border border-lunuba-border/90 hover:border-lunuba-gold/70 hover:bg-white text-xs text-lunuba-ink transition-all shadow-[0_2px_8px_rgba(28,27,24,0.04)] hover:shadow-[0_4px_12px_rgba(216,167,28,0.12)] flex items-center gap-1.5"
                    title={skill.description}
                  >
                    <span className="font-mono text-[0.7rem] text-lunuba-gold font-semibold">
                      {skill.command}
                    </span>
                    <span>{skill.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Chat-native Tool Shortcuts */}
            <div className="w-full mt-3 pt-3 border-t border-lunuba-border/60 flex flex-wrap justify-center gap-1.5">
              {[
                { cmd: '/agir', label: 'Agir na página', sticky: true },
                { cmd: '/extrair', label: 'Extrair Markdown', sticky: false },
                { cmd: '/historico', label: 'Buscar histórico', sticky: true },
                { cmd: '/rotinas', label: 'Rotinas', sticky: true },
                { cmd: '/traduzir-pagina', label: 'Traduzir aba (Alt+T)', sticky: false }
              ].map((tool) => {
                const isActive = activeToolMode === tool.cmd
                return (
                  <button
                    key={tool.cmd}
                    type="button"
                    onClick={() => handleSelectToolShortcut(tool.cmd, tool.sticky)}
                    className={`px-2.5 py-1 rounded-full border text-[0.68rem] flex items-center gap-1 transition-colors ${
                      isActive
                        ? 'bg-lunuba-ink text-lunuba-bg border-lunuba-ink'
                        : 'bg-lunuba-surface/80 border-lunuba-border hover:border-lunuba-gold text-lunuba-ink'
                    }`}
                  >
                    <span
                      className={`font-mono font-semibold ${
                        isActive ? 'text-lunuba-goldLight' : 'text-[#9A740E]'
                      }`}
                    >
                      {tool.cmd}
                    </span>
                    <span>{tool.label}</span>
                  </button>
                )
              })}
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
                      className="text-[0.65rem] px-2 py-0.5 rounded-full bg-lunuba-surface border border-lunuba-border text-lunuba-muted max-w-[10rem] truncate"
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
                    : 'bg-white border border-lunuba-border text-lunuba-ink rounded-bl-sm shadow-[0_2px_10px_rgba(28,27,24,0.04)] ai-prose'
                }`}
              >
                {msg.role === 'assistant' ? (
                  msg.content || msg.agentPlan ? (
                    <>
                      {msg.content && (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            a: ({ href, children }) => (
                              <a
                                href={href}
                                onClick={(e) => {
                                  e.preventDefault()
                                  if (href) void window.lunuba.tabs.create(href)
                                }}
                                className="text-[#9A740E] underline cursor-pointer"
                              >
                                {children}
                              </a>
                            )
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>
                      )}
                      {msg.agentPlan && <InlineAgentCard msg={msg} />}
                    </>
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

      {/* Bottom Floating Dock: Context Chips + Skills Strip + Pill Composer */}
      <div className="px-3 pb-3 pt-2 bg-gradient-to-t from-lunuba-bg via-lunuba-bg/95 to-transparent flex flex-col gap-2">
        {/* Multi-tab Picker Popover */}
        {showTabPicker && otherTabs.length > 0 && (
          <div className="p-2 rounded-2xl bg-white border border-lunuba-border shadow-[0_8px_24px_rgba(28,27,24,0.08)] flex flex-col gap-1 max-h-36 overflow-y-auto">
            <span className="text-[0.65rem] font-semibold uppercase tracking-wide text-lunuba-muted px-2 py-0.5">
              Incluir no contexto
            </span>
            {otherTabs.map((tab) => {
              const selected = extraContextTabIds.includes(tab.id)
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => toggleExtraContextTab(tab.id)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs text-left transition-colors ${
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

        {/* Skills & Tools Strip (always visible when chat has messages) */}
        {messages.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { cmd: '/agir', sticky: true },
              { cmd: '/extrair', sticky: false },
              { cmd: '/historico', sticky: true },
              { cmd: '/rotinas', sticky: true },
              { cmd: '/traduzir-pagina', sticky: false }
            ].map((tool) => {
              const isActive = activeToolMode === tool.cmd
              return (
                <button
                  key={tool.cmd}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => handleSelectToolShortcut(tool.cmd, tool.sticky)}
                  className={`px-2.5 py-1 rounded-full border text-[0.7rem] font-mono shrink-0 transition-colors disabled:opacity-50 ${
                    isActive
                      ? 'bg-lunuba-ink text-lunuba-goldLight border-lunuba-ink font-semibold'
                      : 'bg-lunuba-goldSoft/60 border-lunuba-gold/40 hover:border-lunuba-gold text-[#7A5B08]'
                  }`}
                >
                  {tool.cmd}
                </button>
              )
            })}
            {skills.map((skill) => (
              <button
                key={skill.id}
                type="button"
                disabled={isStreaming}
                onClick={() => handleRunSkill(skill)}
                className="px-2.5 py-1 rounded-full bg-white/80 border border-lunuba-border/80 hover:border-lunuba-gold/60 text-[0.7rem] font-mono text-lunuba-ink shrink-0 transition-colors disabled:opacity-50"
                title={skill.description}
              >
                {skill.command}
              </button>
            ))}
          </div>
        )}

        {/* Active Sticky Tool Mode Indicator */}
        {activeToolMode && (
          <div className="flex items-center justify-between px-2.5 py-1 rounded-xl bg-lunuba-ink text-lunuba-bg text-[0.68rem]">
            <span>
              Modo ativo: <strong className="font-mono text-lunuba-goldLight">{activeToolMode}</strong>{' '}
              — suas mensagens usarão esta ferramenta até você trocar
            </span>
            <button
              type="button"
              onClick={() => setActiveToolMode(null)}
              className="p-0.5 rounded hover:bg-white/15 text-lunuba-bg/80"
              title="Sair do modo"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Context Chips near Composer */}
        <div className="flex items-center justify-between gap-1.5 px-0.5">
          <button
            type="button"
            onClick={() => setIncludeActiveTab(!includeActiveTab)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.68rem] font-medium border transition-colors max-w-[13.5rem] ${
              includeActiveTab
                ? 'bg-lunuba-goldSoft/90 border-lunuba-gold/35 text-[#7A5B08]'
                : 'bg-white/80 border-lunuba-border text-lunuba-muted hover:text-lunuba-ink'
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
                ? activeTab?.title || 'Aba ativa'
                : 'Leitura pausada'}
            </span>
          </button>

          {otherTabs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTabPicker((v) => !v)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[0.68rem] font-medium border transition-colors shrink-0 ${
                showTabPicker || extraContextTabIds.length > 0
                  ? 'bg-lunuba-ink text-white border-lunuba-ink'
                  : 'bg-white/80 text-lunuba-muted border-lunuba-border hover:text-lunuba-ink'
              }`}
              title="Anexar outras abas abertas (@Abas)"
            >
              <AtSign className="w-3 h-3" />
              <span>Abas{extraContextTabIds.length > 0 ? ` (${extraContextTabIds.length})` : ''}</span>
            </button>
          )}
        </div>

        {/* Floating Pill Prompt Composer */}
        <form onSubmit={handleSubmit}>
          <div className="flex items-end gap-2 bg-white border border-lunuba-border focus-within:border-lunuba-gold/80 focus-within:ring-2 focus-within:ring-lunuba-gold/15 rounded-[24px] pl-4 pr-1.5 py-1.5 shadow-[0_6px_22px_rgba(28,27,24,0.06)] transition-all">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onFocus={() => setIsInputFocused(true)}
              onBlur={() => setIsInputFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void handleSubmit()
                }
              }}
              placeholder="Ex: Resuma esta página ou peça algo..."
              className="flex-1 resize-none bg-transparent text-xs text-lunuba-ink placeholder:text-lunuba-muted/65 outline-none select-text py-1.5 leading-relaxed max-h-28"
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all shrink-0 ${
                input.trim() && !isStreaming
                  ? 'bg-lunuba-gold text-white hover:bg-[#c59615] shadow-sm'
                  : 'bg-lunuba-surface text-lunuba-muted/60 cursor-not-allowed'
              }`}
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
      </div>
    </aside>
  )
}
