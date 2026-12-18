import React, { useEffect, useState } from 'react'
import { Check, Copy, Download, FileCode2, Loader2, RefreshCw, X } from 'lucide-react'
import { LUMINA_BOOKMARKS_URL, type ExtractedPageData } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

export const PageExtractorModal: React.FC = () => {
  const { tabs, activeTabId, setExtractorModalOpen } = useBrowserStore()
  const activeTab = tabs.find((t) => t.id === activeTabId)
  const isWebTab = Boolean(activeTab && activeTab.url !== LUMINA_BOOKMARKS_URL)

  const [format, setFormat] = useState<'markdown' | 'json'>('markdown')
  const [data, setData] = useState<ExtractedPageData | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const loadExtraction = async (): Promise<void> => {
    if (!activeTab || !isWebTab) return
    setIsLoading(true)
    setError('')
    try {
      const res = await window.lunuba.tabs.extractStructured(activeTab.id)
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível extrair esta página.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadExtraction()
  }, [activeTabId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setExtractorModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setExtractorModalOpen])

  const outputText = data
    ? format === 'markdown'
      ? data.markdown
      : JSON.stringify(data.json, null, 2)
    : ''

  const handleCopy = async (): Promise<void> => {
    if (!outputText) return
    await navigator.clipboard.writeText(outputText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const handleDownload = (): void => {
    if (!outputText || !data) return
    const ext = format === 'markdown' ? 'md' : 'json'
    const mime = format === 'markdown' ? 'text/markdown;charset=utf-8' : 'application/json;charset=utf-8'
    const safeTitle = (data.title || 'pagina')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48)
    const blob = new Blob([outputText], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${safeTitle || 'lumina-extract'}.${ext}`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      onClick={() => setExtractorModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-start justify-center pt-12 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-lunuba-goldSoft border border-lunuba-gold/40 flex items-center justify-center text-[#9A740E] shrink-0">
              <FileCode2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink truncate">
                Extrator para IA &amp; Agentes
              </h3>
              <p className="text-[0.68rem] text-lunuba-muted truncate">
                Converte a página atual em Markdown limpo ou JSON estruturado
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadExtraction()}
              disabled={isLoading || !isWebTab}
              className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink disabled:opacity-40"
              title="Reextrair página"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setExtractorModalOpen(false)}
              className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Format & Actions Bar */}
        <div className="px-5 py-2.5 bg-lunuba-surface/60 border-b border-lunuba-border flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex p-0.5 rounded-xl bg-lunuba-surface border border-lunuba-border">
            <button
              type="button"
              onClick={() => setFormat('markdown')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                format === 'markdown'
                  ? 'bg-white text-lunuba-ink shadow-sm'
                  : 'text-lunuba-muted hover:text-lunuba-ink'
              }`}
            >
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() => setFormat('json')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                format === 'json'
                  ? 'bg-white text-lunuba-ink shadow-sm'
                  : 'text-lunuba-muted hover:text-lunuba-ink'
              }`}
            >
              JSON (.json)
            </button>
          </div>

          {data && (
            <span className="text-[0.68rem] text-lunuba-muted">
              {data.wordCount} palavras • {data.json.links.length} links • {data.json.tables.length}{' '}
              tabelas
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!outputText}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-lunuba-border hover:border-lunuba-gold text-lunuba-ink disabled:opacity-40 flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!outputText}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-lunuba-ink text-lunuba-bg hover:bg-[#2E2C27] disabled:opacity-40 flex items-center gap-1"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-lunuba-goldLight" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Content Preview */}
        <div className="p-4 flex-1 overflow-y-auto bg-white">
          {!isWebTab ? (
            <p className="text-xs text-lunuba-muted text-center py-10">
              Abra uma página web para extrair o conteúdo em Markdown ou JSON.
            </p>
          ) : isLoading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-lunuba-muted">
              <Loader2 className="w-4 h-4 animate-spin text-lunuba-gold" />
              <span>Extraindo estrutura da página...</span>
            </div>
          ) : error ? (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          ) : (
            <pre className="text-[0.72rem] leading-relaxed font-mono text-lunuba-ink whitespace-pre-wrap break-words select-text">
              {outputText}
            </pre>
          )}
        </div>
      </div>
    </div>
  )
}
