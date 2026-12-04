import { LUMINA_BOOKMARKS_URL, type PageContext } from '@shared/types'
import type { TabManager } from './tabManager'
import type { StorageService } from '../storage/store'

const MAX_CONTENT_CHARS = 18000

const EXTRACTION_SCRIPT = `
(() => {
  try {
    const selection = window.getSelection ? String(window.getSelection()).trim() : '';
    const title = document.title || '';
    const url = window.location.href || '';

    const clone = document.body ? document.body.cloneNode(true) : null;
    if (!clone) {
      return { title, url, text: '', selection };
    }

    const removeSelectors = [
      'script', 'style', 'noscript', 'svg', 'iframe', 'nav', 'footer',
      'aside', '[role="navigation"]', '[aria-hidden="true"]'
    ];
    for (const sel of removeSelectors) {
      clone.querySelectorAll(sel).forEach((el) => el.remove());
    }

    const mainEl = clone.querySelector('article, main, [role="main"]') || clone;
    const rawText = (mainEl.innerText || mainEl.textContent || '')
      .replace(/\\n{3,}/g, '\\n\\n')
      .replace(/[ \\t]{2,}/g, ' ')
      .trim();

    return {
      title,
      url,
      text: rawText.slice(0, ${MAX_CONTENT_CHARS}),
      selection: selection.slice(0, 4000)
    };
  } catch (e) {
    return { title: document.title || '', url: window.location.href || '', text: '', selection: '' };
  }
})();
`

export function isDomainBlocked(url: string, blockedDomains: string[]): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    return blockedDomains.some((domain) => {
      const clean = domain.trim().toLowerCase()
      if (!clean) return false
      return hostname === clean || hostname.endsWith(`.${clean}`)
    })
  } catch {
    return false
  }
}

export async function extractTabContext(
  tabId: string,
  tabManager: TabManager,
  storage: StorageService
): Promise<PageContext> {
  const info = tabManager.getTabInfo(tabId)
  const view = tabManager.getTabView(tabId)

  if (info?.url === LUMINA_BOOKMARKS_URL) {
    const profile = storage.getProfile(info.profileId)
    const data = storage.getBookmarksData(info.profileId)
    const catMap = new Map(data.categories.map((c) => [c.id, c.fullPath]))
    const lines = data.bookmarks
      .slice(0, 200)
      .map(
        (b, i) =>
          `${i + 1}. [${b.categoryId ? catMap.get(b.categoryId) || 'Pasta' : 'Sem Categoria'}] ${b.title} — ${b.url}`
      )
      .join('\n')

    return {
      tabId,
      title: `BookmarkPro (${profile.name})`,
      url: LUMINA_BOOKMARKS_URL,
      content: `Gerenciador de Favoritos do Perfil "${profile.name}" (${data.bookmarks.length} favoritos em ${data.categories.length} categorias):\n\n${lines || 'Nenhum favorito salvo neste perfil ainda.'}`
    }
  }

  if (!info || !view || view.webContents.isDestroyed()) {
    return {
      tabId,
      title: 'Aba indisponível',
      url: '',
      content: '',
      blocked: true,
      blockReason: 'Aba não encontrada.'
    }
  }

  const { blockedDomains } = storage.getSettings()
  if (isDomainBlocked(info.url, blockedDomains)) {
    return {
      tabId,
      title: info.title,
      url: info.url,
      content: '',
      blocked: true,
      blockReason: 'Domínio protegido nas regras de privacidade do Lumina.'
    }
  }

  try {
    const result = (await view.webContents.executeJavaScript(EXTRACTION_SCRIPT, true)) as {
      title: string
      url: string
      text: string
      selection: string
    }

    let content = result.text || ''
    if (result.selection) {
      content = `[TEXTO SELECIONADO PELO USUÁRIO]\n${result.selection}\n\n[CONTEÚDO DA PÁGINA]\n${content}`
    }

    return {
      tabId,
      title: result.title || info.title,
      url: result.url || info.url,
      content
    }
  } catch (err) {
    console.error(`[ContextExtractor] Failed to extract tab ${tabId}:`, err)
    return {
      tabId,
      title: info.title,
      url: info.url,
      content: ''
    }
  }
}
