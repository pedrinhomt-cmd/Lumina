import React, { useEffect, useState } from 'react'
import { ExternalLink, History, Loader2, Search, Sparkles, X } from 'lucide-react'
import type { HistorySearchResult } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

export const HistorySearchModal: React.FC = () => {
  const { setHistoryModalOpen } = useBrowserStore()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<HistorySearchResult>({ entries: [], usedAi: false })
  const [isSearching, setIsSearching] = useState(false)

  const runSearch = async (q: string, useAi: boolean): Promise<void> => {
    setIsSearching(true)
    try {
      const res = await window.lunuba.history.search(q, useAi)
      setResult(res)
    } finally {
      setIsSearching(false)
    }
  }

  useEffect(() => {
    void runSearch('', false)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setHistoryModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setHistoryModalOpen])

  const handleOpenUrl = async (url: string): Promise<void> => {
    setHistoryModalOpen(false)
    await window.lunuba.tabs.create(url)
  }

  return (
    <div
      onClick={() => setHistoryModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-start justify-center pt-12 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
      >
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-lunuba-goldSoft border border-lunuba-gold/40 flex items-center justify-center text-[#9A740E]">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink">
                Busca Semântica no Histórico
              </h3>
              <p className="text-[0.68rem] text-lunuba-muted">
                Encontre sites pelo assunto mesmo sem lembrar a URL exata
              </p>
            </div>
          </div>
          <button
            onClick={() => setHistoryModalOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void runSearch(query, true)
          }}
          className="px-5 py-3 border-b border-lunuba-border bg-lunuba-surface/50 flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-lunuba-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                void runSearch(e.target.value, false)
              }}
              placeholder="Ex.: aquele site de hospedagem ou documentação que abri..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs text-lunuba-ink select-text"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || !query.trim()}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-lunuba-ink text-lunuba-bg disabled:opacity-40 flex items-center gap-1.5 shrink-0"
          >
            {isSearching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-goldLight" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-lunuba-goldLight" />
            )}
            <span>Buscar com IA</span>
          </button>
        </form>

        <div className="p-4 flex-1 overflow-y-auto space-y-2">
          {result.aiSummary && (
            <div className="p-3 rounded-xl bg-lunuba-goldSoft/60 border border-lunuba-gold/40 text-xs text-lunuba-ink">
              {result.aiSummary}
            </div>
          )}

          {result.entries.length === 0 ? (
            <p className="text-xs text-lunuba-muted text-center py-10">
              Nenhuma página encontrada no histórico.
            </p>
          ) : (
            result.entries.map((entry, idx) => (
              <button
                key={`${entry.url}-${idx}`}
                type="button"
                onClick={() => void handleOpenUrl(entry.url)}
                className="w-full text-left p-3 rounded-xl bg-white border border-lunuba-border hover:border-lunuba-gold transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-lunuba-ink truncate">
                    {entry.title || entry.url}
                  </p>
                  <p className="text-[0.68rem] text-lunuba-muted truncate">{entry.url}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[0.65rem] text-lunuba-muted">
                  <span>{new Date(entry.visitedAt).toLocaleDateString('pt-BR')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
