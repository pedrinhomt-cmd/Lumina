import { GoogleGenAI } from '@google/genai'
import { randomUUID } from 'node:crypto'
import { LUMINA_BOOKMARKS_URL, type AgentExecResult, type AgentPlan, type AgentStep } from '@shared/types'
import type { StorageService } from '../storage/store'
import { isDomainBlocked } from '../tabs/contextExtractor'
import type { TabManager } from '../tabs/tabManager'

interface InteractiveElementSnapshot {
  tag: string
  type?: string
  text: string
  placeholder?: string
  name?: string
  id?: string
  selector: string
}

async function validateAgentTarget(
  tabId: string,
  tabManager: TabManager,
  storage: StorageService
): Promise<Electron.WebContents> {
  const info = tabManager.getTabInfo(tabId)
  if (!info) throw new Error('Aba não encontrada.')
  if (info.url === LUMINA_BOOKMARKS_URL) {
    throw new Error('O Agente Executor não atua na página interna de favoritos.')
  }
  const settings = storage.getSettings()
  if (isDomainBlocked(info.url, settings.blockedDomains)) {
    throw new Error('Este domínio está na lista de bloqueio de privacidade da IA.')
  }
  const wc = tabManager.getTabView(tabId)?.webContents
  if (!wc || wc.isDestroyed()) throw new Error('Aba indisponível no momento.')
  return wc
}

export async function inspectInteractiveElements(
  tabId: string,
  tabManager: TabManager,
  storage: StorageService
): Promise<{ url: string; title: string; elements: InteractiveElementSnapshot[] }> {
  const wc = await validateAgentTarget(tabId, tabManager, storage)
  return (await wc.executeJavaScript(
    `(() => {
      const items = [];
      const els = document.querySelectorAll('input, textarea, select, button, a[href], [role="button"]');
      let idx = 0;
      els.forEach((el) => {
        if (items.length >= 60) return;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const tag = el.tagName.toLowerCase();
        const type = el.getAttribute('type') || undefined;
        if (type === 'password' || type === 'hidden') return;
        const id = el.id || undefined;
        const name = el.getAttribute('name') || undefined;
        const placeholder = el.getAttribute('placeholder') || undefined;
        const text = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('value') || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
        let selector = tag;
        if (id) selector = '#' + CSS.escape(id);
        else if (name) selector = tag + '[name="' + name.replace(/"/g, '\\\\"') + '"]';
        else {
          el.setAttribute('data-lumina-agent-idx', String(idx));
          selector = '[data-lumina-agent-idx="' + idx + '"]';
          idx++;
        }
        items.push({ tag, type, text, placeholder, name, id, selector });
      });
      return { url: location.href, title: document.title, elements: items };
    })()`,
    true
  )) as { url: string; title: string; elements: InteractiveElementSnapshot[] }
}

export async function planPageAgentSteps(
  tabId: string,
  goal: string,
  tabManager: TabManager,
  storage: StorageService
): Promise<AgentPlan> {
  const apiKey = storage.getGeminiApiKey()
  if (!apiKey) {
    throw new Error('Configure sua chave da API Gemini nas Configurações para usar o Agente Executor.')
  }

  const snapshot = await inspectInteractiveElements(tabId, tabManager, storage)

  const settings = storage.getSettings()
  const ai = new GoogleGenAI({ apiKey })

  const prompt = [
    'Você é o Agente Executor do navegador Lumina.',
    'Com base no objetivo do usuário e nos elementos interativos visíveis na página, gere um plano seguro em JSON.',
    'Responda APENAS JSON válido no formato:',
    '{ "summary": "breve resumo", "steps": [ { "action": "click"|"fill"|"scroll"|"extract", "selector": "css selector se aplicável", "value": "texto para fill ou direção down/up", "description": "explicação clara em português" } ] }',
    'Regras: nunca interaja com senhas ou pagamentos; use apenas seletores da lista fornecida.',
    `Página: ${snapshot.title} (${snapshot.url})`,
    `Objetivo do usuário: ${goal}`,
    `Elementos visíveis: ${JSON.stringify(snapshot.elements)}`
  ].join('\n\n')

  const response = await ai.models.generateContent({
    model: settings.geminiModel || 'gemini-3.5-flash-lite',
    contents: prompt
  })

  const rawText = (response.text || '').trim()
  const jsonMatch = rawText.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('A IA não retornou um plano estruturado válido.')
  }

  const parsed = JSON.parse(jsonMatch[0]) as {
    summary?: string
    steps?: Array<{
      action: AgentStep['action']
      selector?: string
      value?: string
      description?: string
    }>
  }

  const steps: AgentStep[] = (parsed.steps ?? []).slice(0, 12).map((s) => ({
    id: randomUUID(),
    action: s.action,
    selector: s.selector,
    value: s.value,
    description: s.description || `${s.action} ${s.selector || ''}`.trim()
  }))

  return {
    goal,
    summary: parsed.summary || `Plano gerado com ${steps.length} etapa(s).`,
    steps
  }
}

export async function executePageAgentSteps(
  tabId: string,
  steps: AgentStep[],
  tabManager: TabManager,
  storage: StorageService
): Promise<AgentExecResult> {
  const wc = await validateAgentTarget(tabId, tabManager, storage)
  const logs: string[] = []
  let extractedText = ''

  for (const step of steps) {
    const payload = JSON.stringify(step)
    const res = (await wc.executeJavaScript(
      `(() => {
        try {
          const step = ${payload};
          if (step.action === 'scroll') {
            const dir = step.value === 'up' ? -500 : 500;
            window.scrollBy({ top: dir, behavior: 'smooth' });
            return { ok: true, log: 'Rolagem executada (' + (step.value || 'down') + ').' };
          }
          if (step.action === 'extract') {
            const target = step.selector ? document.querySelector(step.selector) : (document.querySelector('main, article') || document.body);
            const txt = (target?.innerText || '').trim().slice(0, 4000);
            return { ok: true, log: 'Texto extraído com sucesso.', extracted: txt };
          }
          if (!step.selector) return { ok: false, log: 'Seletor ausente.' };
          const el = document.querySelector(step.selector);
          if (!el) return { ok: false, log: 'Elemento não encontrado: ' + step.selector };
          el.scrollIntoView({ block: 'center', behavior: 'instant' });
          if (step.action === 'fill') {
            el.focus();
            const nextVal = step.value ?? '';
            const proto =
              el instanceof HTMLTextAreaElement
                ? window.HTMLTextAreaElement.prototype
                : el instanceof HTMLSelectElement
                  ? window.HTMLSelectElement.prototype
                  : window.HTMLInputElement.prototype;
            const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
            if (nativeSetter) {
              nativeSetter.call(el, nextVal);
            } else {
              el.value = nextVal;
            }
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return { ok: true, log: 'Preenchido: ' + step.description };
          }
          if (step.action === 'click') {
            el.click();
            return { ok: true, log: 'Clicado: ' + step.description };
          }
          return { ok: false, log: 'Ação desconhecida: ' + step.action };
        } catch (e) {
          return { ok: false, log: 'Erro: ' + String(e) };
        }
      })()`,
      true
    )) as { ok: boolean; log: string; extracted?: string }

    logs.push(res.log)
    if (res.extracted) {
      extractedText = extractedText ? `${extractedText}\n\n${res.extracted}` : res.extracted
    }
  }

  return {
    ok: true,
    logs,
    extractedText: extractedText || undefined
  }
}
