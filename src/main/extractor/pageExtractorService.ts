import { LUMINA_BOOKMARKS_URL, type ExtractedPageData } from '@shared/types'
import type { StorageService } from '../storage/store'
import { isDomainBlocked } from '../tabs/contextExtractor'
import type { TabManager } from '../tabs/tabManager'

export async function extractStructuredTabData(
  tabId: string,
  tabManager: TabManager,
  storage: StorageService
): Promise<ExtractedPageData> {
  const tabs = tabManager.getState().tabs
  const tab = tabs.find((t) => t.id === tabId)
  if (!tab) {
    throw new Error('Aba não encontrada.')
  }

  if (tab.url === LUMINA_BOOKMARKS_URL) {
    throw new Error('A página interna de favoritos não suporta extração estruturada.')
  }

  const settings = storage.getSettings()
  if (isDomainBlocked(tab.url, settings.blockedDomains)) {
    throw new Error('Este domínio está na lista de bloqueio de privacidade da IA.')
  }

  const wc = tabManager.getTabView(tabId)?.webContents
  if (!wc || wc.isDestroyed()) {
    throw new Error('Conteúdo da aba indisponível no momento.')
  }

  const raw = (await wc.executeJavaScript(
    `(() => {
      try {
        const title = (document.title || '').trim();
        const url = location.href;
        const description =
          document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ||
          document.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ||
          '';

        const root = document.querySelector('main, article, [role="main"]') || document.body;
        if (!root) {
          return { url, title, description, headings: [], links: [], tables: [], paragraphs: [], mdBlocks: [] };
        }

        const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'NAV', 'FOOTER', 'ASIDE', 'IFRAME', 'BUTTON']);
        function isHiddenOrIgnored(el) {
          let cur = el;
          while (cur && cur !== root) {
            if (SKIP.has(cur.tagName)) return true;
            if (cur.getAttribute && cur.getAttribute('aria-hidden') === 'true') return true;
            cur = cur.parentElement;
          }
          return false;
        }

        const headings = [];
        const paragraphs = [];
        const mdBlocks = [];
        const seenText = new Set();

        const elements = root.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, pre');
        elements.forEach((el) => {
          if (isHiddenOrIgnored(el)) return;
          const tag = el.tagName;
          const text = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
          if (!text || text.length < 2 || seenText.has(text)) return;
          seenText.add(text);

          if (/^H[1-4]$/.test(tag)) {
            const level = Number(tag.slice(1));
            headings.push({ level, text });
            mdBlocks.push('#'.repeat(level) + ' ' + text);
          } else if (tag === 'LI') {
            paragraphs.push(text);
            mdBlocks.push('- ' + text);
          } else if (tag === 'BLOCKQUOTE') {
            paragraphs.push(text);
            mdBlocks.push('> ' + text);
          } else if (tag === 'PRE') {
            const code = (el.innerText || '').trim();
            if (code) {
              paragraphs.push(code);
              mdBlocks.push('\`\`\`\\n' + code.slice(0, 2000) + '\\n\`\`\`');
            }
          } else {
            paragraphs.push(text);
            mdBlocks.push(text);
          }
        });

        const tables = [];
        root.querySelectorAll('table').forEach((table) => {
          if (isHiddenOrIgnored(table) || tables.length >= 10) return;
          const rows = [];
          table.querySelectorAll('tr').forEach((tr) => {
            const cells = Array.from(tr.querySelectorAll('th, td')).map((c) =>
              (c.innerText || '').replace(/\\s+/g, ' ').trim()
            );
            if (cells.some(Boolean)) rows.push(cells);
          });
          if (rows.length > 0) {
            tables.push(rows);
            const colCount = Math.max(...rows.map((r) => r.length));
            const norm = rows.map((r) => {
              const copy = [...r];
              while (copy.length < colCount) copy.push('');
              return '| ' + copy.join(' | ') + ' |';
            });
            if (norm.length > 0) {
              const sep = '| ' + new Array(colCount).fill('---').join(' | ') + ' |';
              mdBlocks.push([norm[0], sep, ...norm.slice(1)].join('\\n'));
            }
          }
        });

        const links = [];
        const seenHref = new Set();
        root.querySelectorAll('a[href]').forEach((a) => {
          if (isHiddenOrIgnored(a) || links.length >= 60) return;
          const href = a.href || '';
          const text = (a.innerText || '').replace(/\\s+/g, ' ').trim();
          if (!/^https?:\\/\\//i.test(href) || !text || text.length < 2 || seenHref.has(href)) return;
          seenHref.add(href);
          links.push({ text: text.slice(0, 120), href });
        });

        return { url, title, description, headings, links, tables, paragraphs, mdBlocks };
      } catch (e) {
        return { url: location.href, title: document.title || '', description: '', headings: [], links: [], tables: [], paragraphs: [], mdBlocks: [] };
      }
    })()`,
    true
  )) as {
    url: string
    title: string
    description: string
    headings: Array<{ level: number; text: string }>
    links: Array<{ text: string; href: string }>
    tables: Array<string[][]>
    paragraphs: string[]
    mdBlocks: string[]
  }

  const mdHeader = [
    `# ${raw.title || raw.url}`,
    `> Fonte: ${raw.url}`,
    raw.description ? `> Resumo: ${raw.description}` : ''
  ]
    .filter(Boolean)
    .join('\n')

  const linksMd =
    raw.links.length > 0
      ? `\n\n## Links Extraídos (${raw.links.length})\n` +
        raw.links.map((l) => `- [${l.text}](${l.href})`).join('\n')
      : ''

  const markdown = `${mdHeader}\n\n${raw.mdBlocks.join('\n\n')}${linksMd}`.trim()
  const wordCount = markdown.split(/\s+/).filter(Boolean).length

  return {
    url: raw.url,
    title: raw.title,
    description: raw.description,
    extractedAt: new Date().toISOString(),
    wordCount,
    markdown,
    json: {
      url: raw.url,
      title: raw.title,
      description: raw.description,
      headings: raw.headings,
      links: raw.links,
      tables: raw.tables,
      paragraphs: raw.paragraphs
    }
  }
}
