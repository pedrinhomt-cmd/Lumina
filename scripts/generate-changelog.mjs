import { execSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const ROOT = process.cwd()

const KNOWN_MAIN_TOOLS = {
  ai: 'IA / Painel Lateral',
  translator: 'Tradutor (Alt+T)',
  bookmarks: 'Favorito by BookmarkPro',
  feedback: 'Sugestões & Feedback',
  extractor: 'Extrator Markdown / JSON',
  agent: 'Agente Executor na Aba',
  bridge: 'Ponte Local (MCP / API)',
  history: 'Busca Semântica no Histórico',
  routines: 'Rotinas & Monitoramento',
  tabs: 'Abas / Interface',
  updater: 'Atualizações Automáticas',
  storage: 'Perfis & Privacidade'
}

const KNOWN_COMPONENT_TOOLS = {
  AiChatPanel: 'IA / Painel Lateral',
  TranslateModal: 'Tradutor (Alt+T)',
  BookmarkProView: 'Favorito by BookmarkPro',
  QuickBookmarkModal: 'Favorito by BookmarkPro',
  FeedbackModal: 'Sugestões & Feedback',
  PageExtractorModal: 'Extrator Markdown / JSON',
  AgentActionModal: 'Agente Executor na Aba',
  HistorySearchModal: 'Busca Semântica no Histórico',
  RoutinesModal: 'Rotinas & Monitoramento',
  SettingsModal: 'Configurações & Privacidade',
  SidebarTabs: 'Abas / Interface',
  TopChrome: 'Abas / Interface'
}

function formatCustomToolName(raw) {
  const cleaned = raw
    .replace(/(Modal|View|Panel|Service)$/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim()
  if (!cleaned) return raw
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

function discoverTools() {
  const tools = new Set([
    'Geral',
    'IA / Painel Lateral',
    'Tradutor (Alt+T)',
    'Favorito by BookmarkPro',
    'Sugestões & Feedback',
    'Abas / Interface'
  ])

  try {
    const mainDir = join(ROOT, 'src', 'main')
    for (const entry of readdirSync(mainDir)) {
      const full = join(mainDir, entry)
      if (statSync(full).isDirectory()) {
        tools.add(KNOWN_MAIN_TOOLS[entry] || formatCustomToolName(entry))
      }
    }
  } catch {}

  try {
    const compDir = join(ROOT, 'src', 'renderer', 'src', 'components')
    for (const file of readdirSync(compDir)) {
      if (!file.endsWith('.tsx')) continue
      const name = basename(file, '.tsx')
      tools.add(KNOWN_COMPONENT_TOOLS[name] || formatCustomToolName(name))
    }
  } catch {}

  return Array.from(tools)
}

function detectCategory(subject) {
  const s = subject.toLowerCase()
  if (s.startsWith('feat')) return 'novo'
  if (s.includes('security') || s.includes('privac') || s.includes('dpapi')) return 'seguranca'
  return 'melhoria'
}

function detectToolsFromFiles(files, subject) {
  const found = new Set()
  for (const f of files) {
    if (f.includes('src/main/ai/') || f.includes('AiChatPanel')) found.add('IA / Painel Lateral')
    if (f.includes('src/main/translator/') || f.includes('TranslateModal')) found.add('Tradutor (Alt+T)')
    if (f.includes('bookmarks') || f.includes('BookmarkPro') || f.includes('QuickBookmark')) {
      found.add('Favorito by BookmarkPro')
    }
    if (f.includes('feedback') || f.includes('FeedbackModal')) found.add('Sugestões & Feedback')
    if (f.includes('TopChrome') || f.includes('SidebarTabs') || f.includes('tabManager')) {
      found.add('Abas / Interface')
    }
    if (f.includes('SettingsModal')) found.add('Configurações & Privacidade')
    if (f.includes('updater.ts')) found.add('Atualizações Automáticas')
    if (f.startsWith('docs/')) found.add('Site Oficial')

    // Auto-detect any new main folder or component not in known list
    const mainMatch = f.match(/^src\/main\/([^/]+)\//)
    if (mainMatch && !KNOWN_MAIN_TOOLS[mainMatch[1]]) {
      found.add(formatCustomToolName(mainMatch[1]))
    }
    const compMatch = f.match(/^src\/renderer\/src\/components\/([^/]+)\.tsx$/)
    if (compMatch && !KNOWN_COMPONENT_TOOLS[compMatch[1]]) {
      found.add(formatCustomToolName(compMatch[1]))
    }
  }

  if (found.size === 0) {
    if (subject.toLowerCase().includes('translator')) found.add('Tradutor (Alt+T)')
    else if (subject.toLowerCase().includes('bookmark')) found.add('Favorito by BookmarkPro')
    else found.add('Geral')
  }
  return Array.from(found)
}

function cleanSubject(subject) {
  return subject
    .replace(/^(feat|fix|chore|style|refactor|ci|docs)(\([^)]+\))?:\s*/i, '')
    .replace(/\s*\[skip ci\]\s*/gi, '')
    .trim()
}

function formatDatePt(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const months = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro'
  ]
  return `${d} de ${months[(m || 1) - 1]} de ${y}`
}

function buildChangelog() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf-8'))
  const raw = execSync(
    'git log -n 80 --date=short --pretty=format:"---COMMIT---%H|%ad|%s|%D" --name-only',
    { encoding: 'utf-8' }
  )

  const blocks = raw.split('---COMMIT---').filter(Boolean)
  const daysMap = new Map()

  for (const block of blocks) {
    const lines = block.trim().split(/\r?\n/)
    const header = lines[0] || ''
    const [hash, date, subject, refs = ''] = header.split('|')
    if (!date || !subject) continue
    if (/^chore\(release\):/i.test(subject)) continue

    const files = lines.slice(1).filter(Boolean)
    const category = detectCategory(subject)
    const tools = detectToolsFromFiles(files, subject)
    const tagMatch = refs.match(/tag:\s*(v?[0-9]+\.[0-9]+\.[0-9]+)/)

    if (!daysMap.has(date)) {
      daysMap.set(date, {
        date,
        dateLabel: formatDatePt(date),
        categories: new Set(),
        tools: new Set(),
        versions: new Set(),
        items: []
      })
    }

    const day = daysMap.get(date)
    day.categories.add(category)
    tools.forEach((t) => day.tools.add(t))
    if (tagMatch) day.versions.add(tagMatch[1])
    day.items.push({
      hash: (hash || '').slice(0, 7),
      category,
      tools,
      title: cleanSubject(subject)
    })
  }

  const days = Array.from(daysMap.values()).map((d) => ({
    date: d.date,
    dateLabel: d.dateLabel,
    categories: Array.from(d.categories),
    tools: Array.from(d.tools),
    versions: Array.from(d.versions),
    count: d.items.length,
    items: d.items
  }))

  const tools = discoverTools()

  writeFileSync(
    join(ROOT, 'docs', 'changelog.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        latestVersion: `v${pkg.version}`,
        tools,
        days
      },
      null,
      2
    ) + '\n',
    'utf-8'
  )

  writeFileSync(
    join(ROOT, 'src', 'shared', 'toolsCatalog.json'),
    JSON.stringify({ tools }, null, 2) + '\n',
    'utf-8'
  )

  console.log(`Generated docs/changelog.json (${days.length} days, ${tools.length} tools)`)
}

buildChangelog()
