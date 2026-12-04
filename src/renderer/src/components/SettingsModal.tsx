import React, { useState } from 'react'
import { ArrowDownToLine, Check, KeyRound, Loader2, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { useBrowserStore } from '../store/useBrowserStore'

const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Rápido e Recomendado)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { id: 'gemini-pro-latest', label: 'Gemini Pro (Análise Profunda)' }
]

export const SettingsModal: React.FC = () => {
  const { settings, updateStatus, setSettings, setUpdateStatus, setSettingsOpen } = useBrowserStore()

  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(settings?.geminiModel ?? 'gemini-3.5-flash-lite')
  const [blockedText, setBlockedText] = useState((settings?.blockedDomains ?? []).join('\n'))
  const [savedFeedback, setSavedFeedback] = useState(false)

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()

    if (apiKey.trim()) {
      await window.lunuba.settings.saveApiKey(apiKey.trim())
    }

    const blockedDomains = blockedText
      .split('\n')
      .map((d) => d.trim())
      .filter(Boolean)

    const updated = await window.lunuba.settings.update({
      geminiModel: model,
      blockedDomains
    })

    setSettings(updated)
    setApiKey('')
    setSavedFeedback(true)
    setTimeout(() => {
      setSavedFeedback(false)
      setSettingsOpen(false)
    }, 650)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-lunuba-border flex items-center justify-between">
          <div>
            <h2 className="font-serif text-base font-semibold text-lunuba-ink">
              Configurações do Lumina
            </h2>
            <p className="text-xs text-lunuba-muted">
              Integração com Gemini e regras de privacidade
            </p>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 flex flex-col gap-4 select-text">
          {/* API Key */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-lunuba-ink mb-1.5">
              <KeyRound className="w-3.5 h-3.5 text-lunuba-gold" />
              Chave da API do Google Gemini
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                settings?.hasApiKey
                  ? '•••••••••••••••••••• (salva com criptografia do Windows)'
                  : 'Cole sua API Key (AIza... ou AQ....)'
              }
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs"
            />
            <p className="text-[11px] text-lunuba-muted mt-1">
              Armazenada localmente com criptografia nativa do Windows (DPAPI).
            </p>
          </div>

          {/* Model */}
          <div>
            <label className="block text-xs font-semibold text-lunuba-ink mb-1.5">
              Modelo padrão
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Privacy Blocked Domains */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-lunuba-ink mb-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-lunuba-gold" />
              Domínios bloqueados para leitura da IA (um por linha)
            </label>
            <textarea
              rows={4}
              value={blockedText}
              onChange={(e) => setBlockedText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs font-mono"
            />
          </div>

          {/* App Updates */}
          <div className="p-3 rounded-xl bg-white border border-lunuba-border flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-lunuba-ink">
                  Lumina v{updateStatus?.currentVersion ?? '0.1.0'}
                </span>
                {updateStatus?.state === 'up-to-date' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                    Atualizado
                  </span>
                )}
              </div>
              <p className="text-[11px] text-lunuba-muted truncate mt-0.5">
                {updateStatus?.state === 'checking' && 'Procurando novas versões no GitHub...'}
                {updateStatus?.state === 'downloading' &&
                  `Baixando v${updateStatus.version ?? ''} (${updateStatus.percent ?? 0}%)...`}
                {updateStatus?.state === 'downloaded' &&
                  `Nova versão v${updateStatus.version ?? ''} pronta para instalar.`}
                {updateStatus?.state === 'up-to-date' && 'Você já está na versão mais recente.'}
                {updateStatus?.state === 'idle' && 'Atualizações automáticas via GitHub Releases.'}
                {updateStatus?.state === 'unsupported' &&
                  'Modo portátil/dev — instale pelo Setup para atualizar online.'}
                {updateStatus?.state === 'error' && `Erro ao verificar: ${updateStatus.error ?? 'falha de rede'}`}
              </p>
            </div>

            {updateStatus?.state === 'downloaded' ? (
              <button
                type="button"
                onClick={() => void window.lunuba.updates.install()}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 flex items-center gap-1.5 shrink-0"
              >
                <ArrowDownToLine className="w-3.5 h-3.5" />
                Reiniciar
              </button>
            ) : (
              updateStatus?.state !== 'unsupported' && (
                <button
                  type="button"
                  disabled={updateStatus?.state === 'checking' || updateStatus?.state === 'downloading'}
                  onClick={async () => {
                    const next = await window.lunuba.updates.check()
                    setUpdateStatus(next)
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-lunuba-surface hover:bg-lunuba-surfaceHover text-lunuba-ink disabled:opacity-50 flex items-center gap-1.5 shrink-0 border border-lunuba-border"
                >
                  {updateStatus?.state === 'checking' || updateStatus?.state === 'downloading' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Verificar
                </button>
              )
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-lunuba-border">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-lunuba-muted hover:bg-lunuba-surface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-medium bg-lunuba-ink text-lunuba-bg hover:bg-black flex items-center gap-1.5"
            >
              {savedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-lunuba-goldLight" />
                  Salvo!
                </>
              ) : (
                'Salvar configurações'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
