import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  ArrowUpDown,
  Bookmark,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  CopyCheck,
  Download,
  ExternalLink,
  FileCode2,
  FileJson,
  FolderPlus,
  Globe,
  Inbox,
  Info,
  Layers,
  LayoutGrid,
  List,
  Menu,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Search,
  SearchX,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import type { BookmarkCategory, BookmarkItem, BookmarkLinkStatus } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

export const LUMINA_CATEGORY_COLORS = [
  '#D8A71C', // Ouro Lumina
  '#4A7C59', // Verde Sálvia
  '#1C1B18', // Grafite Lumina
  '#0EA5E9', // Azul Céu
  '#8B5CF6', // Violeta
  '#F43F5E', // Rose
  '#F97316', // Terracota
  '#14B8A6', // Teal
  '#EC4899', // Pink
  '#64748B', // Ardósia
  '#10B981', // Esmeralda
  '#6366F1' // Índigo
]

export function normalizeUrlKey(url: string): string {
  if (!url) return ''
  return url.trim().replace(/\/+$/, '').toLowerCase()
}

export function getFaviconForUrl(url: string, savedFavicon?: string): string {
  if (savedFavicon) return savedFavicon
  try {
    const domain = new URL(url).hostname
    if (!domain) return ''
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`
  } catch {
    return ''
  }
}

function formatDisplayUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.hostname.replace(/^www\./, '') + (u.pathname !== '/' ? u.pathname : '')
  } catch {
    return url
  }
}

type SelectedFilter = 'ALL' | 'UNCATEGORIZED' | 'DUPLICATES' | 'BROKEN' | string
type SortOption = 'newest' | 'oldest' | 'az' | 'za'

interface ToastItem {
  id: string
  message: string
  type: 'success' | 'error' | 'info'
}

interface ConfirmDialogState {
  title: string
  message: string
  confirmText: string
  confirmType: 'danger' | 'warning'
  itemTitle?: string
  itemUrl?: string
  itemFavicon?: string
  onConfirm: () => void | Promise<void>
}

const FaviconThumb: React.FC<{ url: string; savedFavicon?: string; size?: 'sm' | 'md' }> = ({
  url,
  savedFavicon,
  size = 'md'
}) => {
  const [failed, setFailed] = useState(false)
  const src = getFaviconForUrl(url, savedFavicon)

  useEffect(() => {
    setFailed(false)
  }, [url, savedFavicon])

  const boxClass = size === 'md' ? 'w-10 h-10 rounded-xl' : 'w-9 h-9 rounded-lg'
  const iconClass = size === 'md' ? 'w-5 h-5' : 'w-4 h-4'

  return (
    <div
      className={`${boxClass} bg-lunuba-bg border border-lunuba-border flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          className={`${iconClass} object-contain`}
          onError={() => setFailed(true)}
        />
      ) : (
        <Globe className={`${iconClass} text-lunuba-muted`} />
      )}
    </div>
  )
}

