import React, { useEffect, useState } from 'react'
import { ArrowDownToLine, Check, Copy, KeyRound, Languages, Loader2, Monitor, Plug, RefreshCw, ShieldAlert, X } from 'lucide-react'
import type { UiScaleOption } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Rápido e Recomendado)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { id: 'gemini-pro-latest', label: 'Gemini Pro (Análise Profunda)' }
]

const UI_SCALE_OPTIONS: { value: UiScaleOption; label: string }[] = [
  { value: 'auto', label: 'Automático — Responsivo (+25% em monitores grandes)' },
  { value: 100, label: 'Compacto (100% — telas menores / tablets)' },
  { value: 115, label: 'Confortável (+15% — notebooks)' },
  { value: 125, label: 'Grande (+25% — monitores Full HD / grandes)' },
  { value: 135, label: 'Extra Grande (+35% — monitores 2K / 4K)' }
]

export const SettingsModal: React.FC = () => {
  const { settings, updateStatus, setSettings, setUpdateStatus, setSettingsOpen } = useBrowserStore()

  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(settings?.geminiModel ?? 'gemini-3.5-flash-lite')
  const [uiScale, setUiScale] = useState<UiScaleOption>(settings?.uiScale ?? 'auto')
  const [autoTranslateToPt, setAutoTranslateToPt] = useState<boolean>(
    Boolean(settings?.autoTranslateToPt)
  )
  const [localBridgeEnabled, setLocalBridgeEnabled] = useState<boolean>(
    Boolean(settings?.localBridgeEnabled)
  )
  const [bridgeInfo, setBridgeInfo] = useState<{ running: boolean; port: number; token: string; url: string } | null>(null)
  const [tokenCopied, setTokenCopied] = useState(false)
  const [blockedText, setBlockedText] = useState((settings?.blockedDomains ?? []).join('\n'))
  const [savedFeedback, setSavedFeedback] = useState(false)

  useEffect(() => {
    void window.lunuba.bridge.getStatus().then(setBridgeInfo)
  }, [])

  const handleScaleChange = async (rawValue: string): Promise<void> => {
    const nextScale: UiScaleOption =
      rawValue === 'auto' ? 'auto' : (Number(rawValue) as UiScaleOption)
    setUiScale(nextScale)
    const updated = await window.lunuba.settings.update({ uiScale: nextScale })
    setSettings(updated)
  }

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
      uiScale,
      autoTranslateToPt,
      localBridgeEnabled,
      blockedDomains
    })
    void window.lunuba.bridge.getStatus().then(setBridgeInfo)

    setSettings(updated)
    setApiKey('')
    setSavedFeedback(true)
    setTimeout(() => {
      setSavedFeedback(false)
      setSettingsOpen(false)
    }, 650)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-serif text-base font-semibold text-lunuba-ink">
              Configurações do Lumina
            </h2>
            <p className="text-xs text-lunuba-muted">
              Aparência, integração com Gemini e privacidade
            </p>
          </div>
          <button
            onClick={() => setSettingsOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 flex flex-col gap-4 select-text overflow-y-auto">
          {/* UI Scale / Responsiveness */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-lunuba-ink mb-1.5">
              <Monitor className="w-3.5 h-3.5 text-lunuba-gold" />
              Tamanho dos elementos (Escala da interface)
            </label>
            <select
              value={String(uiScale)}
              onChange={(e) => void handleScaleChange(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs"
            >
              {UI_SCALE_OPTIONS.map((opt) => (
                <option key={String(opt.value)} value={String(opt.value)}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[0.7rem] text-lunuba-muted mt-1">
              No modo Automático, monitores grandes usam +25%, notebooks +12% e tablets escala compacta.
            </p>
          </div>

          {/* Native Auto-Translate */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-lunuba-border cursor-pointer hover:border-lunuba-gold/70 transition-colors">
            <input
              type="checkbox"
              checked={autoTranslateToPt}
              onChange={(e) => setAutoTranslateToPt(e.target.checked)}
              className="mt-0.5 accent-[#D8A71C] rounded"
            />
            <div>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-lunuba-ink">
                <Languages className="w-3.5 h-3.5 text-lunuba-gold" />
                Traduzir páginas para Português automaticamente
              </span>
              <p className="text-[0.7rem] text-lunuba-muted mt-0.5">
                Traduz sites em inglês e outros idiomas assim que abrem (gratuito e sem gastar API).
              </p>
            </div>
          </label>

          {/* Local Bridge for External Agents / MCP */}
          <div className="p-3 rounded-xl bg-white border border-lunuba-border space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={localBridgeEnabled}
                onChange={(e) => setLocalBridgeEnabled(e.target.checked)}
                className="mt-0.5 accent-[#D8A71C] rounded"
              />
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-lunuba-ink">
                  <Plug className="w-3.5 h-3.5 text-lunuba-gold" />
                  Ponte Local para Agentes Externos (API / MCP)
                </span>
                <p className="text-[0.7rem] text-lunuba-muted mt-0.5">
                  Permite que agentes locais (127.0.0.1) abram abas, leiam páginas e extraiam Markdown/JSON via Bearer Token.
                </p>
              </div>
            </label>
            {bridgeInfo && (
              <div className="pl-6 flex flex-wrap items-center justify-between gap-2 text-[0.68rem] text-lunuba-muted">
                <span>
                  {bridgeInfo.running ? '🟢 Ativo em ' : '⚪ '}
                  <code className="text-lunuba-ink">{bridgeInfo.url}</code>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(bridgeInfo.token)
                    setTokenCopied(true)
                    setTimeout(() => setTokenCopied(false), 1500)
                  }}
                  className="px-2 py-1 rounded-md bg-lunuba-surface border border-lunuba-border text-lunuba-ink hover:border-lunuba-gold flex items-center gap-1"
                >
                  {tokenCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{tokenCopied ? 'Token copiado!' : 'Copiar Token'}</span>
                </button>
              </div>
            )}
          </div>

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
            <p className="text-[0.7rem] text-lunuba-muted mt-1">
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
              rows={3}
              value={blockedText}
              onChange={(e) => setBlockedText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs font-mono"
            />
          </div>

          {/* App Updates */}
          <div className="p-3 rounded-xl bg-white border border-lunuba-border flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-lunuba-ink">
                  Lumina v{updateStatus?.currentVersion ?? '0.1.0'}
                </span>
                {updateStatus?.state === 'up-to-date' && (
                  <span className="text-[0.65rem] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                    Atualizado
                  </span>
                )}
              </div>
              <p className="text-[0.7rem] text-lunuba-muted truncate mt-0.5">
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

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-lunuba-border shrink-0">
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
