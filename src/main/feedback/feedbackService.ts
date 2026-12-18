import { app, net } from 'electron'
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FeedbackPayload, FeedbackResponse } from '@shared/types'

/**
 * URL do Webhook / Formspree para receber sugestões e feedbacks do Lumina.
 * Cole aqui a URL (ex: https://formspree.io/f/xxxxxxx ou webhook do Discord/n8n/Make).
 */
export const FEEDBACK_WEBHOOK_URL = ''

export async function sendFeedback(payload: FeedbackPayload): Promise<FeedbackResponse> {
  const enriched = {
    ...payload,
    source: 'lumina-browser',
    appVersion: app.getVersion(),
    platform: process.platform,
    createdAt: new Date().toISOString()
  }

  const endpoint = FEEDBACK_WEBHOOK_URL.trim()
  if (!endpoint) {
    // Enquanto a URL não for configurada, registra localmente para não perder nenhuma sugestão
    const logPath = join(app.getPath('userData'), 'feedback-suggestions.jsonl')
    appendFileSync(logPath, `${JSON.stringify(enriched)}\n`, 'utf-8')
    return {
      ok: true,
      mode: 'local',
      message: 'Sugestão registrada localmente! Assim que o webhook for conectado, será enviada.'
    }
  }

  const res = await net.fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(enriched)
  })

  if (!res.ok) {
    throw new Error(`Falha ao enviar sugestão (HTTP ${res.status})`)
  }

  return {
    ok: true,
    mode: 'remote',
    message: 'Sugestão enviada com sucesso! Obrigado por ajudar a melhorar o Lumina.'
  }
}
