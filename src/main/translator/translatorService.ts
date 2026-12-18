import { net, type WebContents } from 'electron'

const CLIENTS5_ENDPOINT =
  'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=pt'
const GTX_ENDPOINT =
  'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=pt&dt=t'
const BATCH_DELIMITER = '\n⌘9182⌘\n'
const BATCH_SPLIT_REGEX = /\s*⌘9182⌘\s*/
const MAX_BATCH_CHARS = 2400
const MAX_CACHE_ENTRIES = 5000

const translationCache = new Map<string, { translated: string; lang: string }>()

function setCache(key: string, translated: string, lang: string): void {
  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = translationCache.keys().next().value
    if (firstKey !== undefined) {
      translationCache.delete(firstKey)
    }
  }
  translationCache.set(key, { translated, lang })
}

export const LANGUAGE_NAMES_PT: Record<string, string> = {
  en: 'Inglês',
  es: 'Espanhol',
  fr: 'Francês',
  de: 'Alemão',
  it: 'Italiano',
  ja: 'Japonês',
  ko: 'Coreano',
  zh: 'Chinês',
  'zh-CN': 'Chinês',
  'zh-TW': 'Chinês Tradicional',
  ru: 'Russo',
  nl: 'Holandês',
  pl: 'Polonês',
  ar: 'Árabe',
  tr: 'Turco',
  hi: 'Hindi',
  pt: 'Português'
}

async function requestClients5(text: string): Promise<{ translated: string; detectedLang: string }> {
  const body = new URLSearchParams({ q: text }).toString()
  const res = await net.fetch(CLIENTS5_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'
    },
    body
  })

  if (!res.ok) {
    throw new Error(`Falha HTTP ${res.status} (clients5)`)
  }

  const data = (await res.json()) as unknown
  if (Array.isArray(data) && Array.isArray(data[0])) {
    const translated = typeof data[0][0] === 'string' ? data[0][0] : text
    const detectedLang = typeof data[0][1] === 'string' ? data[0][1] : 'auto'
    return { translated, detectedLang }
  }
  if (Array.isArray(data) && typeof data[0] === 'string') {
    return { translated: data[0], detectedLang: 'auto' }
  }
  throw new Error('Formato inesperado na resposta clients5')
}

