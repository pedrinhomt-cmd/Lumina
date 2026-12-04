import React, { useEffect, useState } from 'react'
import { Bookmark, ExternalLink, FolderPlus, Star, Trash2, X } from 'lucide-react'
import { LUMINA_BOOKMARKS_URL } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'
import { LUMINA_CATEGORY_COLORS, normalizeUrlKey } from './BookmarkProView'

export const QuickBookmarkModal: React.FC = () => {
  const {
    tabs,
    activeTabId,
    activeProfileId,
    profiles,
    bookmarksData,
    setBookmarksData,
    setQuickBookmarkOpen
  } = useBrowserStore()

  const activeTab = tabs.find((t) => t.id === activeTabId)
  const activeProfile = profiles.find((p) => p.id === activeProfileId)
  const categories = bookmarksData?.categories ?? []
  const bookmarks = bookmarksData?.bookmarks ?? []

  const existingBookmark = activeTab
    ? bookmarks.find((b) => normalizeUrlKey(b.url) === normalizeUrlKey(activeTab.url))
    : undefined

  const [title, setTitle] = useState(existingBookmark?.title || activeTab?.title || '')
  const [categoryId, setCategoryId] = useState<string>(
    existingBookmark
      ? existingBookmark.categoryId || ''
      : categories[0]?.id || ''
  )
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderColor, setNewFolderColor] = useState(
    LUMINA_CATEGORY_COLORS[categories.length % LUMINA_CATEGORY_COLORS.length]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setQuickBookmarkOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setQuickBookmarkOpen])

  if (!activeTab || activeTab.url === LUMINA_BOOKMARKS_URL) {
    return null
  }

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const updated = await window.lunuba.bookmarks.saveItem(activeProfileId, {
      id: existingBookmark?.id,
      title: title.trim() || activeTab.title || activeTab.url,
      url: activeTab.url,
      categoryId: categoryId || null,
      favicon: activeTab.favicon
    })
    setBookmarksData(updated)
    setQuickBookmarkOpen(false)
  }

  const handleCreateQuickFolder = async (): Promise<void> => {
    if (!newFolderName.trim()) return
    const { data, savedCategory } = await window.lunuba.bookmarks.saveCategory(activeProfileId, {
      title: newFolderName.trim(),
      parentId: null,
      color: newFolderColor
    })
    setBookmarksData(data)
    setCategoryId(savedCategory.id)
    setNewFolderName('')
    setCreatingFolder(false)
  }

  const handleRemove = async (): Promise<void> => {
    if (!existingBookmark) {
      setQuickBookmarkOpen(false)
      return
    }
    const updated = await window.lunuba.bookmarks.deleteItems(activeProfileId, [
      existingBookmark.id
    ])
    setBookmarksData(updated)
    setQuickBookmarkOpen(false)
  }

  const handleOpenManager = async (): Promise<void> => {
    setQuickBookmarkOpen(false)
    await window.lunuba.tabs.openBookmarks(activeProfileId)
  }

  return (
    <div
      onClick={() => setQuickBookmarkOpen(false)}
      className="fixed inset-0 z-50 bg-black/25 backdrop-blur-sm flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-lunuba-bg border border-lunuba-border rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-lunuba-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-lunuba-gold fill-lunuba-gold" />
            <div>
              <h3 className="font-serif text-sm font-semibold text-lunuba-ink">
                {existingBookmark ? 'Favorito Salvo' : 'Adicionar aos Favoritos'}
              </h3>
              {activeProfile && (
                <p className="text-[0.68rem] text-lunuba-muted">
                  Perfil {activeProfile.name}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={() => setQuickBookmarkOpen(false)}
            className="p-1.5 rounded-lg text-lunuba-muted hover:bg-lunuba-surface hover:text-lunuba-ink"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-lunuba-ink mb-1">Nome</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs select-text"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-lunuba-ink">Pasta</label>
              <button
                type="button"
                onClick={() => setCreatingFolder((v) => !v)}
                className="text-xs font-semibold text-[#9A740E] hover:underline flex items-center gap-1"
              >
                <FolderPlus className="w-3 h-3" />
                <span>{creatingFolder ? 'Cancelar nova pasta' : 'Nova pasta'}</span>
              </button>
            </div>

            {creatingFolder ? (
              <div className="p-3 rounded-xl bg-lunuba-surface border border-lunuba-border space-y-2.5">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="Nome da nova pasta..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs select-text"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCreateQuickFolder()}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-lunuba-ink text-lunuba-bg hover:bg-[#2E2C27]"
                  >
                    Criar
                  </button>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {LUMINA_CATEGORY_COLORS.slice(0, 8).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className={`w-5 h-5 rounded-full ${
                        newFolderColor === c ? 'ring-2 ring-offset-1 ring-lunuba-ink' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Cor ${c}`}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-lunuba-border focus:border-lunuba-gold outline-none text-xs"
              >
                <option value="">Sem Categoria</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.fullPath}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="pt-2 border-t border-lunuba-border flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {existingBookmark && (
                <button
                  type="button"
                  onClick={() => void handleRemove()}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-700 hover:bg-rose-50 flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleOpenManager()}
                className="px-2.5 py-1.5 rounded-xl text-xs font-medium text-lunuba-muted hover:text-lunuba-ink hover:bg-lunuba-surface flex items-center gap-1 transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5 text-lunuba-gold" />
                <span>Abrir BookmarkPro</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </button>
            </div>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-lunuba-ink text-lunuba-bg hover:bg-[#2E2C27] shadow-sm transition-all"
            >
              Concluído
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
