import React, { useEffect, useState } from 'react'
import { Bot, CheckCircle2, Loader2, Play, ShieldCheck, X } from 'lucide-react'
import { LUMINA_BOOKMARKS_URL, type AgentExecResult, type AgentPlan } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

export const AgentActionModal: React.FC = () => {
  const { tabs, activeTabId, setAgentModalOpen } = useBrowserStore()
  const activeTab = tabs.find((t) => t.id === activeTabId)
  const isWebTab = Boolean(activeTab && activeTab.url !== LUMINA_BOOKMARKS_URL)

  const [goal, setGoal] = useState('')
  const [plan, setPlan] = useState<AgentPlan | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [isPlanning, setIsPlanning] = useState(false)
  const [isExecuting, setIsExecuting] = useState(false)
  const [result, setResult] = useState<AgentExecResult | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setAgentModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setAgentModalOpen])

  const handlePlan = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!activeTab || !isWebTab || !goal.trim()) return
    setIsPlanning(true)
    setError('')
    setPlan(null)
    setResult(null)
    try {
      const nextPlan = await window.lunuba.agent.plan(activeTab.id, goal.trim())
      setPlan(nextPlan)
      setSelectedIds(new Set(nextPlan.steps.map((s) => s.id)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao planejar ações.')
    } finally {
      setIsPlanning(false)
    }
  }

  const toggleStep = (id: string): void => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  const handleExecute = async (): Promise<void> => {
    if (!activeTab || !plan) return
    const approved = plan.steps.filter((s) => selectedIds.has(s.id))
    if (approved.length === 0) return
    setIsExecuting(true)
    setError('')
    try {
      const res = await window.lunuba.agent.execute(activeTab.id, approved)
      setResult(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar ações.')
    } finally {
      setIsExecuting(false)
    }
  }

  return (
    <div
      onClick={() => setAgentModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-start justify-center pt-12 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-lunuba-goldSoft border border-lunuba-gold/40 flex items-center justify-center text-[#9A740E]">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink">
                Agente Executor na Aba
              </h3>
              <p className="text-[0.68rem] text-lunuba-muted">
                Planeja ações na página atual e só executa após sua aprovação
              </p>
            </div>
          </div>
          <button
            onClick={() => setAgentModalOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!isWebTab ? (
            <p className="text-xs text-lunuba-muted text-center py-6">
              Abra uma página web para usar o Agente Executor.
            </p>
          ) : (
            <>
              <form onSubmit={(e) => void handlePlan(e)} className="space-y-2.5">
                <label className="text-xs font-semibold text-lunuba-ink">
                  O que o agente deve fazer nesta página?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="Ex.: Preencha a busca com React 19 ou extraia o texto principal"
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs text-lunuba-ink select-text"
                  />
                  <button
                    type="submit"
                    disabled={isPlanning || !goal.trim()}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-lunuba-ink text-lunuba-bg disabled:opacity-40 flex items-center gap-1.5 shrink-0"
                  >
                    {isPlanning && <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-goldLight" />}
                    <span>Planejar</span>
                  </button>
                </div>
              </form>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              {plan && (
                <div className="space-y-3 p-3.5 rounded-xl bg-white border border-lunuba-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-lunuba-ink flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-lunuba-gold" />
                      <span>Plano proposto (aprove as etapas)</span>
                    </span>
                    <span className="text-[0.68rem] text-lunuba-muted">
                      {selectedIds.size}/{plan.steps.length} selecionadas
                    </span>
                  </div>
                  <p className="text-xs text-lunuba-muted">{plan.summary}</p>

                  <div className="space-y-1.5">
                    {plan.steps.map((step, idx) => (
                      <label
                        key={step.id}
                        className="flex items-start gap-2 p-2 rounded-lg bg-lunuba-surface/60 border border-lunuba-border/60 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.has(step.id)}
                          onChange={() => toggleStep(step.id)}
                          className="mt-0.5 accent-[#D8A71C]"
                        />
                        <div className="min-w-0">
                          <span className="font-semibold text-lunuba-ink">
                            {idx + 1}. [{step.action}]
                          </span>{' '}
                          <span className="text-lunuba-ink">{step.description}</span>
                        </div>
                      </label>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isExecuting || selectedIds.size === 0}
                      onClick={() => void handleExecute()}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-lunuba-gold text-lunuba-ink hover:brightness-95 disabled:opacity-40 flex items-center gap-1.5"
                    >
                      {isExecuting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Aprovar e Executar</span>
                    </button>
                  </div>
                </div>
              )}

              {result && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-xs text-emerald-900">
                  <div className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Execução concluída</span>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-[0.72rem]">
                    {result.logs.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                  {result.extractedText && (
                    <pre className="p-2.5 rounded-lg bg-white border border-emerald-200 text-[0.7rem] whitespace-pre-wrap max-h-40 overflow-y-auto select-text">
                      {result.extractedText}
                    </pre>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
