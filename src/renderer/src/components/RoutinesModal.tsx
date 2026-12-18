import React, { useEffect, useState } from 'react'
import { CalendarClock, Loader2, Play, Plus, Trash2, X } from 'lucide-react'
import type { RoutineItem } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

export const RoutinesModal: React.FC = () => {
  const { activeProfileId, setRoutinesModalOpen } = useBrowserStore()
  const [routines, setRoutines] = useState<RoutineItem[]>([])
  const [name, setName] = useState('')
  const [urlsText, setUrlsText] = useState('')
  const [prompt, setPrompt] = useState('Resuma as principais novidades e mudanças dessas páginas.')
  const [runningId, setRunningId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void window.lunuba.routines.list().then(setRoutines)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setRoutinesModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setRoutinesModalOpen])

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const urls = urlsText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean)
    if (!name.trim() || urls.length === 0 || !prompt.trim()) return

    const item: RoutineItem = {
      id: `routine_${Date.now()}`,
      name: name.trim(),
      urls,
      prompt: prompt.trim(),
      profileId: activeProfileId
    }
    const updated = await window.lunuba.routines.save(item)
    setRoutines(updated)
    setName('')
    setUrlsText('')
  }

  const handleRun = async (id: string): Promise<void> => {
    setRunningId(id)
    setError('')
    try {
      const updatedItem = await window.lunuba.routines.run(id)
      setRoutines((prev) => prev.map((r) => (r.id === id ? updatedItem : r)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar rotina.')
    } finally {
      setRunningId(null)
    }
  }

  const handleDelete = async (id: string): Promise<void> => {
    const updated = await window.lunuba.routines.delete(id)
    setRoutines(updated)
  }

  return (
    <div
      onClick={() => setRoutinesModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-start justify-center pt-10 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[84vh]"
      >
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-lunuba-goldSoft border border-lunuba-gold/40 flex items-center justify-center text-[#9A740E]">
              <CalendarClock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink">
                Rotinas &amp; Monitoramento
              </h3>
              <p className="text-[0.68rem] text-lunuba-muted">
                Analise múltiplos sites em 1 clique e gere um briefing com IA
              </p>
            </div>
          </div>
          <button
            onClick={() => setRoutinesModalOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="p-4 rounded-xl bg-white border border-lunuba-border space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-lunuba-ink">Nome da rotina</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Briefing Matinal"
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-lunuba-bg border border-lunuba-border text-xs text-lunuba-ink select-text"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-lunuba-ink">Instrução para a IA</label>
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-lunuba-bg border border-lunuba-border text-xs text-lunuba-ink select-text"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-lunuba-ink">
                URLs monitoradas (uma por linha, até 5)
              </label>
              <textarea
                rows={2}
                value={urlsText}
                onChange={(e) => setUrlsText(e.target.value)}
                placeholder="https://news.ycombinator.com&#10;https://github.com/trending"
                className="mt-1 w-full px-3 py-2 rounded-xl bg-lunuba-bg border border-lunuba-border text-xs font-mono text-lunuba-ink resize-none select-text"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!name.trim() || !urlsText.trim()}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-lunuba-ink text-lunuba-bg disabled:opacity-40 flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-lunuba-goldLight" />
                <span>Salvar rotina</span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="space-y-3">
            {routines.length === 0 ? (
              <p className="text-xs text-lunuba-muted text-center py-6">
                Nenhuma rotina criada ainda.
              </p>
            ) : (
              routines.map((r) => (
                <div
                  key={r.id}
                  className="p-4 rounded-xl bg-white border border-lunuba-border space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold text-lunuba-ink">{r.name}</h4>
                      <p className="text-[0.68rem] text-lunuba-muted">
                        {r.urls.length} URL(s){' '}
                        {r.lastRunAt &&
                          `• Última execução: ${new Date(r.lastRunAt).toLocaleString('pt-BR')}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={runningId === r.id}
                        onClick={() => void handleRun(r.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-lunuba-gold text-lunuba-ink disabled:opacity-50 flex items-center gap-1"
                      >
                        {runningId === r.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        <span>Executar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(r.id)}
                        className="p-1.5 rounded-lg text-lunuba-muted hover:text-rose-600 hover:bg-rose-50"
                        title="Remover rotina"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {r.lastOutput && (
                    <div className="p-3 rounded-lg bg-lunuba-surface/60 border border-lunuba-border text-xs text-lunuba-ink whitespace-pre-wrap max-h-48 overflow-y-auto select-text">
                      {r.lastOutput}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
