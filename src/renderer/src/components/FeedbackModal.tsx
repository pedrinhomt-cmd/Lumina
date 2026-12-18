import React, { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, MessageSquarePlus, Send, X } from 'lucide-react'
import type { FeedbackType } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

const TYPE_OPTIONS: Array<{ value: FeedbackType; label: string }> = [
  { value: 'feature', label: 'Nova função' },
  { value: 'improvement', label: 'Melhoria' },
  { value: 'feedback', label: 'Feedback / Bug' }
]

const AREA_OPTIONS = [
  'Geral',
  'IA / Painel Lateral',
  'Tradutor (Alt+T)',
  'Favorito by BookmarkPro',
  'Abas / Interface'
]

export const FeedbackModal: React.FC = () => {
  const { setFeedbackModalOpen } = useBrowserStore()
  const [type, setType] = useState<FeedbackType>('feature')
  const [area, setArea] = useState<string>('Geral')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [successMsg, setSuccessMsg] = useState('')

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setFeedbackModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setFeedbackModalOpen])

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!message.trim()) {
      setErrorMsg('Escreva sua sugestão ou feedback antes de enviar.')
      return
    }
    setErrorMsg('')
    setIsSending(true)
    try {
      const res = await window.lunuba.feedback.send({
        type,
        area,
        message: message.trim(),
        email: email.trim() || undefined
      })
      setSuccessMsg(res.message)
      setMessage('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar sugestão.')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <div
      onClick={() => setFeedbackModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-sm flex items-start justify-center pt-16 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-lunuba-goldSoft border border-lunuba-gold/40 flex items-center justify-center text-[#9A740E]">
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink">
                Sugestões & Feedback
              </h3>
              <p className="text-[0.68rem] text-lunuba-muted">
                Sugira novas funções ou melhorias para o Lumina
              </p>
            </div>
          </div>

          <button
            onClick={() => setFeedbackModalOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {successMsg ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Recebido!</span>
              </div>
              <p className="text-xs leading-relaxed">{successMsg}</p>
              <div className="pt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSuccessMsg('')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100/50"
                >
                  Enviar outra
                </button>
                <button
                  type="button"
                  onClick={() => setFeedbackModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-lunuba-ink text-lunuba-bg"
                >
                  Fechar
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Tipo */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-lunuba-ink">Tipo</label>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-lunuba-surface border border-lunuba-border">
                  {TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setType(opt.value)}
                      className={`py-1.5 px-2 rounded-lg text-[0.72rem] font-semibold transition-all ${
                        type === opt.value
                          ? 'bg-white text-lunuba-ink shadow-sm'
                          : 'text-lunuba-muted hover:text-lunuba-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ferramenta / Área */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-lunuba-ink">Ferramenta / Área</label>
                <select
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs text-lunuba-ink"
                >
                  {AREA_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Descrição */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-lunuba-ink">
                  Sua sugestão ou feedback
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Descreva a nova função que você gostaria de ver ou o que podemos melhorar..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs text-lunuba-ink resize-none select-text"
                />
              </div>

              {/* E-mail opcional */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-lunuba-ink">
                  E-mail <span className="font-normal text-lunuba-muted">(opcional)</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs text-lunuba-ink select-text"
                />
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                  {errorMsg}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setFeedbackModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-lunuba-muted hover:bg-lunuba-surface"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSending}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-lunuba-ink text-lunuba-bg hover:bg-[#2E2C27] disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-goldLight" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-lunuba-goldLight" />
                  )}
                  <span>Enviar sugestão</span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
