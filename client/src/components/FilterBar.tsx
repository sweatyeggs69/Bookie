import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Grid2x2, Grid3x3, List, SlidersHorizontal, ChevronDown, X, Trash2, Square } from 'lucide-react'
import { useStore } from '../store'
import * as api from '../api/client'
import { Tag } from '../types'
import SearchBar from './SearchBar'
import { useToast } from '../contexts/toast'
import { useIsPhone, nearestStep, PHONE_STEPS, DESKTOP_STEPS } from '../gridSize'

const FORMAT_OPTIONS = [
  { value: '', label: 'All Formats' },
  { value: 'epub', label: 'EPUB' },
  { value: 'pdf', label: 'PDF' },
  { value: 'mobi', label: 'MOBI' },
  { value: 'azw3', label: 'AZW3' },
  { value: 'fb2', label: 'FB2' },
  { value: 'djvu', label: 'DJVU' },
  { value: 'cbz', label: 'CBZ' },
  { value: 'cbr', label: 'CBR' },
  { value: 'txt', label: 'TXT' },
]

const SORT_OPTIONS = [
  { value: 'author', label: 'Author' },
  { value: 'title', label: 'Title' },
  { value: 'series', label: 'Series' },
  { value: 'published_date', label: 'Published Year' },
  { value: 'date_added', label: 'Date Added' },
  { value: 'file_size', label: 'File Size' },
]

const selectCls = [
  'appearance-none px-3 py-1.5 pr-7 rounded-lg border border-line',
  'bg-surface-raised text-ink text-sm',
  'hover:border-line-strong transition-colors',
  'focus:outline-hidden focus:border-accent focus:ring-1 focus:ring-accent',
  'cursor-pointer',
].join(' ')

function Sel({ children, width = 'w-32' }: { children: React.ReactNode; width?: string }) {
  return (
    <div className={`relative shrink-0 ${width}`}>
      {children}
      <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
    </div>
  )
}