export const BookmarkProView: React.FC = () => {
  const { activeProfileId, profiles, bookmarksData, setBookmarksData } = useBrowserStore()
  const activeProfile = profiles.find((p) => p.id === activeProfileId)

  const categories = bookmarksData?.categories ?? []
  const bookmarks = bookmarksData?.bookmarks ?? []
  const linkStatuses = bookmarksData?.linkStatuses ?? {}
  const viewMode = bookmarksData?.viewMode ?? 'grid'

  const [selectedCategoryId, setSelectedCategoryId] = useState<SelectedFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('newest')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [draggedBookmarkId, setDraggedBookmarkId] = useState<string | null>(null)
  const [dropTargetId, setDropTargetId] = useState<string | null>(null)

  // Local transient checking indicator per normalized URL
  const [checkingUrls, setCheckingUrls] = useState<Record<string, boolean>>({})

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const showToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = crypto.randomUUID()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }, [])

  // Modals state
  const [bookmarkModalOpen, setBookmarkModalOpen] = useState(false)
  const [editingBookmark, setEditingBookmark] = useState<BookmarkItem | null>(null)
  const [bmUrl, setBmUrl] = useState('')
  const [bmTitle, setBmTitle] = useState('')
  const [bmCategoryId, setBmCategoryId] = useState<string>('')

  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<BookmarkCategory | null>(null)
  const [catTitle, setCatTitle] = useState('')
  const [catParentId, setCatParentId] = useState<string>('')
  const [catColor, setCatColor] = useState<string>(LUMINA_CATEGORY_COLORS[0])
  const [returnToBookmarkModal, setReturnToBookmarkModal] = useState(false)

  const [deletingCategory, setDeletingCategory] = useState<BookmarkCategory | null>(null)
  const [deleteCatMode, setDeleteCatMode] = useState<'move' | 'delete'>('move')

  const [importModalOpen, setImportModalOpen] = useState(false)
  const [isFileDragActive, setIsFileDragActive] = useState(false)

  const [checkModalOpen, setCheckModalOpen] = useState(false)
  const [checkScope, setCheckScope] = useState<'all' | 'current'>('all')
  const [isBatchChecking, setIsBatchChecking] = useState(false)
  const [batchProgress, setBatchProgress] = useState({
    completed: 0,
    total: 0,
    online: 0,
    broken: 0,
    currentUrl: '',
    statusText: 'Pronto para iniciar'
  })
  const cancelBatchRef = useRef(false)

  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)

  const searchInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Reset selected category if switching profile and current category doesn't belong to new profile
  useEffect(() => {
    if (
      selectedCategoryId !== 'ALL' &&
      selectedCategoryId !== 'UNCATEGORIZED' &&
      selectedCategoryId !== 'DUPLICATES' &&
      selectedCategoryId !== 'BROKEN' &&
      !categories.some((c) => c.id === selectedCategoryId)
    ) {
      setSelectedCategoryId('ALL')
    }
  }, [activeProfileId, categories, selectedCategoryId])

  // Keyboard shortcuts inside BookmarkPro ('/' focuses search, 'Esc' closes modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const tag = (document.activeElement?.tagName || '').toUpperCase()
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if (e.key === 'Escape') {
        if (confirmDialog) setConfirmDialog(null)
        else if (categoryModalOpen) setCategoryModalOpen(false)
        else if (bookmarkModalOpen) setBookmarkModalOpen(false)
        else if (deletingCategory) setDeletingCategory(null)
        else if (importModalOpen) setImportModalOpen(false)
        else if (checkModalOpen && !isBatchChecking) setCheckModalOpen(false)
        setMobileSidebarOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    confirmDialog,
    categoryModalOpen,
    bookmarkModalOpen,
    deletingCategory,
    importModalOpen,
    checkModalOpen,
    isBatchChecking
  ])

  // Category lookup map
  const categoryMap = useMemo(() => {
    const map = new Map<string, BookmarkCategory>()
    for (const c of categories) map.set(c.id, c)
    return map
  }, [categories])

  // Duplicate URL detection
  const duplicateUrlSet = useMemo(() => {
    const counts = new Map<string, number>()
    for (const bm of bookmarks) {
      const norm = normalizeUrlKey(bm.url)
      if (norm) counts.set(norm, (counts.get(norm) || 0) + 1)
    }
    const dups = new Set<string>()
    counts.forEach((count, norm) => {
      if (count > 1) dups.add(norm)
    })
    return dups
  }, [bookmarks])

  const duplicateBookmarksCount = useMemo(
    () => bookmarks.filter((b) => duplicateUrlSet.has(normalizeUrlKey(b.url))).length,
    [bookmarks, duplicateUrlSet]
  )

  const uncategorizedCount = useMemo(
    () => bookmarks.filter((b) => !b.categoryId || !categoryMap.has(b.categoryId)).length,
    [bookmarks, categoryMap]
  )

  const brokenBookmarksCount = useMemo(
    () =>
      bookmarks.filter((b) => linkStatuses[normalizeUrlKey(b.url)]?.status === 'broken').length,
    [bookmarks, linkStatuses]
  )

  const onlineBookmarksCount = useMemo(
    () =>
      bookmarks.filter((b) => linkStatuses[normalizeUrlKey(b.url)]?.status === 'online').length,
    [bookmarks, linkStatuses]
  )

  // Auto-fallback if DUPLICATES or BROKEN filter becomes empty
  useEffect(() => {
    if (selectedCategoryId === 'DUPLICATES' && duplicateBookmarksCount === 0) {
      setSelectedCategoryId('ALL')
    } else if (selectedCategoryId === 'BROKEN' && brokenBookmarksCount === 0) {
      setSelectedCategoryId('ALL')
    }
  }, [selectedCategoryId, duplicateBookmarksCount, brokenBookmarksCount])

  // Filtered + sorted bookmarks
  const filteredBookmarks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()

    const list = bookmarks.filter((bm) => {
      const norm = normalizeUrlKey(bm.url)
      const isDup = duplicateUrlSet.has(norm)
      const isBroken = linkStatuses[norm]?.status === 'broken'
      const cat = bm.categoryId ? categoryMap.get(bm.categoryId) : undefined
      const catName = cat?.fullPath || 'Sem Categoria'

      let matchesCat = false
      if (selectedCategoryId === 'ALL') matchesCat = true
      else if (selectedCategoryId === 'UNCATEGORIZED') matchesCat = !cat
      else if (selectedCategoryId === 'DUPLICATES') matchesCat = isDup
      else if (selectedCategoryId === 'BROKEN') matchesCat = isBroken
      else matchesCat = bm.categoryId === selectedCategoryId

      const matchesQuery =
        !q ||
        bm.title.toLowerCase().includes(q) ||
        bm.url.toLowerCase().includes(q) ||
        catName.toLowerCase().includes(q)

      return matchesCat && matchesQuery
    })

    if (selectedCategoryId === 'DUPLICATES') {
      list.sort((a, b) => normalizeUrlKey(a.url).localeCompare(normalizeUrlKey(b.url)))
    } else {
      list.sort((a, b) => {
        if (sortBy === 'newest') return (b.createdAt || 0) - (a.createdAt || 0)
        if (sortBy === 'oldest') return (a.createdAt || 0) - (b.createdAt || 0)
        if (sortBy === 'az') return a.title.localeCompare(b.title)
        if (sortBy === 'za') return b.title.localeCompare(a.title)
        return 0
      })
    }

    return list
  }, [
    bookmarks,
    searchQuery,
    selectedCategoryId,
    duplicateUrlSet,
    linkStatuses,
    categoryMap,
    sortBy
  ])

  // Header metadata for current view
  const currentViewMeta = useMemo(() => {
    if (selectedCategoryId === 'ALL') {
      return { title: 'Todos os Favoritos', color: '#D8A71C' }
    }
    if (selectedCategoryId === 'UNCATEGORIZED') {
      return { title: 'Sem Categoria', color: '#8C887E' }
    }
    if (selectedCategoryId === 'DUPLICATES') {
      return { title: 'Links Duplicados', color: '#D97706' }
    }
    if (selectedCategoryId === 'BROKEN') {
      return { title: 'Links Quebrados ou Inacessíveis', color: '#E11D48' }
    }
    const cat = categoryMap.get(selectedCategoryId)
    return {
      title: cat?.fullPath || 'Categoria',
      color: cat?.color || '#D8A71C'
    }
  }, [selectedCategoryId, categoryMap])

  // --- ACTIONS ---
  const handleOpenBookmarkInNewTab = (url: string): void => {
    void window.lunuba.tabs.create(url)
  }

  const handleCopyUrl = async (url: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url)
      showToast('URL copiada para a área de transferência!')
    } catch {
      showToast('Não foi possível copiar a URL.', 'error')
    }
  }

  const handleSetViewMode = async (mode: 'grid' | 'list'): Promise<void> => {
    const updated = await window.lunuba.bookmarks.setViewMode(activeProfileId, mode)
    setBookmarksData(updated)
  }

  // Open Bookmark Modal
  const openBookmarkModal = (bm?: BookmarkItem): void => {
    if (bm) {
      setEditingBookmark(bm)
      setBmUrl(bm.url)
      setBmTitle(bm.title)
      setBmCategoryId(bm.categoryId && categoryMap.has(bm.categoryId) ? bm.categoryId : '')
    } else {
      setEditingBookmark(null)
      setBmUrl('')
      setBmTitle('')
      const defaultCat =
        selectedCategoryId !== 'ALL' &&
        selectedCategoryId !== 'UNCATEGORIZED' &&
        selectedCategoryId !== 'DUPLICATES' &&
        selectedCategoryId !== 'BROKEN'
          ? selectedCategoryId
          : categories[0]?.id || ''
      setBmCategoryId(defaultCat)
    }
    setBookmarkModalOpen(true)
  }

  const handleSaveBookmark = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!bmUrl.trim() || !bmTitle.trim()) {
      showToast('Preencha a URL e o título do favorito.', 'error')
      return
    }
    const updated = await window.lunuba.bookmarks.saveItem(activeProfileId, {
      id: editingBookmark?.id,
      url: bmUrl.trim(),
      title: bmTitle.trim(),
      categoryId: bmCategoryId || null,
      favicon: editingBookmark?.favicon
    })
    setBookmarksData(updated)
    setBookmarkModalOpen(false)
    showToast(editingBookmark ? 'Favorito atualizado com sucesso!' : 'Favorito salvo com sucesso!')
  }

  const handleDeleteBookmark = (bm: BookmarkItem): void => {
    setConfirmDialog({
      title: 'Remover Favorito',
      message: `Deseja remover este favorito do perfil "${activeProfile?.name || 'atual'}"?`,
      confirmText: 'Sim, Remover',
      confirmType: 'danger',
      itemTitle: bm.title,
      itemUrl: formatDisplayUrl(bm.url),
      itemFavicon: getFaviconForUrl(bm.url, bm.favicon),
      onConfirm: async () => {
        const updated = await window.lunuba.bookmarks.deleteItems(activeProfileId, [bm.id])
        setBookmarksData(updated)
        showToast('Favorito removido.', 'info')
      }
    })
  }

  // Category Modal
  const openCategoryModal = (cat?: BookmarkCategory, fromBookmarkModal = false): void => {
    setReturnToBookmarkModal(fromBookmarkModal)
    if (cat) {
      setEditingCategory(cat)
      setCatTitle(cat.title)
      setCatParentId(cat.parentId || '')
      setCatColor(cat.color || LUMINA_CATEGORY_COLORS[0])
    } else {
      setEditingCategory(null)
      setCatTitle('')
      const defaultParent =
        !fromBookmarkModal &&
        selectedCategoryId !== 'ALL' &&
        selectedCategoryId !== 'UNCATEGORIZED' &&
        selectedCategoryId !== 'DUPLICATES' &&
        selectedCategoryId !== 'BROKEN'
          ? selectedCategoryId
          : ''
      setCatParentId(defaultParent)
      setCatColor(LUMINA_CATEGORY_COLORS[categories.length % LUMINA_CATEGORY_COLORS.length])
    }
    setCategoryModalOpen(true)
  }

  const handleSaveCategory = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    if (!catTitle.trim()) {
      showToast('Digite o nome da pasta/categoria.', 'error')
      return
    }
    const { data, savedCategory } = await window.lunuba.bookmarks.saveCategory(activeProfileId, {
      id: editingCategory?.id,
      title: catTitle.trim(),
      parentId: catParentId || null,
      color: catColor
    })
    setBookmarksData(data)
    setCategoryModalOpen(false)
    showToast(editingCategory ? 'Pasta atualizada!' : 'Pasta criada com sucesso!')

    if (returnToBookmarkModal) {
      setBmCategoryId(savedCategory.id)
      setReturnToBookmarkModal(false)
    }
  }

  const handleConfirmDeleteCategory = async (): Promise<void> => {
    if (!deletingCategory) return
    const targetId = deletingCategory.id
    const updated = await window.lunuba.bookmarks.deleteCategory(
      activeProfileId,
      targetId,
      deleteCatMode
    )
    setBookmarksData(updated)
    if (selectedCategoryId === targetId) {
      setSelectedCategoryId('ALL')
    }
    setDeletingCategory(null)
    showToast(
      deleteCatMode === 'move'
        ? 'Pasta excluída e favoritos mantidos!'
        : 'Pasta e favoritos excluídos!',
      'info'
    )
  }

  // Drag & Drop bookmark -> folder
  const handleDropOnCategory = async (targetCatId: string | null): Promise<void> => {
    setDropTargetId(null)
    if (!draggedBookmarkId) return
    const bm = bookmarks.find((b) => b.id === draggedBookmarkId)
    setDraggedBookmarkId(null)
    if (!bm || bm.categoryId === targetCatId) return

    const updated = await window.lunuba.bookmarks.moveItem(activeProfileId, bm.id, targetCatId)
    setBookmarksData(updated)
    const destName = targetCatId ? categoryMap.get(targetCatId)?.title || 'Pasta' : 'Sem Categoria'
    showToast(`Movido para "${destName}"!`)
  }

  // Clean duplicates
  const handleCleanDuplicates = (): void => {
    const seen = new Set<string>()
    const toRemoveIds: string[] = []
    for (const bm of bookmarks) {
      const norm = normalizeUrlKey(bm.url)
      if (!norm) continue
      if (seen.has(norm)) {
        toRemoveIds.push(bm.id)
      } else {
        seen.add(norm)
      }
    }

    if (toRemoveIds.length === 0) {
      showToast('Nenhum link duplicado encontrado.', 'info')
      return
    }

    setConfirmDialog({
      title: 'Limpar Favoritos Duplicados',
      message: `Serão removidas ${toRemoveIds.length} cópias repetidas neste perfil, mantendo 1 exemplar original de cada link. Deseja continuar?`,
      confirmText: `Remover ${toRemoveIds.length} Duplicados`,
      confirmType: 'warning',
      onConfirm: async () => {
        const updated = await window.lunuba.bookmarks.deleteItems(activeProfileId, toRemoveIds)
        setBookmarksData(updated)
        if (selectedCategoryId === 'DUPLICATES') setSelectedCategoryId('ALL')
        showToast(`${toRemoveIds.length} duplicados removidos com sucesso!`)
      }
    })
  }

  // Single Link Check
  const handleCheckSingleBookmark = async (bm: BookmarkItem): Promise<void> => {
    const norm = normalizeUrlKey(bm.url)
    setCheckingUrls((prev) => ({ ...prev, [norm]: true }))
    try {
      const res = await window.lunuba.bookmarks.checkUrl(activeProfileId, bm.url)
      if (res.status === 'online') {
        showToast(`"${bm.title}" está online (${res.code})!`, 'success')
      } else {
        showToast(`"${bm.title}" parece inacessível (${res.code}).`, 'error')
      }
    } finally {
      setCheckingUrls((prev) => {
        const next = { ...prev }
        delete next[norm]
        return next
      })
    }
  }

  // Batch Link Checker Modal
  const isSpecificFolderSelected =
    selectedCategoryId !== 'ALL' &&
    selectedCategoryId !== 'UNCATEGORIZED' &&
    selectedCategoryId !== 'DUPLICATES' &&
    selectedCategoryId !== 'BROKEN'

  const currentFolderCount = isSpecificFolderSelected
    ? bookmarks.filter((b) => b.categoryId === selectedCategoryId).length
    : 0

  const openCheckLinksModal = (): void => {
    if (!isSpecificFolderSelected || currentFolderCount === 0) {
      setCheckScope('all')
    }
    setBatchProgress({
      completed: onlineBookmarksCount + brokenBookmarksCount,
      total: bookmarks.length,
      online: onlineBookmarksCount,
      broken: brokenBookmarksCount,
      currentUrl: '',
      statusText: 'Pronto para iniciar verificação'
    })
    setCheckModalOpen(true)
  }

  const handleStartOrStopBatchCheck = async (): Promise<void> => {
    if (isBatchChecking) {
      cancelBatchRef.current = true
      return
    }

    const targets =
      checkScope === 'current' && isSpecificFolderSelected
        ? bookmarks.filter((b) => b.categoryId === selectedCategoryId)
        : [...bookmarks]

    if (targets.length === 0) {
      showToast('Nenhum favorito encontrado para verificar.', 'info')
      return
    }

    setIsBatchChecking(true)
    cancelBatchRef.current = false

    let completed = 0
    let online = 0
    let broken = 0
    const total = targets.length

    setBatchProgress({
      completed: 0,
      total,
      online: 0,
      broken: 0,
      currentUrl: targets[0].url,
      statusText: `Verificando 0 de ${total}...`
    })

    const CONCURRENCY = 4
    let idx = 0

    const worker = async (): Promise<void> => {
      while (idx < targets.length && !cancelBatchRef.current) {
        const bm = targets[idx++]
        if (!bm) break
        const norm = normalizeUrlKey(bm.url)
        setCheckingUrls((prev) => ({ ...prev, [norm]: true }))
        setBatchProgress((prev) => ({ ...prev, currentUrl: bm.url }))

        const res: BookmarkLinkStatus = await window.lunuba.bookmarks.checkUrl(
          activeProfileId,
          bm.url
        )

        setCheckingUrls((prev) => {
          const next = { ...prev }
          delete next[norm]
          return next
        })

        completed++
        if (res.status === 'online') online++
        else broken++

        setBatchProgress({
          completed,
          total,
          online,
          broken,
          currentUrl: bm.url,
          statusText: `Verificando link ${completed} de ${total}...`
        })
      }
    }

    const workers: Promise<void>[] = []
    for (let i = 0; i < Math.min(CONCURRENCY, targets.length); i++) {
      workers.push(worker())
    }
    await Promise.all(workers)

    setIsBatchChecking(false)
    if (cancelBatchRef.current) {
      setBatchProgress((prev) => ({
        ...prev,
        currentUrl: '',
        statusText: `Verificação interrompida (${completed} de ${total} verificados)`
      }))
      showToast('Verificação interrompida.', 'info')
    } else {
      setBatchProgress((prev) => ({
        ...prev,
        currentUrl: '',
        statusText: 'Verificação concluída com sucesso!'
      }))
      showToast(`Diagnóstico concluído: ${online} online, ${broken} com problemas.`)
    }
  }

  const handleClearDiagnostics = async (): Promise<void> => {
    const updated = await window.lunuba.bookmarks.clearStatuses(activeProfileId)
    setBookmarksData(updated)
    setBatchProgress({
      completed: 0,
      total: bookmarks.length,
      online: 0,
      broken: 0,
      currentUrl: '',
      statusText: 'Diagnósticos limpos'
    })
    showToast('Diagnósticos anteriores limpos.', 'info')
  }

  // Sample data loader (preserved from BookmarkPro)
  const handleLoadSampleData = async (): Promise<void> => {
    const defaultCatName = categories[0]?.title || 'Favoritos Rápidos'
    const samples = [
      { title: 'GitHub — Onde o mundo constrói software', url: 'https://github.com', categoryName: defaultCatName },
      { title: 'MDN Web Docs (Mozilla)', url: 'https://developer.mozilla.org/pt-BR/', categoryName: defaultCatName },
      { title: 'Tailwind CSS — Documentação', url: 'https://tailwindcss.com/docs', categoryName: defaultCatName },
      { title: 'Figma — Design Colaborativo', url: 'https://www.figma.com', categoryName: defaultCatName },
      { title: 'Notion — Workspace Tudo-em-Um', url: 'https://www.notion.so', categoryName: defaultCatName },
      { title: 'Google Drive', url: 'https://drive.google.com', categoryName: defaultCatName },
      { title: 'Hacker News', url: 'https://news.ycombinator.com', categoryName: defaultCatName },
      { title: 'GitHub (Duplicado de Teste)', url: 'https://github.com', categoryName: defaultCatName }
    ]
    const updated = await window.lunuba.bookmarks.importBatch(activeProfileId, {
      bookmarks: samples
    })
    setBookmarksData(updated)
    showToast('Dados de exemplo carregados neste perfil!')
  }

  // Import HTML (Netscape Bookmark format with folder detection!) & JSON
  const processImportedFile = (file: File): void => {
    const reader = new FileReader()
    reader.onload = async (ev) => {
      const content = String(ev.target?.result || '')
      if (!content) return

      if (file.name.toLowerCase().endsWith('.json')) {
        try {
          const parsed = JSON.parse(content)
          const rawCategories = Array.isArray(parsed.categories) ? parsed.categories : []
          const rawBookmarks = Array.isArray(parsed.bookmarks)
            ? parsed.bookmarks
            : Array.isArray(parsed)
              ? parsed
              : []

          if (rawBookmarks.length === 0) {
            showToast('Nenhum favorito encontrado no arquivo JSON.', 'error')
            return
          }

          const updated = await window.lunuba.bookmarks.importBatch(activeProfileId, {
            categories: rawCategories.map((c: { id?: string; title?: string; color?: string }) => ({
              id: c.id,
              title: c.title || 'Importados',
              color: c.color
            })),
            bookmarks: rawBookmarks.map(
              (b: {
                title?: string
                url?: string
                categoryId?: string
                parentId?: string
                categoryName?: string
                createdAt?: number
              }) => ({
                title: b.title || b.url || 'Favorito',
                url: b.url || '',
                categoryId: b.categoryId || b.parentId || null,
                categoryName: b.categoryName,
                createdAt: b.createdAt
              })
            )
          })
          setBookmarksData(updated)
          setImportModalOpen(false)
          showToast(`${rawBookmarks.length} favoritos importados do JSON!`)
        } catch {
          showToast('Arquivo JSON inválido.', 'error')
        }
      } else {
        try {
          const parser = new DOMParser()
          const doc = parser.parseFromString(content, 'text/html')
          const anchors = Array.from(doc.querySelectorAll('a'))
          if (anchors.length === 0) {
            showToast('Nenhum favorito encontrado no arquivo HTML.', 'error')
            return
          }

          const extracted = anchors
            .map((a) => {
              const url = a.getAttribute('href') || ''
              const title = (a.textContent || '').trim() || url
              // Detect enclosing Netscape <DL> folder <H3>
              let folderName = ''
              const dl = a.closest('dl')
              if (dl && dl.previousElementSibling?.tagName === 'H3') {
                const h3Text = (dl.previousElementSibling.textContent || '').trim()
                if (
                  h3Text &&
                  !/^(barra de favoritos|bookmarks bar|favoritos|bookmarks)$/i.test(h3Text)
                ) {
                  folderName = h3Text
                }
              }
              return { title, url, categoryName: folderName || undefined }
            })
            .filter((item) => /^https?:\/\//i.test(item.url))

          if (extracted.length === 0) {
            showToast('Nenhum link HTTP/HTTPS válido encontrado no HTML.', 'error')
            return
          }

          const updated = await window.lunuba.bookmarks.importBatch(activeProfileId, {
            bookmarks: extracted
          })
          setBookmarksData(updated)
          setImportModalOpen(false)
          showToast(`${extracted.length} favoritos importados com sucesso!`)
        } catch {
          showToast('Erro ao importar arquivo HTML.', 'error')
        }
      }
    }
    reader.readAsText(file)
  }

  const triggerDownload = (content: string, filename: string, mimeType: string): void => {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const handleExportHTML = (): void => {
    const esc = (s: string): string =>
      s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m] || m)

    let html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<!-- Exported by Lumina BookmarkPro -->\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks (${esc(activeProfile?.name || activeProfileId)})</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n`

    for (const cat of categories) {
      const catBms = bookmarks.filter((b) => b.categoryId === cat.id)
      if (catBms.length === 0) continue
      html += `  <DT><H3>${esc(cat.title)}</H3>\n  <DL><p>\n`
      for (const bm of catBms) {
        const addDate = Math.floor((bm.createdAt || Date.now()) / 1000)
        html += `    <DT><A HREF="${esc(bm.url)}" ADD_DATE="${addDate}">${esc(bm.title)}</A>\n`
      }
      html += `  </DL><p>\n`
    }

    const uncatBms = bookmarks.filter((b) => !b.categoryId || !categoryMap.has(b.categoryId))
    for (const bm of uncatBms) {
      const addDate = Math.floor((bm.createdAt || Date.now()) / 1000)
      html += `  <DT><A HREF="${esc(bm.url)}" ADD_DATE="${addDate}">${esc(bm.title)}</A>\n`
    }
    html += `</DL><p>\n`

    const slug = (activeProfile?.name || activeProfileId).toLowerCase()
    triggerDownload(
      html,
      `favoritos_lumina_${slug}_${new Date().toISOString().slice(0, 10)}.html`,
      'text/html'
    )
    showToast('Arquivo HTML exportado com sucesso!')
  }

  const handleExportJSON = (): void => {
    const slug = (activeProfile?.name || activeProfileId).toLowerCase()
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        profile: activeProfile?.name || activeProfileId,
        categories,
        bookmarks
      },
      null,
      2
    )
    triggerDownload(
      payload,
      `backup_bookmarkpro_${slug}_${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    )
    showToast('Backup JSON exportado com sucesso!')
  }

  const handleClearAllBookmarks = (): void => {
    setConfirmDialog({
      title: 'Limpar Favoritos do Perfil',
      message: `ATENÇÃO: Deseja remover todos os ${bookmarks.length} favoritos do perfil "${activeProfile?.name || activeProfileId}"? Esta ação não afeta os outros perfis, mas é irreversível.`,
      confirmText: 'Sim, Limpar Tudo',
      confirmType: 'danger',
      onConfirm: async () => {
        const updated = await window.lunuba.bookmarks.clearAll(activeProfileId)
        setBookmarksData(updated)
        setImportModalOpen(false)
        showToast('Todos os favoritos deste perfil foram removidos.', 'info')
      }
    })
  }

  const renderLinkBadge = (url: string): React.ReactNode => {
    const norm = normalizeUrlKey(url)
    if (checkingUrls[norm]) {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[0.65rem] font-medium bg-lunuba-goldSoft text-[#9A740E] border border-lunuba-gold/30 animate-pulse shrink-0"
          title="Verificando integridade do link..."
        >
          <span className="w-1.5 h-1.5 rounded-full bg-lunuba-gold" />
          Checando...
        </span>
      )
    }

    const st = linkStatuses[norm]
    if (!st) return null

    if (st.status === 'online') {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[0.65rem] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0"
          title={`Link online (${st.code || '200'})`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Online
        </span>
      )
    }

    if (st.status === 'broken') {
      const label = st.code ? `Quebrado (${st.code})` : 'Quebrado'
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[0.65rem] font-semibold bg-rose-50 text-rose-700 border border-rose-200/70 shrink-0"
          title={st.error || 'Link inacessível ou fora do ar'}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          {label}
        </span>
      )
    }
    return null
  }

  const batchPct =
    batchProgress.total > 0
      ? Math.round((batchProgress.completed / batchProgress.total) * 100)
      : 0

  return (
    <div className="h-full w-full flex flex-col bg-lunuba-bg text-lunuba-ink overflow-hidden select-none">
      {/* Top Action Bar */}
      <div className="bg-lunuba-bg border-b border-lunuba-border px-4 py-3 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setMobileSidebarOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink transition-colors"
            aria-label="Abrir pastas"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-lunuba-ink flex items-center justify-center text-lunuba-goldLight shadow-sm">
              <Bookmark className="w-4 h-4 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif font-semibold text-base text-lunuba-ink leading-tight">
                  Favorito{' '}
                  <span className="font-sans text-[0.7rem] font-normal text-lunuba-muted/75">
                    by BookmarkPro
                  </span>
                </h1>
                {activeProfile && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[0.68rem] font-medium bg-lunuba-surface border border-lunuba-border text-lunuba-ink">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: activeProfile.color }}
                    />
                    {activeProfile.name}
                  </span>
                )}
              </div>
              <p className="text-[0.7rem] text-lunuba-muted hidden sm:block">
                Organizador inteligente de favoritos por perfil
              </p>
            </div>
          </div>
        </div>

        {/* Search Input */}
        <div className="flex-1 max-w-lg relative">
          <Search className="w-3.5 h-3.5 text-lunuba-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por título, URL ou pasta... (Atalho: /)"
            className="w-full pl-9 pr-8 py-2 bg-white border border-lunuba-border focus:border-lunuba-gold focus:ring-2 focus:ring-lunuba-gold/20 rounded-xl text-xs text-lunuba-ink placeholder:text-lunuba-muted/70 outline-none transition-all select-text"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('')
                searchInputRef.current?.focus()
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-lunuba-muted hover:text-lunuba-ink"
              aria-label="Limpar busca"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {duplicateUrlSet.size > 0 && (
            <button
              onClick={handleCleanDuplicates}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#9A740E] bg-lunuba-goldSoft border border-lunuba-gold/40 hover:bg-[#F8ECC2] rounded-xl transition-all"
              title="Remover URLs duplicadas mantendo 1 cópia"
            >
              <CopyCheck className="w-3.5 h-3.5 text-lunuba-gold" />
              <span className="hidden xl:inline">
                Limpar Duplicados ({duplicateUrlSet.size})
              </span>
            </button>
          )}

          <button
            onClick={openCheckLinksModal}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-lunuba-ink bg-white border border-lunuba-border hover:bg-lunuba-surface rounded-xl transition-all"
            title="Verificar se os links salvos estão online ou quebrados"
          >
            <Activity className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden md:inline">Verificar Links</span>
          </button>

          <button
            onClick={() => setImportModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-lunuba-ink bg-white border border-lunuba-border hover:bg-lunuba-surface rounded-xl transition-all"
            title="Importar ou Exportar Favoritos"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-lunuba-muted" />
            <span className="hidden md:inline">Importar / Exportar</span>
          </button>

          <button
            onClick={() => openBookmarkModal()}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-lunuba-bg bg-lunuba-ink hover:bg-[#2E2C27] rounded-xl shadow-sm transition-all"
          >
            <Plus className="w-3.5 h-3.5 text-lunuba-goldLight" />
            <span className="hidden sm:inline">Novo Favorito</span>
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {mobileSidebarOpen && (
          <div
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 bg-black/25 backdrop-blur-[1px] z-20 lg:hidden"
          />
        )}

        {/* Categories Sidebar */}
        <aside
          className={`absolute lg:static inset-y-0 left-0 w-64 xl:w-72 bg-lunuba-surface/65 backdrop-blur-md border-r border-lunuba-border flex flex-col z-30 transform transition-transform duration-200 ${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="p-3.5 border-b border-lunuba-border/80 space-y-1">
            <p className="px-2.5 text-[0.65rem] font-semibold uppercase tracking-wider text-lunuba-muted mb-1.5">
              Visão Geral
            </p>

            <button
              onClick={() => {
                setSelectedCategoryId('ALL')
                setMobileSidebarOpen(false)
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                selectedCategoryId === 'ALL'
                  ? 'bg-white border-lunuba-border text-lunuba-ink font-semibold shadow-sm'
                  : 'border-transparent text-lunuba-muted hover:bg-lunuba-surfaceHover/70 hover:text-lunuba-ink font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Layers className="w-3.5 h-3.5 text-lunuba-gold" />
                <span>Todos os Favoritos</span>
              </span>
              <span
                className={`text-[0.68rem] font-semibold px-2 py-0.5 rounded-full ${
                  selectedCategoryId === 'ALL'
                    ? 'bg-lunuba-goldSoft text-[#9A740E]'
                    : 'bg-lunuba-surfaceHover text-lunuba-muted'
                }`}
              >
                {bookmarks.length}
              </span>
            </button>

            <button
              onClick={() => {
                setSelectedCategoryId('UNCATEGORIZED')
                setMobileSidebarOpen(false)
              }}
              onDragOver={(e) => {
                e.preventDefault()
                setDropTargetId('UNCATEGORIZED')
              }}
              onDragLeave={() => setDropTargetId(null)}
              onDrop={(e) => {
                e.preventDefault()
                void handleDropOnCategory(null)
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                dropTargetId === 'UNCATEGORIZED'
                  ? 'ring-2 ring-lunuba-gold bg-lunuba-goldSoft border-lunuba-gold'
                  : selectedCategoryId === 'UNCATEGORIZED'
                    ? 'bg-white border-lunuba-border text-lunuba-ink font-semibold shadow-sm'
                    : 'border-transparent text-lunuba-muted hover:bg-lunuba-surfaceHover/70 hover:text-lunuba-ink font-medium'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Inbox className="w-3.5 h-3.5" />
                <span>Sem Categoria</span>
              </span>
              <span className="text-[0.68rem] font-semibold px-2 py-0.5 rounded-full bg-lunuba-surfaceHover text-lunuba-muted">
                {uncategorizedCount}
              </span>
            </button>

            {duplicateBookmarksCount > 0 && (
              <button
                onClick={() => {
                  setSelectedCategoryId('DUPLICATES')
                  setMobileSidebarOpen(false)
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                  selectedCategoryId === 'DUPLICATES'
                    ? 'bg-lunuba-goldSoft border-lunuba-gold/50 text-[#7A5B08] font-semibold shadow-sm'
                    : 'border-transparent bg-lunuba-goldSoft/60 text-[#9A740E] hover:bg-lunuba-goldSoft font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Copy className="w-3.5 h-3.5 text-lunuba-gold" />
                  <span>Links Duplicados</span>
                </span>
                <span className="text-[0.68rem] font-semibold px-2 py-0.5 rounded-full bg-lunuba-gold/20 text-[#7A5B08]">
                  {duplicateBookmarksCount}
                </span>
              </button>
            )}

            {brokenBookmarksCount > 0 && (
              <button
                onClick={() => {
                  setSelectedCategoryId('BROKEN')
                  setMobileSidebarOpen(false)
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all border ${
                  selectedCategoryId === 'BROKEN'
                    ? 'bg-rose-100/80 border-rose-300 text-rose-900 font-semibold shadow-sm'
                    : 'border-transparent bg-rose-50/80 text-rose-800 hover:bg-rose-100/70 font-medium'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <AlertOctagon className="w-3.5 h-3.5 text-rose-600" />
                  <span>Links Quebrados</span>
                </span>
                <span className="text-[0.68rem] font-semibold px-2 py-0.5 rounded-full bg-rose-200/80 text-rose-900">
                  {brokenBookmarksCount}
                </span>
              </button>
            )}
          </div>

          {/* Folders Header */}
          <div className="px-4 pt-3.5 pb-1.5 flex items-center justify-between">
            <p className="text-[0.65rem] font-semibold uppercase tracking-wider text-lunuba-muted">
              Pastas do Perfil
            </p>
            <button
              onClick={() => openCategoryModal()}
              className="px-2 py-1 rounded-lg text-[0.7rem] font-semibold text-[#9A740E] hover:bg-lunuba-goldSoft flex items-center gap-1 transition-colors"
              title="Criar nova pasta"
            >
              <FolderPlus className="w-3.5 h-3.5 text-lunuba-gold" />
              <span>Nova</span>
            </button>
          </div>

          {/* Folders List */}
          <div className="flex-1 overflow-y-auto px-3.5 pb-3 space-y-1">
            {categories.length === 0 ? (
              <p className="text-xs text-lunuba-muted text-center py-6">
                Nenhuma pasta criada ainda.
              </p>
            ) : (
              categories.map((cat) => {
                const count = bookmarks.filter((b) => b.categoryId === cat.id).length
                const isSelected = selectedCategoryId === cat.id
                const isDropTarget = dropTargetId === cat.id

                return (
                  <div
                    key={cat.id}
                    onClick={() => {
                      setSelectedCategoryId(cat.id)
                      setMobileSidebarOpen(false)
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDropTargetId(cat.id)
                    }}
                    onDragLeave={() => setDropTargetId(null)}
                    onDrop={(e) => {
                      e.preventDefault()
                      void handleDropOnCategory(cat.id)
                    }}
                    className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition-all border ${
                      isDropTarget
                        ? 'ring-2 ring-lunuba-gold bg-lunuba-goldSoft border-lunuba-gold'
                        : isSelected
                          ? 'bg-white border-lunuba-border text-lunuba-ink font-semibold shadow-sm'
                          : 'border-transparent text-lunuba-muted hover:bg-lunuba-surfaceHover/70 hover:text-lunuba-ink font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate" title={cat.fullPath}>
                        {cat.parentId ? cat.fullPath : cat.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[0.68rem] px-2 py-0.5 rounded-full group-hover:hidden ${
                          isSelected
                            ? 'bg-lunuba-goldSoft text-[#9A740E] font-semibold'
                            : 'bg-lunuba-surfaceHover text-lunuba-muted'
                        }`}
                      >
                        {count}
                      </span>
                      <div className="hidden group-hover:flex items-center gap-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            openCategoryModal(cat)
                          }}
                          className="p-1 rounded-md text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface"
                          title="Editar pasta"
                          aria-label={`Editar pasta ${cat.title}`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setDeleteCatMode('move')
                            setDeletingCategory(cat)
                          }}
                          className="p-1 rounded-md text-lunuba-muted hover:text-rose-600 hover:bg-rose-50"
                          title="Excluir pasta"
                          aria-label={`Excluir pasta ${cat.title}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Sidebar Footer */}
          <div className="p-3.5 border-t border-lunuba-border/80 bg-lunuba-surface/80 space-y-2">
            <p className="text-[0.68rem] text-lunuba-muted px-1">
              Dica: arraste qualquer favorito para uma pasta.
            </p>
            <button
              onClick={() => void handleLoadSampleData()}
              className="w-full py-2 px-3 text-xs font-medium text-lunuba-ink bg-white border border-lunuba-border hover:border-lunuba-gold rounded-xl flex items-center justify-center gap-1.5 transition-all"
            >
              <Sparkles className="w-3.5 h-3.5 text-lunuba-gold" />
              <span>Carregar Dados de Exemplo</span>
            </button>
          </div>
        </aside>

        {/* Bookmarks Workspace */}
        <section className="flex-1 flex flex-col min-w-0 overflow-hidden bg-lunuba-bg">
          {/* Sub-header */}
          <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-lunuba-border/70 bg-lunuba-surface/35 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: currentViewMeta.color }}
              />
              <h2 className="font-serif text-base font-semibold text-lunuba-ink truncate">
                {currentViewMeta.title}
              </h2>
              <span className="text-[0.7rem] font-medium text-lunuba-muted bg-lunuba-surface border border-lunuba-border px-2.5 py-0.5 rounded-full shrink-0">
                {filteredBookmarks.length}{' '}
                {filteredBookmarks.length === 1 ? 'item' : 'itens'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Ordenar favoritos"
                className="text-xs font-medium text-lunuba-ink bg-white border border-lunuba-border focus:border-lunuba-gold rounded-xl px-3 py-1.5 outline-none"
              >
                <option value="newest">Mais recentes</option>
                <option value="oldest">Mais antigos</option>
                <option value="az">Ordem Alfabética (A-Z)</option>
                <option value="za">Ordem Alfabética (Z-A)</option>
              </select>

              <div className="flex items-center bg-lunuba-surface border border-lunuba-border p-0.5 rounded-xl">
                <button
                  onClick={() => void handleSetViewMode('grid')}
                  className={`p-1.5 rounded-lg transition-all ${
                    viewMode === 'grid'
                      ? 'bg-white text-lunuba-ink shadow-sm'
                      : 'text-lunuba-muted hover:text-lunuba-ink'
                  }`}
                  title="Visualização em Grade"
                  aria-label="Visualização em Grade"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => void handleSetViewMode('list')}
                  className={`p-1.5 rounded-lg transition-all ${
                    viewMode === 'list'
                      ? 'bg-white text-lunuba-ink shadow-sm'
                      : 'text-lunuba-muted hover:text-lunuba-ink'
                  }`}
                  title="Visualização em Lista"
                  aria-label="Visualização em Lista"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Cards / Rows Scrollable Area */}
          <div className="flex-1 overflow-y-auto p-6">
            {filteredBookmarks.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
                <div className="w-14 h-14 rounded-2xl bg-lunuba-surface border border-lunuba-border text-lunuba-gold flex items-center justify-center mb-4">
                  {searchQuery ? (
                    <SearchX className="w-7 h-7 text-lunuba-muted" />
                  ) : (
                    <BookmarkPlus className="w-7 h-7" />
                  )}
                </div>
                <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                  {searchQuery
                    ? 'Nenhum favorito encontrado'
                    : `Nenhum favorito salvo em ${activeProfile?.name || 'este perfil'}`}
                </h3>
                <p className="text-xs text-lunuba-muted mt-1.5 mb-5 leading-relaxed">
                  {searchQuery
                    ? `Não encontramos resultados para "${searchQuery}". Tente outro termo.`
                    : 'Clique na estrela ⭐ na barra de endereços em qualquer site, adicione manualmente ou importe seus favoritos.'}
                </p>
                {!searchQuery && (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      onClick={() => openBookmarkModal()}
                      className="px-4 py-2 text-xs font-medium text-lunuba-bg bg-lunuba-ink hover:bg-[#2E2C27] rounded-xl shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5 text-lunuba-goldLight" />
                      <span>Adicionar Favorito</span>
                    </button>
                    <button
                      onClick={() => setImportModalOpen(true)}
                      className="px-4 py-2 text-xs font-medium text-lunuba-ink bg-white border border-lunuba-border hover:bg-lunuba-surface rounded-xl transition-all"
                    >
                      Importar Arquivo
                    </button>
                  </div>
                )}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredBookmarks.map((bm) => {
                  const isDup = duplicateUrlSet.has(normalizeUrlKey(bm.url))
                  const cat = bm.categoryId ? categoryMap.get(bm.categoryId) : undefined
                  const catColor = cat?.color || '#8C887E'
                  const catLabel = cat?.title || 'Sem Categoria'

                  return (
                    <div
                      key={bm.id}
                      draggable
                      onDragStart={() => setDraggedBookmarkId(bm.id)}
                      onDragEnd={() => {
                        setDraggedBookmarkId(null)
                        setDropTargetId(null)
                      }}
                      className={`group bg-white rounded-2xl border ${
                        isDup
                          ? 'border-amber-300 ring-1 ring-amber-200/70'
                          : 'border-lunuba-border'
                      } hover:border-lunuba-gold/80 hover:shadow-md transition-all p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing ${
                        draggedBookmarkId === bm.id ? 'opacity-50' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <FaviconThumb url={bm.url} savedFavicon={bm.favicon} size="md" />

                          <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => void handleCheckSingleBookmark(bm)}
                              className="p-1.5 rounded-lg text-lunuba-muted hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                              title="Verificar se este link está funcionando"
                              aria-label="Verificar link"
                            >
                              <Activity className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => void handleCopyUrl(bm.url)}
                              className="p-1.5 rounded-lg text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors"
                              title="Copiar URL"
                              aria-label="Copiar URL"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openBookmarkModal(bm)}
                              className="p-1.5 rounded-lg text-lunuba-muted hover:text-[#9A740E] hover:bg-lunuba-goldSoft transition-colors"
                              title="Editar favorito"
                              aria-label="Editar favorito"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteBookmark(bm)}
                              className="p-1.5 rounded-lg text-lunuba-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title="Remover favorito"
                              aria-label="Remover favorito"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenBookmarkInNewTab(bm.url)}
                          className="text-left w-full group/link"
                        >
                          <h3
                            className="font-semibold text-lunuba-ink text-sm line-clamp-1 group-hover/link:text-[#9A740E] transition-colors"
                            title={bm.title}
                          >
                            {bm.title}
                          </h3>
                          <p
                            className="text-xs text-lunuba-muted truncate mt-0.5"
                            title={bm.url}
                          >
                            {formatDisplayUrl(bm.url)}
                          </p>
                        </button>
                      </div>

                      <div className="mt-4 pt-3 border-t border-lunuba-border/70 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 truncate flex-wrap">
                          {isDup && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[0.65rem] font-semibold bg-lunuba-goldSoft text-[#9A740E] shrink-0">
                              Duplicado
                            </span>
                          )}
                          {renderLinkBadge(bm.url)}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCategoryId(cat ? cat.id : 'UNCATEGORIZED')
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[0.68rem] font-medium bg-lunuba-surface text-lunuba-ink hover:bg-lunuba-surfaceHover truncate max-w-[8.5rem] transition-colors"
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: catColor }}
                            />
                            <span className="truncate">{catLabel}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenBookmarkInNewTab(bm.url)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#9A740E] hover:text-lunuba-ink shrink-0 transition-colors"
                        >
                          <span>Abrir</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="space-y-2 max-w-5xl mx-auto">
                {filteredBookmarks.map((bm) => {
                  const isDup = duplicateUrlSet.has(normalizeUrlKey(bm.url))
                  const cat = bm.categoryId ? categoryMap.get(bm.categoryId) : undefined
                  const catColor = cat?.color || '#8C887E'
                  const catLabel = cat?.title || 'Sem Categoria'

                  return (
                    <div
                      key={bm.id}
                      draggable
                      onDragStart={() => setDraggedBookmarkId(bm.id)}
                      onDragEnd={() => {
                        setDraggedBookmarkId(null)
                        setDropTargetId(null)
                      }}
                      className={`group bg-white rounded-xl border ${
                        isDup
                          ? 'border-amber-300 ring-1 ring-amber-200/70'
                          : 'border-lunuba-border'
                      } hover:border-lunuba-gold/80 hover:shadow-sm transition-all px-4 py-2.5 flex items-center justify-between gap-4 cursor-grab active:cursor-grabbing`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1">
                        <FaviconThumb url={bm.url} savedFavicon={bm.favicon} size="sm" />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handleOpenBookmarkInNewTab(bm.url)}
                              className="font-semibold text-lunuba-ink text-sm hover:text-[#9A740E] truncate text-left transition-colors"
                            >
                              {bm.title}
                            </button>
                            {isDup && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[0.65rem] font-semibold bg-lunuba-goldSoft text-[#9A740E] shrink-0">
                                Duplicado
                              </span>
                            )}
                            {renderLinkBadge(bm.url)}
                          </div>
                          <p className="text-xs text-lunuba-muted truncate">
                            {formatDisplayUrl(bm.url)}
                          </p>
                        </div>
                      </div>

                      <div className="hidden md:block shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedCategoryId(cat ? cat.id : 'UNCATEGORIZED')
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-lunuba-surface text-lunuba-ink hover:bg-lunuba-surfaceHover transition-colors"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: catColor }}
                          />
                          <span>{catLabel}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => void handleCheckSingleBookmark(bm)}
                          className="p-2 rounded-lg text-lunuba-muted hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                          title="Verificar link"
                          aria-label="Verificar link"
                        >
                          <Activity className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleOpenBookmarkInNewTab(bm.url)}
                          className="p-2 rounded-lg text-lunuba-muted hover:text-[#9A740E] hover:bg-lunuba-goldSoft transition-colors"
                          title="Abrir em nova aba"
                          aria-label="Abrir em nova aba"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => void handleCopyUrl(bm.url)}
                          className="p-2 rounded-lg text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface transition-colors"
                          title="Copiar URL"
                          aria-label="Copiar URL"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openBookmarkModal(bm)}
                          className="p-2 rounded-lg text-lunuba-muted hover:text-[#9A740E] hover:bg-lunuba-goldSoft transition-colors"
                          title="Editar"
                          aria-label="Editar"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteBookmark(bm)}
                          className="p-2 rounded-lg text-lunuba-muted hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Remover"
                          aria-label="Remover"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* MODAL 1: Criar / Editar Favorito */}
      {bookmarkModalOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
              <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                {editingBookmark ? 'Editar Favorito' : 'Novo Favorito'}
              </h3>
              <button
                onClick={() => setBookmarkModalOpen(false)}
                className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveBookmark(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-lunuba-ink mb-1.5">
                  Endereço (URL)
                </label>
                <input
                  type="text"
                  value={bmUrl}
                  onChange={(e) => setBmUrl(e.target.value)}
                  placeholder="https://exemplo.com.br"
                  autoFocus={!editingBookmark}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs select-text"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-lunuba-ink mb-1.5">
                  Título do Favorito
                </label>
                <input
                  type="text"
                  value={bmTitle}
                  onChange={(e) => setBmTitle(e.target.value)}
                  placeholder="Ex: Documentação Oficial"
                  autoFocus={Boolean(editingBookmark)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs select-text"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-lunuba-ink">
                    Pasta / Categoria
                  </label>
                  <button
                    type="button"
                    onClick={() => openCategoryModal(undefined, true)}
                    className="text-xs font-semibold text-[#9A740E] hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Nova pasta</span>
                  </button>
                </div>
                <select
                  value={bmCategoryId}
                  onChange={(e) => setBmCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs"
                >
                  <option value="">Sem Categoria</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.fullPath}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBookmarkModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-lunuba-bg bg-lunuba-ink hover:bg-[#2E2C27] rounded-xl shadow-sm transition-all"
                >
                  Salvar Favorito
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Criar / Editar Pasta */}
      {categoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
              <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                {editingCategory ? 'Editar Pasta' : 'Nova Pasta'}
              </h3>
              <button
                onClick={() => setCategoryModalOpen(false)}
                className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveCategory(e)} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-lunuba-ink mb-1.5">
                  Nome da Pasta
                </label>
                <input
                  type="text"
                  value={catTitle}
                  onChange={(e) => setCatTitle(e.target.value)}
                  placeholder="Ex: Design, Clientes, Estudos..."
                  autoFocus
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs select-text"
                />
              </div>

              {!editingCategory && categories.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-lunuba-ink mb-1.5">
                    Criar dentro de (Opcional)
                  </label>
                  <select
                    value={catParentId}
                    onChange={(e) => setCatParentId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs"
                  >
                    <option value="">Nível principal (Raiz do perfil)</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.fullPath}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-lunuba-ink mb-2">
                  Cor de Identificação
                </label>
                <div className="grid grid-cols-6 gap-2.5">
                  {LUMINA_CATEGORY_COLORS.map((color) => {
                    const selected = catColor === color
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setCatColor(color)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${
                          selected ? 'ring-2 ring-offset-2 ring-lunuba-ink' : ''
                        }`}
                        style={{ backgroundColor: color }}
                        aria-label={`Cor ${color}`}
                      >
                        {selected && <Check className="w-4 h-4 text-white" />}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-lunuba-bg bg-lunuba-ink hover:bg-[#2E2C27] rounded-xl shadow-sm"
                >
                  Salvar Pasta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Excluir Pasta */}
      {deletingCategory && (
        <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
              <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                Excluir Pasta "{deletingCategory.title}"
              </h3>
              <button
                onClick={() => setDeletingCategory(null)}
                className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-lunuba-muted leading-relaxed">
                Esta pasta possui{' '}
                <strong className="text-lunuba-ink">
                  {bookmarks.filter((b) => b.categoryId === deletingCategory.id).length} favorito(s)
                </strong>
                . O que deseja fazer com eles?
              </p>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-lunuba-border cursor-pointer hover:border-lunuba-gold">
                  <input
                    type="radio"
                    name="del-cat-mode"
                    checked={deleteCatMode === 'move'}
                    onChange={() => setDeleteCatMode('move')}
                    className="mt-0.5 accent-[#D8A71C]"
                  />
                  <div>
                    <p className="text-xs font-semibold text-lunuba-ink">
                      Manter os favoritos salvos
                    </p>
                    <p className="text-[0.7rem] text-lunuba-muted">
                      Apenas remove a pasta e move os itens para Sem Categoria.
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-lunuba-border cursor-pointer hover:border-rose-300">
                  <input
                    type="radio"
                    name="del-cat-mode"
                    checked={deleteCatMode === 'delete'}
                    onChange={() => setDeleteCatMode('delete')}
                    className="mt-0.5 accent-rose-600"
                  />
                  <div>
                    <p className="text-xs font-semibold text-rose-700">
                      Excluir pasta e todos os favoritos dentro dela
                    </p>
                    <p className="text-[0.7rem] text-lunuba-muted">
                      Remove permanentemente a pasta e os links contidos nela.
                    </p>
                  </div>
                </label>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingCategory(null)}
                  className="px-4 py-2 text-xs font-medium text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDeleteCategory()}
                  className="px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm"
                >
                  Confirmar Exclusão
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Verificador de Integridade de Links */}
      {checkModalOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
              <div>
                <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                  Verificador de Integridade de Links
                </h3>
                <p className="text-[0.7rem] text-lunuba-muted">
                  Checagem direta pelo motor do Lumina (sem bloqueios de CORS)
                </p>
              </div>
              <button
                onClick={() => !isBatchChecking && setCheckModalOpen(false)}
                disabled={isBatchChecking}
                className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Scope */}
              <div className="space-y-2">
                <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-lunuba-border cursor-pointer">
                  <input
                    type="radio"
                    checked={checkScope === 'all'}
                    disabled={isBatchChecking}
                    onChange={() => setCheckScope('all')}
                    className="accent-[#D8A71C]"
                  />
                  <span className="text-xs font-medium text-lunuba-ink">
                    Verificar todos os favoritos deste perfil ({bookmarks.length} links)
                  </span>
                </label>

                <label
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-lunuba-border ${
                    !isSpecificFolderSelected || currentFolderCount === 0
                      ? 'opacity-50 cursor-not-allowed'
                      : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    checked={checkScope === 'current'}
                    disabled={
                      isBatchChecking || !isSpecificFolderSelected || currentFolderCount === 0
                    }
                    onChange={() => setCheckScope('current')}
                    className="accent-[#D8A71C]"
                  />
                  <span className="text-xs font-medium text-lunuba-ink">
                    {isSpecificFolderSelected && currentFolderCount > 0
                      ? `Verificar apenas a pasta atual (${currentFolderCount} links)`
                      : 'Verificar apenas a pasta atual (selecione uma pasta na barra lateral)'}
                  </span>
                </label>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-white border border-lunuba-border text-center">
                  <p className="text-[0.68rem] text-lunuba-muted font-medium">Verificados</p>
                  <p className="text-base font-bold text-lunuba-ink mt-0.5">
                    {batchProgress.completed} / {batchProgress.total}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-center">
                  <p className="text-[0.68rem] text-emerald-700 font-medium">Online</p>
                  <p className="text-base font-bold text-emerald-700 mt-0.5">
                    {batchProgress.online}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/70 text-center">
                  <p className="text-[0.68rem] text-rose-700 font-medium">Quebrados</p>
                  <p className="text-base font-bold text-rose-700 mt-0.5">
                    {batchProgress.broken}
                  </p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-lunuba-muted">{batchProgress.statusText}</span>
                  <span className="font-semibold text-lunuba-ink">{batchPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-lunuba-surface overflow-hidden">
                  <div
                    className="h-full bg-lunuba-gold transition-all duration-200"
                    style={{ width: `${batchPct}%` }}
                  />
                </div>
                {isBatchChecking && batchProgress.currentUrl && (
                  <p className="text-[0.68rem] text-lunuba-muted truncate">
                    Testando: {batchProgress.currentUrl}
                  </p>
                )}
              </div>

              {!isBatchChecking && brokenBookmarksCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCheckModalOpen(false)
                    setSelectedCategoryId('BROKEN')
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition-colors"
                >
                  Ver {brokenBookmarksCount} link(s) quebrado(s) encontrado(s) →
                </button>
              )}

              <div className="pt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isBatchChecking}
                  onClick={() => void handleClearDiagnostics()}
                  className="text-xs font-medium text-lunuba-muted hover:text-lunuba-ink disabled:opacity-40"
                >
                  Limpar diagnósticos
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBatchChecking}
                    onClick={() => setCheckModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface rounded-xl disabled:opacity-40"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartOrStopBatchCheck()}
                    className={`px-5 py-2 text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition-all ${
                      isBatchChecking
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-lunuba-ink hover:bg-[#2E2C27] text-lunuba-bg'
                    }`}
                  >
                    {isBatchChecking ? (
                      <>
                        <Square className="w-3.5 h-3.5" />
                        <span>Parar Verificação</span>
                      </>
                    ) : batchProgress.completed > 0 ? (
                      <>
                        <RotateCw className="w-3.5 h-3.5 text-lunuba-goldLight" />
                        <span>Verificar Novamente</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-lunuba-goldLight" />
                        <span>Iniciar Verificação</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Importar / Exportar & Limpar */}
      {importModalOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
              <div>
                <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                  Importar & Exportar Favoritos
                </h3>
                <p className="text-[0.7rem] text-lunuba-muted">
                  Perfil atual: <strong>{activeProfile?.name || activeProfileId}</strong>
                </p>
              </div>
              <button
                onClick={() => setImportModalOpen(false)}
                className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Drop Zone */}
              <div>
                <p className="text-xs font-semibold text-lunuba-ink mb-2">
                  Importar de outro navegador ou backup
                </p>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setIsFileDragActive(true)
                  }}
                  onDragLeave={() => setIsFileDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setIsFileDragActive(false)
                    const file = e.dataTransfer.files?.[0]
                    if (file) processImportedFile(file)
                  }}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                    isFileDragActive
                      ? 'border-lunuba-gold bg-lunuba-goldSoft'
                      : 'border-lunuba-border bg-white hover:border-lunuba-gold/70'
                  }`}
                >
                  <Upload className="w-6 h-6 text-lunuba-gold mx-auto mb-2" />
                  <p className="text-xs font-semibold text-lunuba-ink">
                    Clique para escolher ou arraste seu arquivo aqui
                  </p>
                  <p className="text-[0.7rem] text-lunuba-muted mt-1">
                    Aceita HTML exportado (Chrome, Edge, Brave, Firefox) ou Backup JSON do BookmarkPro
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".html,.htm,.json"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) processImportedFile(file)
                      e.target.value = ''
                    }}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Export */}
              <div>
                <p className="text-xs font-semibold text-lunuba-ink mb-2">Exportar Favoritos</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportHTML}
                    className="p-3 rounded-xl bg-white border border-lunuba-border hover:border-lunuba-gold flex items-center gap-2.5 text-left transition-all"
                  >
                    <FileCode2 className="w-5 h-5 text-lunuba-gold shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-lunuba-ink flex items-center gap-1">
                        <span>Exportar HTML</span>
                        <Download className="w-3 h-3 text-lunuba-muted" />
                      </p>
                      <p className="text-[0.68rem] text-lunuba-muted">Compatível com navegadores</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportJSON}
                    className="p-3 rounded-xl bg-white border border-lunuba-border hover:border-lunuba-gold flex items-center gap-2.5 text-left transition-all"
                  >
                    <FileJson className="w-5 h-5 text-[#4A7C59] shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-lunuba-ink flex items-center gap-1">
                        <span>Backup JSON</span>
                        <Download className="w-3 h-3 text-lunuba-muted" />
                      </p>
                      <p className="text-[0.68rem] text-lunuba-muted">Inclui pastas e cores</p>
                    </div>
                  </button>
                </div>
              </div>

              {/* Clear All */}
              {bookmarks.length > 0 && (
                <div className="pt-3 border-t border-lunuba-border flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-rose-700">Zona de Limpeza</p>
                    <p className="text-[0.68rem] text-lunuba-muted">
                      Apaga apenas os favoritos do perfil {activeProfile?.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearAllBookmarks}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
                  >
                    Limpar Tudo
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: Diálogo Estilizado de Confirmação */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmDialog.confirmType === 'warning'
                    ? 'bg-lunuba-goldSoft text-[#9A740E]'
                    : 'bg-rose-50 text-rose-600'
                }`}
              >
                {confirmDialog.confirmType === 'warning' ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <AlertCircle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="font-serif text-base font-semibold text-lunuba-ink">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs text-lunuba-muted mt-1 leading-relaxed">
                  {confirmDialog.message}
                </p>
              </div>
            </div>

            {confirmDialog.itemTitle && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-lunuba-border">
                {confirmDialog.itemFavicon && (
                  <img src={confirmDialog.itemFavicon} alt="" className="w-5 h-5 rounded-sm" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-lunuba-ink truncate">
                    {confirmDialog.itemTitle}
                  </p>
                  {confirmDialog.itemUrl && (
                    <p className="text-[0.7rem] text-lunuba-muted truncate">
                      {confirmDialog.itemUrl}
                    </p>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 text-xs font-medium text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmDialog.onConfirm
                  setConfirmDialog(null)
                  await fn()
                }}
                className={`px-5 py-2 text-xs font-semibold text-white rounded-xl shadow-sm ${
                  confirmDialog.confirmType === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {confirmDialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-medium ${
              t.type === 'error'
                ? 'bg-rose-600 text-white border-rose-700'
                : t.type === 'info'
                  ? 'bg-lunuba-surface text-lunuba-ink border-lunuba-border'
                  : 'bg-lunuba-ink text-lunuba-bg border-lunuba-ink'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : t.type === 'info' ? (
              <Info className="w-4 h-4 text-lunuba-gold shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-lunuba-goldLight shrink-0" />
            )}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