async function requestGtx(text: string): Promise<{ translated: string; detectedLang: string }> {
  const useGet = text.length <= 1600
  const url = useGet ? `${GTX_ENDPOINT}&q=${encodeURIComponent(text)}` : GTX_ENDPOINT
  const res = await net.fetch(url, {
    method: useGet ? 'GET' : 'POST',
    headers: useGet
      ? undefined
      : { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: useGet ? undefined : new URLSearchParams({ q: text }).toString()
  })

  if (!res.ok) {
    throw new Error(`Falha HTTP ${res.status} no serviço de tradução`)
  }

  const data = (await res.json()) as [Array<[string, string]>, unknown, string?]
  const segments = Array.isArray(data?.[0]) ? data[0].map((seg) => seg?.[0] ?? '').join('') : text
  const detectedLang = typeof data?.[2] === 'string' ? data[2] : 'auto'
  return { translated: segments, detectedLang }
}

async function requestTranslation(
  text: string
): Promise<{ translated: string; detectedLang: string }> {
  try {
    return await requestClients5(text)
  } catch (primaryErr) {
    try {
      return await requestGtx(text)
    } catch {
      throw primaryErr
    }
  }
}

export async function translateSingleTextToPtBr(
  rawText: string
): Promise<{ translatedText: string; detectedLang: string }> {
  const trimmed = rawText.trim()
  if (!trimmed) return { translatedText: rawText, detectedLang: 'pt' }

  const cached = translationCache.get(trimmed)
  if (cached) {
    return { translatedText: cached.translated, detectedLang: cached.lang }
  }

  const { translated, detectedLang } = await requestTranslation(trimmed)
  setCache(trimmed, translated, detectedLang)
  return { translatedText: translated, detectedLang }
}

export async function translateBatchToPtBr(
  rawItems: string[]
): Promise<{ translations: string[]; detectedLang: string }> {
  if (rawItems.length === 0) {
    return { translations: [], detectedLang: 'pt' }
  }

  const results = new Array<string>(rawItems.length)
  const uncachedIndices: number[] = []
  const uncachedCores: string[] = []
  const wrappers = rawItems.map((raw) => {
    const leading = raw.match(/^\s*/)?.[0] ?? ''
    const trailing = raw.match(/\s*$/)?.[0] ?? ''
    const core = raw.trim()
    return { leading, trailing, core }
  })

  let detectedLang = 'auto'

  wrappers.forEach((w, idx) => {
    if (!w.core) {
      results[idx] = rawItems[idx]
      return
    }
    const cached = translationCache.get(w.core)
    if (cached) {
      results[idx] = `${w.leading}${cached.translated}${w.trailing}`
      if (detectedLang === 'auto' && cached.lang) detectedLang = cached.lang
    } else {
      uncachedIndices.push(idx)
      uncachedCores.push(w.core)
    }
  })

  if (uncachedCores.length === 0) {
    return { translations: results, detectedLang }
  }

  // Group uncached strings into safe character-sized batches
  const batches: Array<{ indices: number[]; cores: string[] }> = []
  let curIndices: number[] = []
  let curCores: string[] = []
  let curLen = 0

  for (let i = 0; i < uncachedCores.length; i++) {
    const core = uncachedCores[i]
    const addedLen = core.length + BATCH_DELIMITER.length
    if (curCores.length > 0 && curLen + addedLen > MAX_BATCH_CHARS) {
      batches.push({ indices: curIndices, cores: curCores })
      curIndices = []
      curCores = []
      curLen = 0
    }
    curIndices.push(uncachedIndices[i])
    curCores.push(core)
    curLen += addedLen
  }
  if (curCores.length > 0) {
    batches.push({ indices: curIndices, cores: curCores })
  }

  const CONCURRENCY = 2
  let batchCursor = 0
  let translatedOkCount = uncachedCores.length === 0 ? rawItems.length : 0
  let lastError: unknown = null

  const worker = async (): Promise<void> => {
    while (batchCursor < batches.length) {
      const batch = batches[batchCursor++]
      if (!batch) break

      try {
        const joined = batch.cores.join(BATCH_DELIMITER)
        const { translated, detectedLang: batchLang } = await requestTranslation(joined)
        if (detectedLang === 'auto' && batchLang && batchLang !== 'pt') {
          detectedLang = batchLang
        } else if (detectedLang === 'auto' && batchLang) {
          detectedLang = batchLang
        }

        const parts = translated.split(BATCH_SPLIT_REGEX)
        if (parts.length === batch.cores.length) {
          batch.indices.forEach((origIdx, k) => {
            const w = wrappers[origIdx]
            const cleanPart = parts[k].trim()
            setCache(w.core, cleanPart, batchLang)
            results[origIdx] = `${w.leading}${cleanPart}${w.trailing}`
            translatedOkCount++
          })
        } else {
          // Sequential fallback per item to avoid triggering HTTP 429 rate limits
          for (const origIdx of batch.indices) {
            const w = wrappers[origIdx]
            try {
              const single = await translateSingleTextToPtBr(w.core)
              results[origIdx] = `${w.leading}${single.translatedText.trim()}${w.trailing}`
              translatedOkCount++
            } catch (err) {
              lastError = err
              results[origIdx] = rawItems[origIdx]
            }
          }
        }
      } catch (err) {
        lastError = err
        console.error('[Translator] Batch failed:', err)
        batch.indices.forEach((origIdx) => {
          results[origIdx] = rawItems[origIdx]
        })
      }
    }
  }

  const workers: Promise<void>[] = []
  for (let i = 0; i < Math.min(CONCURRENCY, batches.length); i++) {
    workers.push(worker())
  }
  await Promise.all(workers)

  if (uncachedCores.length > 0 && translatedOkCount === 0 && lastError) {
    throw lastError
  }

  return { translations: results, detectedLang }
}

/**
 * Detecta o idioma declarado/aparente da página carregada no WebContents.
 */
export async function detectWebContentsLanguage(wc: WebContents): Promise<string> {
  if (wc.isDestroyed()) return 'pt'
  try {
    const lang = (await wc.executeJavaScript(
      `(() => {
        try {
          const htmlLang = (document.documentElement.getAttribute('lang') || document.documentElement.getAttribute('xml:lang') || '').trim().toLowerCase();
          if (htmlLang) {
            return htmlLang.split('-')[0];
          }
          const metaLang = document.querySelector('meta[http-equiv="content-language"]')?.getAttribute('content')?.trim().toLowerCase();
          if (metaLang) {
            return metaLang.split('-')[0];
          }
          // Heurística leve caso o site não declare <html lang="">
          const sample = (document.body?.innerText || '').slice(0, 1500).toLowerCase();
          if (!sample || sample.length < 60) return 'pt';
          const ptHits = (sample.match(/\\b(você|para|não|uma|como|mais|pelo|estão|também|configurações|página)\\b/g) || []).length;
          const enHits = (sample.match(/\\b(the|and|with|from|your|that|this|have|for|about|search|sign)\\b/g) || []).length;
          if (enHits >= 4 && enHits > ptHits * 2) return 'en';
          return 'pt';
        } catch {
          return 'pt';
        }
      })()`,
      true
    )) as string
    return lang || 'pt'
  } catch {
    return 'pt'
  }
}

interface CollectedDomBatch {
  viewportTexts: string[]
  viewportIds: number[]
  restTexts: string[]
  restIds: number[]
}

/**
 * Coleta nós de texto e placeholders traduzíveis na página (priorizando os visíveis na tela),
 * guarda os textos originais na memória da aba para restauração instantânea e devolve os lotes.
 */
export async function translateWebContentsDom(
  wc: WebContents,
  onDetectedLang?: (lang: string) => void
): Promise<{ translatedCount: number; detectedLang: string }> {
  if (wc.isDestroyed()) return { translatedCount: 0, detectedLang: 'pt' }

  const collected = (await wc.executeJavaScript(
    `(() => {
      try {
        if (!window.__luminaTranslator) {
          window.__luminaTranslator = {
            nextId: 1,
            nodes: new Map(),
            originals: new WeakMap(),
            attrOriginals: new WeakMap()
          };
        }
        const store = window.__luminaTranslator;

        const SKIP_TAGS = new Set([
          'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'KBD', 'SAMP', 'VAR',
          'SVG', 'MATH', 'TEXTAREA', 'INPUT', 'SELECT', 'IFRAME', 'CANVAS'
        ]);

        const ICON_CLASS_RE = /\\b(material-icons|material-symbols|fa|fas|far|fab|codicon|lucide|glyphicon)\\b/i;

        function shouldSkipElement(el) {
          let cur = el;
          while (cur && cur !== document.body && cur !== document.documentElement) {
            if (SKIP_TAGS.has(cur.tagName)) return true;
            const translateAttr = cur.getAttribute && cur.getAttribute('translate');
            if (translateAttr === 'no') return true;
            if (cur.isContentEditable) return true;
            const cls = typeof cur.className === 'string' ? cur.className : '';
            if (cls && (cls.includes('notranslate') || ICON_CLASS_RE.test(cls))) return true;
            if (cur.id === '__lumina-selection-toast') return true;
            cur = cur.parentElement;
          }
          return false;
        }

        function isMeaningfulText(str) {
          const t = str.trim();
          if (t.length < 2 || t.length > 1600) return false;
          // Precisa conter pelo menos 2 letras reais (ignora números puros, preços, símbolos)
          const letters = t.match(/\\p{L}/gu);
          if (!letters || letters.length < 2) return false;
          if (/^(https?:\\/\\/|www\\.|\\S+@\\S+\\.\\S+)$/i.test(t)) return false;
          return true;
        }

        const winH = window.innerHeight || 900;
        const viewportTexts = [];
        const viewportIds = [];
        const restTexts = [];
        const restIds = [];
        const MAX_NODES = 1100;
        let count = 0;

        const root = document.body || document.documentElement;
        if (!root) return { viewportTexts, viewportIds, restTexts, restIds };

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();

        while (node && count < MAX_NODES) {
          const parent = node.parentElement;
          const val = node.nodeValue || '';
          if (parent && isMeaningfulText(val) && !shouldSkipElement(parent)) {
            // Se o texto atual já é igual à última tradução aplicada, não retraduz
            const saved = store.originals.get(node);
            if (!saved || saved.lastApplied !== val) {
              if (!saved) {
                store.originals.set(node, { original: val, lastApplied: null });
              } else {
                // O site atualizou o texto dinamicamente (SPA)
                saved.original = val;
              }

              const id = store.nextId++;
              store.nodes.set(id, { type: 'text', target: node });

              const rect = parent.getBoundingClientRect();
              const inViewport = rect.bottom >= -100 && rect.top <= winH * 1.4 && rect.width > 0 && rect.height > 0;
              if (inViewport) {
                viewportIds.push(id);
                viewportTexts.push(val);
              } else {
                restIds.push(id);
                restTexts.push(val);
              }
              count++;
            }
          }
          node = walker.nextNode();
        }

        // Também traduz placeholders de campos de busca/formulário
        const inputs = root.querySelectorAll('input[placeholder], textarea[placeholder]');
        inputs.forEach((inp) => {
          if (count >= MAX_NODES) return;
          const ph = inp.getAttribute('placeholder') || '';
          if (!isMeaningfulText(ph)) return;
          const savedAttr = store.attrOriginals.get(inp);
          if (savedAttr && savedAttr.lastApplied === ph) return;
          if (!savedAttr) {
            store.attrOriginals.set(inp, { original: ph, lastApplied: null });
          }
          const id = store.nextId++;
          store.nodes.set(id, { type: 'placeholder', target: inp });
          viewportIds.push(id);
          viewportTexts.push(ph);
          count++;
        });

        return { viewportTexts, viewportIds, restTexts, restIds };
      } catch (e) {
        return { viewportTexts: [], viewportIds: [], restTexts: [], restIds: [] };
      }
    })()`,
    true
  )) as CollectedDomBatch

  const applyPairs = async (ids: number[], translations: string[]): Promise<void> => {
    if (ids.length === 0 || wc.isDestroyed()) return
    const payloadJson = JSON.stringify({ ids, translations })
    await wc.executeJavaScript(
      `(() => {
        try {
          const store = window.__luminaTranslator;
          if (!store) return;
          const { ids, translations } = ${payloadJson};
          for (let i = 0; i < ids.length; i++) {
            const entry = store.nodes.get(ids[i]);
            const nextVal = translations[i];
            if (!entry || typeof nextVal !== 'string') continue;
            if (entry.type === 'text' && entry.target) {
              entry.target.nodeValue = nextVal;
              const meta = store.originals.get(entry.target);
              if (meta) meta.lastApplied = nextVal;
            } else if (entry.type === 'placeholder' && entry.target) {
              entry.target.setAttribute('placeholder', nextVal);
              const meta = store.attrOriginals.get(entry.target);
              if (meta) meta.lastApplied = nextVal;
            }
          }
        } catch {}
      })()`,
      true
    )
  }

  let detectedLang = 'auto'
  let totalTranslated = 0

  // 1. Traduz imediatamente o que está visível na tela (resposta quase instantânea!)
  if (collected.viewportTexts.length > 0) {
    const vpRes = await translateBatchToPtBr(collected.viewportTexts)
    if (vpRes.detectedLang && vpRes.detectedLang !== 'auto') {
      detectedLang = vpRes.detectedLang
      onDetectedLang?.(detectedLang)
    }
    await applyPairs(collected.viewportIds, vpRes.translations)
    totalTranslated += collected.viewportTexts.length
  }

  // 2. Em seguida traduz o restante da página
  if (collected.restTexts.length > 0 && !wc.isDestroyed()) {
    const restRes = await translateBatchToPtBr(collected.restTexts)
    if (detectedLang === 'auto' && restRes.detectedLang && restRes.detectedLang !== 'auto') {
      detectedLang = restRes.detectedLang
      onDetectedLang?.(detectedLang)
    }
    await applyPairs(collected.restIds, restRes.translations)
    totalTranslated += collected.restTexts.length
  }

  return {
    translatedCount: totalTranslated,
    detectedLang: detectedLang === 'auto' ? 'en' : detectedLang
  }
}

/**
 * Restaura instantaneamente 100% dos textos originais da página sem recarregar a aba.
 */
export async function restoreOriginalWebContentsDom(wc: WebContents): Promise<void> {
  if (wc.isDestroyed()) return
  await wc.executeJavaScript(
    `(() => {
      try {
        const store = window.__luminaTranslator;
        if (!store) return;
        store.nodes.forEach((entry) => {
          if (entry.type === 'text' && entry.target) {
            const meta = store.originals.get(entry.target);
            if (meta && typeof meta.original === 'string') {
              entry.target.nodeValue = meta.original;
              meta.lastApplied = null;
            }
          } else if (entry.type === 'placeholder' && entry.target) {
            const meta = store.attrOriginals.get(entry.target);
            if (meta && typeof meta.original === 'string') {
              entry.target.setAttribute('placeholder', meta.original);
              meta.lastApplied = null;
            }
          }
        });
        store.nodes.clear();
      } catch {}
    })()`,
    true
  )
}

/**
 * Exibe um card flutuante elegante dentro da página com a tradução do trecho selecionado pelo botão direito.
 */
export async function showSelectionTranslationOverlay(
  wc: WebContents,
  originalText: string,
  translatedText: string,
  detectedLang: string
): Promise<void> {
  if (wc.isDestroyed()) return
  const langLabel = LANGUAGE_NAMES_PT[detectedLang] || detectedLang.toUpperCase()
  const payload = JSON.stringify({
    originalText: originalText.slice(0, 400),
    translatedText,
    langLabel
  })

  await wc.executeJavaScript(
    `(() => {
      try {
        const data = ${payload};
        const prev = document.getElementById('__lumina-selection-toast');
        if (prev) prev.remove();

        const card = document.createElement('div');
        card.id = '__lumina-selection-toast';
        card.setAttribute('translate', 'no');
        card.className = 'notranslate';
        card.style.cssText = [
          'position: fixed',
          'bottom: 20px',
          'right: 20px',
          'z-index: 2147483647',
          'width: min(420px, calc(100vw - 32px))',
          'background: #FAF9F5',
          'color: #1C1B18',
          'border: 1px solid #D8A71C',
          'border-radius: 16px',
          'box-shadow: 0 20px 40px rgba(28, 27, 24, 0.22)',
          'padding: 14px 16px',
          'font-family: Inter, Segoe UI, system-ui, sans-serif',
          'font-size: 13px',
          'line-height: 1.5'
        ].join(';');

        const header = document.createElement('div');
        header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px;';

        const badge = document.createElement('div');
        badge.style.cssText = 'display:flex;align-items:center;gap:6px;font-weight:600;font-size:12px;color:#9A740E;';
        badge.textContent = '🌐 Tradutor Lumina • ' + data.langLabel + ' → Português';

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;align-items:center;gap:6px;';

        const copyBtn = document.createElement('button');
        copyBtn.textContent = 'Copiar';
        copyBtn.style.cssText = 'background:#1C1B18;color:#FAF9F5;border:none;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:600;cursor:pointer;';
        copyBtn.onclick = () => {
          navigator.clipboard?.writeText(data.translatedText);
          copyBtn.textContent = 'Copiado!';
          setTimeout(() => { copyBtn.textContent = 'Copiar'; }, 1500);
        };

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕';
        closeBtn.style.cssText = 'background:transparent;color:#6E6B62;border:none;border-radius:6px;padding:2px 6px;font-size:13px;cursor:pointer;';
        closeBtn.onclick = () => card.remove();

        actions.appendChild(copyBtn);
        actions.appendChild(closeBtn);
        header.appendChild(badge);
        header.appendChild(actions);

        const body = document.createElement('div');
        body.style.cssText = 'background:#FFFFFF;border:1px solid #E4E1D8;border-radius:10px;padding:10px 12px;color:#1C1B18;max-height:220px;overflow-y:auto;white-space:pre-wrap;';
        body.textContent = data.translatedText;

        card.appendChild(header);
        card.appendChild(body);
        document.body.appendChild(card);
      } catch {}
    })()`,
    true
  )
}
