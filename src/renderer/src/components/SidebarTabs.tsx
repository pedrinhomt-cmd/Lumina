import React from 'react'
import { Bookmark, Globe, Loader2, Plus, X } from 'lucide-react'
import { LUMINA_BOOKMARKS_URL } from '@shared/types'
import { useBrowserStore } from '../store/useBrowserStore'

export const SidebarTabs: React.FC = () => {
  const { tabs, activeTabId } = useBrowserStore()

  return (
    <aside className="w-44 md:w-52 lg:w-56 bg-lunuba-surface/70 border-r border-lunuba-border flex flex-col shrink-0">
      <div className="p-2.5 flex items-center justify-between border-b border-lunuba-border/60">
        <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-lunuba-muted">
          Abas Abertas
        </span>
        <button
          onClick={() => window.lunuba.tabs.create()}
          className="p-1 rounded-md hover:bg-lunuba-surfaceHover text-lunuba-muted hover:text-lunuba-ink transition-colors"
          title="Nova aba"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId
          return (
            <div
              key={tab.id}
              onClick={() => window.lunuba.tabs.select(tab.id)}
              className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition-all border ${
                isActive
                  ? 'bg-white border-lunuba-border text-lunuba-ink font-medium shadow-sm'
                  : 'border-transparent text-lunuba-muted hover:bg-lunuba-surfaceHover/70 hover:text-lunuba-ink'
              }`}
            >
              {tab.isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-lunuba-gold shrink-0" />
              ) : tab.url === LUMINA_BOOKMARKS_URL ? (
                <Bookmark className="w-3.5 h-3.5 text-lunuba-gold fill-lunuba-gold shrink-0" />
              ) : tab.favicon ? (
                <img src={tab.favicon} alt="" className="w-3.5 h-3.5 rounded-sm shrink-0" />
              ) : (
                <Globe className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate flex-1">{tab.title || 'Nova aba'}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  window.lunuba.tabs.close(tab.id)
                }}
                className={`${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} p-0.5 rounded hover:bg-lunuba-surface text-lunuba-muted hover:text-lunuba-ink`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
