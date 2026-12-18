import { GoogleGenAI } from '@google/genai'
import { net } from 'electron'
import type { RoutineItem } from '@shared/types'
import type { StorageService } from '../storage/store'
import { isDomainBlocked } from '../tabs/contextExtractor'

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 6000)
}

export async function runRoutine(
  routineId: string,
  storage: StorageService
): Promise<RoutineItem> {
  const routine = storage.getRoutines().find((r) => r.id === routineId)
  if (!routine) throw new Error('Rotina não encontrada.')

  const apiKey = storage.getGeminiApiKey()
  if (!apiKey) {
    throw new Error('Configure sua chave da API Gemini nas Configurações para executar rotinas.')
  }

  const settings = storage.getSettings()
  const fetchedPages: Array<{ url: string; content: string }> = []

  for (const rawUrl of routine.urls.slice(0, 5)) {
    const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    if (isDomainBlocked(url, settings.blockedDomains)) {
      fetchedPages.push({ url, content: '[Domínio bloqueado pela política de privacidade]' })
      continue
    }
    try {
      const res = await net.fetch(url, { method: 'GET' })
      if (!res.ok) {
        fetchedPages.push({ url, content: `[Erro HTTP ${res.status} ao acessar URL]` })
      } else {
        const html = await res.text()
        fetchedPages.push({ url, content: stripHtmlToText(html) })
      }
    } catch (err) {
      fetchedPages.push({
        url,
        content: `[Falha ao acessar URL: ${err instanceof Error ? err.message : String(err)}]`
      })
    }
  }

  const ai = new GoogleGenAI({ apiKey })
  const prompt = [
    `Você está executando a rotina "${routine.name}" do navegador Lumina.`,
    `Instrução do usuário: ${routine.prompt}`,
    'Conteúdo coletado das páginas:',
    ...fetchedPages.map((p, i) => `--- Página ${i + 1}: ${p.url} ---\n${p.content}`)
  ].join('\n\n')

  const response = await ai.models.generateContent({
    model: settings.geminiModel || 'gemini-3.5-flash-lite',
    contents: prompt
  })

  const updated: RoutineItem = {
    ...routine,
    lastRunAt: Date.now(),
    lastOutput: (response.text || '').trim() || 'Sem resposta gerada.'
  }

  storage.saveRoutine(updated)
  return updated
}
