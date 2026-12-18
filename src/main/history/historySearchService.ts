import { GoogleGenAI } from '@google/genai'
import type { HistoryEntry, HistorySearchResult } from '@shared/types'
import type { StorageService } from '../storage/store'

function deduplicateHistory(entries: HistoryEntry[]): HistoryEntry[] {
  const seen = new Set<string>()
  const unique: HistoryEntry[] = []
  for (const e of entries) {
    if (!seen.has(e.url)) {
      seen.add(e.url)
      unique.push(e)
    }
  }
  return unique
}

export async function searchHistorySemantic(
  query: string,
  useAi: boolean,
  storage: StorageService
): Promise<HistorySearchResult> {
  const cleanQuery = query.trim()
  const unique = deduplicateHistory(storage.getHistory())

  if (!cleanQuery) {
    return { entries: unique.slice(0, 40), usedAi: false }
  }

  const tokens = cleanQuery.toLowerCase().split(/\s+/).filter(Boolean)
  const scored = unique
    .map((entry) => {
      const hay = `${entry.title} ${entry.url}`.toLowerCase()
      let score = 0
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1
      }
      return { entry, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.visitedAt - a.entry.visitedAt)
    .map((x) => x.entry)

  if (!useAi) {
    return { entries: scored.slice(0, 40), usedAi: false }
  }

  const apiKey = storage.getGeminiApiKey()
  if (!apiKey || unique.length === 0) {
    return { entries: scored.slice(0, 40), usedAi: false }
  }

  try {
    const settings = storage.getSettings()
    const ai = new GoogleGenAI({ apiKey })
    const candidates = unique.slice(0, 120).map((e, i) => ({
      i,
      title: e.title,
      url: e.url,
      date: new Date(e.visitedAt).toLocaleString('pt-BR')
    }))

    const prompt = [
      'Você é o buscador semântico de histórico do navegador Lumina.',
      'Dado o pedido em linguagem natural do usuário e a lista de páginas visitadas, retorne APENAS JSON:',
      '{ "indices": [0, 2], "summary": "explicação curta em português do que foi encontrado" }',
      `Pedido: ${cleanQuery}`,
      `Histórico: ${JSON.stringify(candidates)}`
    ].join('\n\n')

    const res = await ai.models.generateContent({
      model: settings.geminiModel || 'gemini-3.5-flash-lite',
      contents: prompt
    })

    const match = (res.text || '').match(/\{[\s\S]*\}/)
    if (match) {
      const parsed = JSON.parse(match[0]) as { indices?: number[]; summary?: string }
      const aiEntries = (parsed.indices ?? [])
        .map((idx) => unique[idx])
        .filter((e): e is HistoryEntry => Boolean(e))
      if (aiEntries.length > 0 || parsed.summary) {
        return {
          entries: aiEntries.length > 0 ? aiEntries : scored.slice(0, 20),
          usedAi: true,
          aiSummary: parsed.summary
        }
      }
    }
  } catch (err) {
    console.error('[HistorySearch] AI search error:', err)
  }

  return { entries: scored.slice(0, 40), usedAi: false }
}