export default function FilterBar() {
  const {
    filters, setFilters, viewMode, setViewMode,
    selectionMode, selectedBookIds, visibleBookIds, setSelectionMode, clearSelection, selectAllBooks,
  } = useStore()
  // 'filters' | 'views' | null — only one panel open at a time on mobile
  const [mobilePanel, setMobilePanel] = useState<'filters' | 'views' | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [tagging, setTagging] = useState(false)
  const [clearingTags, setClearingTags] = useState(false)
  const [selectionHasTaggedBooks, setSelectionHasTaggedBooks] = useState(false)
  const [fetchingMeta, setFetchingMeta] = useState(false)
  const [fetchMetaProgress, setFetchMetaProgress] = useState<{ done: number; total: number } | null>(null)
  const [cleanupProgress, setCleanupProgress] = useState<{ done: number; total: number } | null>(null)
  const { addToast } = useToast()
  const qc = useQueryClient()

  const toggleMobilePanel = (panel: 'filters' | 'views') =>
    setMobilePanel(prev => (prev === panel ? null : panel))

  // Hide filter bar when scrolling down on mobile, reveal on scroll up
  const [barHidden, setBarHidden] = useState(false)
  const lastScrollY = useRef(0)
  const mobilePanelRef = useRef(mobilePanel)
  useEffect(() => { mobilePanelRef.current = mobilePanel }, [mobilePanel])

  useEffect(() => {
    const onScroll = () => {
      if (window.innerWidth >= 1024) { setBarHidden(false); return }
      if (mobilePanelRef.current !== null) { setBarHidden(false); lastScrollY.current = window.scrollY; return }
      const current = window.scrollY
      if (current < 80) { setBarHidden(false); lastScrollY.current = current; return }
      const delta = current - lastScrollY.current
      if (Math.abs(delta) > 6) setBarHidden(delta > 0)
      lastScrollY.current = current
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const { data: tags = [] } = useQuery<Tag[]>({
    queryKey: ['tags'],
    queryFn: () => api.getTags(),
  })

  const { data: authorList = [] } = useQuery<string[]>({
    queryKey: ['authors'],
    queryFn: () => api.getAuthors(),
  })

  const { data: seriesList = [] } = useQuery<string[]>({
    queryKey: ['series'],
    queryFn: () => api.getSeries(),
  })

  const refreshSelectionHasTaggedBooks = useCallback(async () => {
    if (!selectionMode || selectedBookIds.length === 0) {
      setSelectionHasTaggedBooks(false)
      return
    }
    try {
      const allTags = await Promise.all(selectedBookIds.map(id => api.getBookTags(id)))
      setSelectionHasTaggedBooks(allTags.some(tags => tags.length > 0))
    } catch {
      setSelectionHasTaggedBooks(false)
    }
  }, [selectionMode, selectedBookIds])

  useEffect(() => {
    refreshSelectionHasTaggedBooks()
  }, [refreshSelectionHasTaggedBooks])

  const hasActiveFilters =
    filters.format !== '' || filters.tag !== '' || filters.series !== '' || filters.author !== '' ||
    filters.sort !== 'author' || filters.order !== 'asc'

  const clearFilters = () => setFilters({ format: '', tag: '', author: '', series: '', sort: 'author', order: 'asc' })
  const toggleOrder = () => setFilters({ order: filters.order === 'asc' ? 'desc' : 'asc' })

  const handleBulkDelete = async () => {
    if (selectedBookIds.length === 0) return
    if (!window.confirm(`Delete ${selectedBookIds.length} book${selectedBookIds.length !== 1 ? 's' : ''}? This cannot be undone.`)) return
    setDeleting(true)
    try {
      await api.bulkDeleteBooks(selectedBookIds)
      setSelectionMode(false)
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['authors'] })
      qc.invalidateQueries({ queryKey: ['series'] })
    } finally {
      setDeleting(false)
    }
  }

  const handleBulkTag = async (tagName: string) => {
    if (!tagName || selectedBookIds.length === 0) return
    setTagging(true)
    try {
      await api.bulkAddTag(selectedBookIds, tagName)
      setSelectionHasTaggedBooks(true)
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['tags'] })
    } finally {
      setTagging(false)
    }
  }

  const handleBulkClearTags = async () => {
    if (selectedBookIds.length === 0) return
    setClearingTags(true)
    try {
      const allTags = await Promise.all(selectedBookIds.map(id => api.getBookTags(id).catch(() => [])))
      const uniqueTagNames = [...new Set(allTags.flat().map(t => t.name))]
      await Promise.all(uniqueTagNames.map(tag => api.bulkRemoveTag(selectedBookIds, tag)))
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['tags'] })
      await refreshSelectionHasTaggedBooks()
    } finally {
      setClearingTags(false)
    }
  }

  const handleBulkFetchMetadata = async () => {
    if (selectedBookIds.length === 0 || fetchingMeta) return
    setFetchingMeta(true)
    setFetchMetaProgress({ done: 0, total: selectedBookIds.length })
    // Process one at a time so we can show progress and avoid hammering APIs
    for (let i = 0; i < selectedBookIds.length; i++) {
      try {
        await api.bulkFetchMetadata([selectedBookIds[i]])
      } catch { /* continue on individual failure */ }
      setFetchMetaProgress({ done: i + 1, total: selectedBookIds.length })
    }
    setFetchingMeta(false)
    setFetchMetaProgress(null)
    qc.invalidateQueries({ queryKey: ['books'] })
    qc.invalidateQueries({ queryKey: ['authors'] })
    qc.invalidateQueries({ queryKey: ['series'] })
  }

  const handleBulkCleanup = async () => {
    if (selectedBookIds.length === 0 || cleanupProgress) return
    setCleanupProgress({ done: 0, total: selectedBookIds.length })
    // Refresh shortly after each batch starts so the books being cleaned show
    // their indicator; the library keeps polling while any of them are
    const showCleaning = () => setTimeout(() => qc.invalidateQueries({ queryKey: ['books'] }), 400)
    showCleaning()
    const res = await api.cleanupInBatches(selectedBookIds, (done, total) => {
      setCleanupProgress({ done, total })
      showCleaning()
    })
    setCleanupProgress(null)
    qc.invalidateQueries({ queryKey: ['books'] })
    const parts = [`${res.cleaned} cleaned`, `${res.unchanged} already clean`]
    if (res.skipped) parts.push(`${res.skipped} not EPUB`)
    if (res.errors.length) parts.push(`${res.errors.length} failed`)
    addToast(res.errors.length ? 'error' : 'success', `Cleanup: ${parts.join(', ')}`)
  }

  const handleSelectAllLibrary = async () => {
    try {
      const { ids } = await api.getBookIds({
        q: filters.q || undefined,
        format: filters.format || undefined,
        tag: filters.tag || undefined,
        author: filters.author || undefined,
        series: filters.series || undefined,
      })
      selectAllBooks(ids)
    } catch { /* ignore */ }
  }

  const btnCls = "px-2.5 py-1.5 rounded-lg border border-line bg-surface-raised text-ink-muted text-sm hover:text-ink hover:border-line-strong transition-colors"
  const selectionToolbar = (
    <div className="flex items-center justify-between gap-2 w-full">
      {/* Left: selection helpers */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <button type="button" onClick={() => selectAllBooks(visibleBookIds)} className={btnCls}>Select Page</button>
        <button type="button" onClick={handleSelectAllLibrary} className={btnCls}>Select All</button>
        <button type="button" onClick={clearSelection} className={btnCls}>Clear</button>
      </div>

      {/* Right: actions */}
      <div className="flex items-center gap-1.5 flex-wrap justify-end">
        <button
          type="button"
          onClick={handleBulkFetchMetadata}
          disabled={selectedBookIds.length === 0 || fetchingMeta}
          className={`${btnCls} disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          {fetchingMeta && fetchMetaProgress
            ? `${fetchMetaProgress.done}/${fetchMetaProgress.total}`
            : 'Fetch Metadata'}
        </button>

        <button
          type="button"
          onClick={handleBulkCleanup}
          disabled={selectedBookIds.length === 0 || cleanupProgress !== null}
          className={`${btnCls} disabled:opacity-40 disabled:cursor-not-allowed`}
          title="Run EPUB cleanup on the selected books"
        >
          {cleanupProgress
            ? `${cleanupProgress.done}/${cleanupProgress.total}`
            : 'Clean Up'}
        </button>

        {tags.length > 0 && (
          <div className="relative w-32">
            <select
              defaultValue=""
              onChange={e => { if (e.target.value) handleBulkTag(e.target.value); e.target.value = '' }}
              disabled={selectedBookIds.length === 0 || tagging}
              className={`${selectCls} w-full`}
              aria-label="Assign tag to selected books"
            >
              <option value="">Tags</option>
              {tags.map(t => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
            <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none" />
          </div>
        )}

        {selectionHasTaggedBooks && (
          <button
            type="button"
            onClick={handleBulkClearTags}
            disabled={selectedBookIds.length === 0 || clearingTags}
            className={`${btnCls} disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            Clear Tags
          </button>
        )}

        <button
          type="button"
          onClick={handleBulkDelete}
          disabled={selectedBookIds.length === 0 || deleting}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-400 text-sm hover:bg-red-500/20 hover:border-red-500/60 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Trash2 size={13} />
          Delete{selectedBookIds.length > 0 ? ` (${selectedBookIds.length})` : ''}
        </button>

        <button
          type="button"
          onClick={() => setSelectionMode(false)}
          className={`flex items-center gap-1 ${btnCls}`}
          aria-label="Exit selection mode"
        >
          <X size={13} />
          Exit
        </button>
      </div>
    </div>
  )

  // On desktop the filters render with `contents` so each control becomes a
  // direct item of the toolbar row and wraps as part of it.
  const renderFilterControls = (cls = 'flex flex-wrap items-center gap-2') => (
    <div className={cls}>
      <Sel>
        <select
          value={filters.format}
          onChange={e => setFilters({ format: e.target.value })}
          className={`${selectCls} w-full`}
          aria-label="Filter by format"
        >
          {FORMAT_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </Sel>

      {authorList.length > 0 && (
        <Sel width="w-32">
          <select
            value={filters.author}
            onChange={e => setFilters({ author: e.target.value })}
            className={`${selectCls} w-full`}
            aria-label="Filter by author"
          >
            <option value="">All Authors</option>
            {authorList.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </Sel>
      )}

      {seriesList.length > 0 && (
        <Sel width="w-32">
          <select
            value={filters.series}
            onChange={e => setFilters({ series: e.target.value })}
            className={`${selectCls} w-full`}
            aria-label="Filter by series"
          >
            <option value="">All Series</option>
            {seriesList.map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </Sel>
      )}

      {tags.length > 0 && (
        <Sel width="w-32">
          <select
            value={filters.tag}
            onChange={e => setFilters({ tag: e.target.value })}
            className={`${selectCls} w-full`}
            aria-label="Filter by tag"
          >
            <option value="">All Tags</option>
            {tags.map(t => (
              <option key={t.id} value={t.name}>{t.name} ({t.book_count})</option>
            ))}
          </select>
        </Sel>
      )}

      <Sel width="w-36">
        <select
          value={filters.sort}
          onChange={e => setFilters({ sort: e.target.value as typeof filters.sort })}
          className={`${selectCls} w-full`}
          aria-label="Sort by"
        >
          {SORT_OPTIONS.map(o => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </Sel>

      <button
        type="button"
        onClick={toggleOrder}
        className="shrink-0 px-3 py-1.5 rounded-lg border border-line bg-surface-raised text-ink text-sm hover:border-line-strong transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent"
        aria-label={`Sort ${filters.order === 'asc' ? 'ascending' : 'descending'} — click to toggle`}
      >
        {filters.order === 'asc' ? '↑ Asc' : '↓ Desc'}
      </button>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearFilters}
          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded text-sm text-ink-muted border border-line hover:text-ink hover:bg-surface-raised transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent"
          aria-label="Clear all filters"
        >
          <X size={13} />
          Clear
        </button>
      )}
    </div>
  )

  // Shared view controls — used in desktop row and mobile panel
  const viewControls = (
    <div className="flex flex-wrap items-center gap-2">
      {/* Grid size — only in grid mode */}
      {viewMode === 'grid' && <GridSizeSlider />}

      {/* View mode toggle */}
      <button
        type="button"
        onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
        aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
        className="h-8 px-2.5 rounded-lg border border-line bg-surface-raised text-ink-muted hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-hidden focus:border-accent focus:ring-1 focus:ring-accent"
      >
        {viewMode === 'grid' ? <Grid2x2 size={15} /> : <List size={15} />}
      </button>
    </div>
  )

  return (
    <div className={[
      'sticky top-14 lg:top-0 z-30 bg-surface border-b border-line px-4 py-2.5 lg:py-3 flex flex-col gap-2',
      'transition-transform duration-300 ease-in-out',
      barHidden ? '-translate-y-full lg:translate-y-0' : 'translate-y-0',
    ].join(' ')}>

      {/* Mobile/tablet: search + panel triggers (hidden in selection mode) */}
      <div className={`lg:hidden flex items-center gap-2${selectionMode ? ' hidden' : ''}`}>
        <div className="flex-1">
          <SearchBar />
        </div>

        {!selectionMode && (
          <>
            {/* Filters trigger */}
            <button
              type="button"
              onClick={() => toggleMobilePanel('filters')}
              className={[
                'relative flex items-center justify-center w-10 h-10 shrink-0 rounded-lg border bg-surface-raised transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent',
                mobilePanel === 'filters'
                  ? 'border-accent text-accent bg-accent/10'
                  : hasActiveFilters
                    ? 'border-accent text-accent'
                    : 'border-line text-ink-muted hover:border-line-strong hover:text-ink',
              ].join(' ')}
              aria-expanded={mobilePanel === 'filters'}
              aria-label="Filters"
            >
              <SlidersHorizontal size={14} />
              {hasActiveFilters && mobilePanel !== 'filters' && (
                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-accent border-2 border-surface" />
              )}
            </button>

            {/* Views trigger */}
            <button
              type="button"
              onClick={() => toggleMobilePanel('views')}
              className={[
                'flex items-center justify-center w-10 h-10 shrink-0 rounded-lg border bg-surface-raised transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent',
                mobilePanel === 'views'
                  ? 'border-accent text-accent bg-accent/10'
                  : 'border-line text-ink-muted hover:border-line-strong hover:text-ink',
              ].join(' ')}
              aria-expanded={mobilePanel === 'views'}
              aria-label="View options"
            >
              {viewMode === 'grid' ? <Grid2x2 size={14} /> : <List size={14} />}
            </button>
          </>
        )}
      </div>

      {/* Desktop + mobile selection toolbar row */}
      <div className={`flex items-center justify-between gap-3${selectionMode ? '' : ' hidden lg:flex'}`}>
        {selectionMode ? (
          <div className="flex-1 min-w-0">
            {selectionToolbar}
          </div>
        ) : (
          <>
            {/* Desktop: search, filters and view controls in one wrapping row.
                When space runs out, controls flow onto a second row instead of
                stacking into a column. */}
            <div className="hidden lg:flex flex-1 min-w-0 flex-wrap items-center gap-2">
              <div className="w-56 xl:w-72 shrink-0">
                <SearchBar />
              </div>
              {renderFilterControls('contents')}
              <div className="ml-auto flex items-center gap-2 shrink-0">
                {viewControls}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Mobile: collapsible panels — only one shown at a time */}
      {!selectionMode && mobilePanel === 'filters' && (
        <div className="lg:hidden pb-1">
          {renderFilterControls()}
        </div>
      )}
      {!selectionMode && mobilePanel === 'views' && (
        <div className="lg:hidden pb-1">
          {viewControls}
        </div>
      )}
    </div>
  )
}

// Card size slider: snaps to three card widths, and the grid fits as many
// columns as it can at that width. Phones have their own sizes and value.
const SIZE_LABELS = ['Small', 'Medium', 'Large']

function GridSizeSlider() {
  const { gridSize, setGridSize, gridSizePhone, setGridSizePhone } = useStore()
  const isPhone = useIsPhone()
  const steps = isPhone ? PHONE_STEPS : DESKTOP_STEPS
  const index = nearestStep(isPhone ? gridSizePhone : gridSize, steps)
  const save = isPhone ? setGridSizePhone : setGridSize

  return (
    <label className="flex items-center gap-2 h-8 px-2.5 rounded-lg border border-line bg-surface-raised text-ink-muted flex-1 sm:flex-none">
      <Grid3x3 size={13} className="shrink-0" aria-hidden />
      <input
        type="range"
        min={0}
        max={steps.length - 1}
        step={1}
        value={index}
        onChange={e => save(steps[Number(e.target.value)])}
        className="grid-size-slider flex-1 sm:flex-none sm:w-20 min-w-0"
        aria-label="Card size"
        aria-valuetext={SIZE_LABELS[index]}
        title={SIZE_LABELS[index]}
      />
      <Square size={14} className="shrink-0" aria-hidden />
    </label>
  )
}
