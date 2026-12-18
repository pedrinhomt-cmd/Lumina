import React, { useEffect, useState } from 'react'
import { Check, Copy, Languages, Loader2, RotateCw, Sparkles, X } from 'lucide-react'
import { LUMINA_BOOKMARKS_URL } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

const LANG_LABELS: Record<string, string> = {
  en: 'Inglês',
  es: 'Espanhol',
  fr: 'Francês',
  de: 'Alemão',
  it: 'Italiano',
  ja: 'Japonês',
  ko: 'Coreano',
  zh: 'Chinês',
  ru: 'Russo',
  nl: 'Holandês',
  pl: 'Polonês',
  ar: 'Árabe',
  tr: 'Turco',
  pt: 'Português'
}

export const TranslateModal: React.FC = () => {
  const { tabs, activeTabId, settings, setSettings, setTranslateModalOpen } = useBrowserStore()
  const activeTab = tabs.find((t) => t.id === activeTabId)
  const isWebTab = Boolean(activeTab && activeTab.url !== LUMINA_BOOKMARKS_URL)

  const [sourceText, setSourceText] = useState('')
  const [translatedText, setTranslatedText] = useState('')
  const [detectedTextLang, setDetectedTextLang] = useState('')
  const [isTranslatingBox, setIsTranslatingBox] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setTranslateModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setTranslateModalOpen])

  const detectedPageLangLabel = activeTab?.detectedLang
    ? LANG_LABELS[activeTab.detectedLang] || activeTab.detectedLang.toUpperCase()
    : 'Idioma original'

  const handleTranslatePage = async (): Promise<void> => {
    if (!activeTab || !isWebTab) return
    setTranslateModalOpen(false)
    await window.lunuba.tabs.translate(activeTab.id)
  }

  const handleRestoreOriginal = async (): Promise<void> => {
    if (!activeTab || !isWebTab) return
    setTranslateModalOpen(false)
    await window.lunuba.tabs.restoreOriginal(activeTab.id)
  }

  const handleToggleAutoTranslate = async (checked: boolean): Promise<void> => {
    const updated = await window.lunuba.settings.update({ autoTranslateToPt: checked })
    setSettings(updated)
    if (checked && activeTab && isWebTab && !activeTab.isTranslated && activeTab.detectedLang !== 'pt') {
      void window.lunuba.tabs.translate(activeTab.id)
    }
  }

  const handleTranslateCustomText = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!sourceText.trim()) return
    setIsTranslatingBox(true)
    try {
      const res = await window.lunuba.translator.translateText(sourceText)
      setTranslatedText(res.translatedText)
      setDetectedTextLang(LANG_LABELS[res.detectedLang] || res.detectedLang.toUpperCase())
    } finally {
      setIsTranslatingBox(false)
    }
  }

  const handleCopyResult = async (): Promise<void> => {
    if (!translatedText) return
    await navigator.clipboard.writeText(translatedText)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div
      onClick={() => setTranslateModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-lunuba-goldSoft border border-lunuba-gold/40 flex items-center justify-center text-[#9A740E]">
              <Languages className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink">
                Tradutor para Português
              </h3>
              <p className="text-[0.68rem] text-lunuba-muted">
                Tradução instantânea e gratuita • Atalho Alt+T
              </p>
            </div>
          </div>

          <button
            onClick={() => setTranslateModalOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
            aria-label="Fechar tradutor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Page Translation Controls */}
          {isWebTab && activeTab && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-lunuba-muted">Página atual:</span>
                <span className="font-medium text-lunuba-ink">
                  {detectedPageLangLabel} → Português (Brasil)
                </span>
              </div>

              {/* Chrome-style Segmented Language Switch */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-lunuba-surface border border-lunuba-border">
                <button
                  type="button"
                  onClick={() => void handleRestoreOriginal()}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                    !activeTab.isTranslated
                      ? 'bg-white text-lunuba-ink shadow-sm'
                      : 'text-lunuba-muted hover:text-lunuba-ink'
                  }`}
                >
                  {detectedPageLangLabel} (Original)
                </button>
                <button
                  type="button"
                  onClick={() => void handleTranslatePage()}
                  disabled={activeTab.isTranslating}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                    activeTab.isTranslated
                      ? 'bg-lunuba-ink text-lunuba-bg shadow-sm'
                      : 'text-lunuba-muted hover:text-lunuba-ink'
                  }`}
                >
                  {activeTab.isTranslating && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-goldLight" />
                  )}
                  <span>Português (Brasil)</span>
                </button>
              </div>

              {activeTab.isTranslated && (
                <button
                  type="button"
                  onClick={() => void handleTranslatePage()}
                  className="w-full py-1.5 px-3 rounded-xl bg-white border border-lunuba-border hover:border-lunuba-gold text-xs font-medium text-lunuba-ink flex items-center justify-center gap-1.5 transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5 text-lunuba-gold" />
                  <span>Traduzir novos textos carregados ao rolar</span>
                </button>
              )}

              {/* Auto-Translate Toggle */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-lunuba-border cursor-pointer hover:border-lunuba-gold/70 transition-colors">
                <input
                  type="checkbox"
                  checked={Boolean(settings?.autoTranslateToPt)}
                  onChange={(e) => void handleToggleAutoTranslate(e.target.checked)}
                  className="mt-0.5 accent-[#D8A71C] rounded"
                />
                <div>
                  <p className="text-xs font-semibold text-lunuba-ink">
                    Traduzir sempre páginas em outros idiomas
                  </p>
                  <p className="text-[0.68rem] text-lunuba-muted leading-relaxed">
                    Traduz automaticamente sites em inglês, espanhol e outros idiomas ao abrir.
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Quick Text Translator */}
          <form
            onSubmit={(e) => void handleTranslateCustomText(e)}
            className="pt-3 border-t border-lunuba-border space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-lunuba-ink flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-lunuba-gold" />
                <span>Traduzir texto ou frase avulsa</span>
              </label>
              {detectedTextLang && (
                <span className="text-[0.65rem] text-lunuba-muted">
                  Detectado: {detectedTextLang}
                </span>
              )}
            </div>

            <textarea
              rows={2}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Cole ou digite um texto em qualquer idioma para traduzir..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs text-lunuba-ink resize-none select-text"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!sourceText.trim() || isTranslatingBox}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-lunuba-ink text-lunuba-bg hover:bg-[#2E2C27] disabled:opacity-40 flex items-center gap-1.5 transition-all"
              >
                {isTranslatingBox ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-goldLight" />
                ) : (
                  <Languages className="w-3.5 h-3.5 text-lunuba-goldLight" />
                )}
                <span>Traduzir para Português</span>
              </button>
            </div>

            {translatedText && (
              <div className="p-3 rounded-xl bg-lunuba-goldSoft/60 border border-lunuba-gold/40 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[0.68rem] font-semibold text-[#9A740E]">
                    Tradução em Português:
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyResult()}
                    className="text-[0.68rem] font-semibold text-lunuba-ink hover:text-[#9A740E] flex items-center gap-1"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs text-lunuba-ink whitespace-pre-wrap select-text leading-relaxed">
                  {translatedText}
                </p>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
