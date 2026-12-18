export const IPC = {
  // Tabs
  TAB_CREATE: 'tab:create',
  TAB_CLOSE: 'tab:close',
  TAB_SELECT: 'tab:select',
  TAB_NAVIGATE: 'tab:navigate',
  TAB_GO_BACK: 'tab:go-back',
  TAB_GO_FORWARD: 'tab:go-forward',
  TAB_RELOAD: 'tab:reload',
  TAB_LIST: 'tab:list',
  TAB_UPDATE_BOUNDS: 'tab:update-bounds',
  TAB_SET_VISIBILITY: 'tab:set-visibility',
  TAB_STATE_CHANGED: 'tab:state-changed',

  // Profiles
  PROFILE_LIST: 'profile:list',
  PROFILE_SWITCH: 'profile:switch',

  // Native Page & Text Translator (PT-BR)
  TAB_TRANSLATE: 'tab:translate',
  TAB_RESTORE_ORIGINAL: 'tab:restore-original',
  TAB_TOGGLE_TRANSLATE: 'tab:toggle-translate',
  TRANSLATE_TEXT: 'translate:text',

  // Structured Page Extractor (Markdown / JSON for AI & Agents)
  TAB_EXTRACT_STRUCTURED: 'tab:extract-structured',

  // Page Agent Executor (with human approval)
  AGENT_PLAN_STEPS: 'agent:plan-steps',
  AGENT_EXECUTE_STEPS: 'agent:execute-steps',

  // Semantic History Search
  HISTORY_SEARCH: 'history:search',

  // Routines & Monitoring
  ROUTINES_LIST: 'routines:list',
  ROUTINES_SAVE: 'routines:save',
  ROUTINES_DELETE: 'routines:delete',
  ROUTINES_RUN: 'routines:run',

  // Local Bridge (MCP / HTTP API for external agents)
  BRIDGE_GET_STATUS: 'bridge:get-status',

  // Bookmarks (BookmarkPro Native Integration)
  TAB_OPEN_BOOKMARKS: 'tab:open-bookmarks',
  BOOKMARKS_GET: 'bookmarks:get',
  BOOKMARKS_SAVE_ITEM: 'bookmarks:save-item',
  BOOKMARKS_DELETE_ITEMS: 'bookmarks:delete-items',
  BOOKMARKS_MOVE_ITEM: 'bookmarks:move-item',
  BOOKMARKS_SAVE_CATEGORY: 'bookmarks:save-category',
  BOOKMARKS_DELETE_CATEGORY: 'bookmarks:delete-category',
  BOOKMARKS_IMPORT_BATCH: 'bookmarks:import-batch',
  BOOKMARKS_CLEAR_ALL: 'bookmarks:clear-all',
  BOOKMARKS_CHECK_URL: 'bookmarks:check-url',
  BOOKMARKS_CLEAR_STATUSES: 'bookmarks:clear-statuses',
  BOOKMARKS_SET_VIEW_MODE: 'bookmarks:set-view-mode',
  BOOKMARKS_CHANGED: 'bookmarks:changed',
  BOOKMARKS_QUICK_TRIGGER: 'bookmarks:quick-trigger',

  // AI & Context
  AI_SEND_MESSAGE: 'ai:send-message',
  AI_STREAM_EVENT: 'ai:stream-event',
  AI_GET_PAGE_CONTEXT: 'ai:get-page-context',

  // Settings & Skills
  SETTINGS_GET: 'settings:get',
  SETTINGS_SAVE_API_KEY: 'settings:save-api-key',
  SETTINGS_UPDATE: 'settings:update',
  SKILLS_LIST: 'skills:list',
  SKILLS_SAVE: 'skills:save',
  SKILLS_DELETE: 'skills:delete',

  // Auto-update (GitHub Releases)
  UPDATE_STATUS: 'update:status',
  UPDATE_GET_STATUS: 'update:get-status',
  UPDATE_CHECK: 'update:check',
  UPDATE_INSTALL: 'update:install',

  // Feedback & Suggestions
  FEEDBACK_SEND: 'feedback:send',

  // Window controls (frameless / custom Windows titlebar)
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close'
} as const
