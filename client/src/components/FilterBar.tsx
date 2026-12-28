import { useState, useEffect, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDownWideNarrow, ArrowUpNarrowWide, Check, CheckSquare, ChevronDown, Download, Grid2x2, Grid3x3,
  LayoutGrid, List, SlidersHorizontal, Sparkles, Square, Tag as TagIcon, Trash2, X,
} from 'lucide-react'
import { useStore } from '../store'
import * as api from '../api/client'
import { Tag, SortField } from '../types'
import SearchBar from './SearchBar'
import { useToast } from '../contexts/toast'
import { useIsPhone, nearestStep, PHONE_STEPS, DESKTOP_STEPS } from '../gridSize'
import { Menu, MenuDivider, MenuLabel, Segmented } from './ui'
import { ConfirmDialog, ConfirmRequest } from './Dialog'
import Spinner from './Spinner'

const FORMAT_OPTIONS = ['epub', 'pdf', 'mobi', 'azw3', 'fb2', 'djvu', 'cbz', 'cbr', 'txt']

const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: 'author', label: 'Author' },
  { value: 'title', label: 'Title' },
  { value: 'series', label: 'Series' },
  { value: 'published_date', label: 'Published' },
  { value: 'date_added', label: 'Date added' },
  { value: 'file_size', label: 'File size' },
]

// A filter chip: a native select styled as a pill, filled in when a value is set
function FilterChip({ value, onChange, label, children }: {
  value: string
  onChange: (v: string) => void
  label: string
  children: React.ReactNode
}) {
  const active = value !== ''
  return (
    <div className="relative shrink-0">
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label={label}
        className={[
          'h-8 max-w-[14rem] [field-sizing:content] appearance-none truncate rounded-full pl-3 pr-8 text-[13px] font-medium transition-colors',
          active
            ? 'bg-accent-solid text-white'
            : 'bg-panel text-ink-muted ring-1 ring-line-strong ring-inset hover:text-ink hover:bg-raised',
        ].join(' ')}
      >
        {children}
      </select>
      <ChevronDown className={`pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 ${active ? 'text-white/70' : 'text-ink-faint'}`} />
    </div>
  )
}

function SortMenu() {
  const { filters, setFilters } = useStore()
  const current = SORT_OPTIONS.find(o => o.value === filters.sort)?.label ?? 'Author'
  const Arrow = filters.order === 'asc' ? ArrowUpNarrowWide : ArrowDownWideNarrow
  return (
    <Menu
      align="end"
      width={220}
      trigger={({ ref, onClick, open }) => (
        <button ref={ref} type="button" onClick={onClick} aria-expanded={open} className="btn btn-ghost btn-sm shrink-0">
          <Arrow />
          <span className="text-ink-faint">Sort:</span> {current}
        </button>
      )}
    >
      {close => (
        <>
          <MenuLabel>Sort by</MenuLabel>
          {SORT_OPTIONS.map(o => (
            <button key={o.value} type="button" className="menu-item" onClick={() => { setFilters({ sort: o.value }); close() }}>
              <span className="flex-1">{o.label}</span>
              {filters.sort === o.value && <Check className="text-ink!" />}
            </button>
          ))}
          <MenuDivider />
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
            <span className="text-sm text-ink-muted">Order</span>
            <Segmented
              size="sm"
              value={filters.order}
              onChange={order => setFilters({ order })}
              options={[
                { value: 'asc', label: <ArrowUpNarrowWide />, title: 'Ascending' },
                { value: 'desc', label: <ArrowDownWideNarrow />, title: 'Descending' },
              ]}
            />
          </div>
        </>
      )}
    </Menu>
  )
}

const SIZE_OPTIONS = [
  { label: <Grid3x3 />, title: 'Small covers' },
  { label: <Grid2x2 />, title: 'Medium covers' },
  { label: <Square />, title: 'Large covers' },
]

function CardSizeControl() {
  const { gridSize, setGridSize, gridSizePhone, setGridSizePhone } = useStore()
  const isPhone = useIsPhone()
  const steps = isPhone ? PHONE_STEPS : DESKTOP_STEPS
  const index = nearestStep(isPhone ? gridSizePhone : gridSize, steps)
  const save = isPhone ? setGridSizePhone : setGridSize
  return (
    <Segmented
      value={String(index)}
      onChange={v => save(steps[Number(v)])}
      options={SIZE_OPTIONS.map((o, i) => ({ value: String(i), label: o.label, title: o.title }))}
    />
  )
}

function ViewModeControl() {
  const { viewMode, setViewMode } = useStore()
  return (
    <Segmented
      value={viewMode}
      onChange={setViewMode}
      options={[
        { value: 'grid', label: <LayoutGrid />, title: 'Grid' },
        { value: 'list', label: <List />, title: 'List' },
      ]}
    />
  )
}

export default function FilterBar({ total }: { total: number | null }) {
  const {
    filters, setFilters, viewMode,
    selectionMode, selectedBookIds, visibleBookIds, setSelectionMode, clearSelection, selectAllBooks,
  } = useStore()
  const [deleting, setDeleting] = useState(false)
  const [tagging, setTagging] = useState(false)
  const [clearingTags, setClearingTags] = useState(false)
  const [selectionHasTaggedBooks, setSelectionHasTaggedBooks] = useState(false)
  const [fetchMetaProgress, setFetchMetaProgress] = useState<{ done: number; total: number } | null>(null)
  const [cleanupProgress, setCleanupProgress] = useState<{ done: number; total: number } | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const { addToast } = useToast()
  const qc = useQueryClient()

  const { data: tags = [] } = useQuery<Tag[]>({ queryKey: ['tags'], queryFn: () => api.getTags() })
  const { data: authorList = [] } = useQuery<string[]>({ queryKey: ['authors'], queryFn: () => api.getAuthors() })
  const { data: seriesList = [] } = useQuery<string[]>({ queryKey: ['series'], queryFn: () => api.getSeries() })

  const refreshSelectionHasTaggedBooks = useCallback(async () => {
    if (!selectionMode || selectedBookIds.length === 0) {
      setSelectionHasTaggedBooks(false)
      return
    }
    try {
      const allTags = await Promise.all(selectedBookIds.map(id => api.getBookTags(id)))
      setSelectionHasTaggedBooks(allTags.some(t => t.length > 0))
    } catch {
      setSelectionHasTaggedBooks(false)
    }
  }, [selectionMode, selectedBookIds])

  useEffect(() => { refreshSelectionHasTaggedBooks() }, [refreshSelectionHasTaggedBooks])

  const activeFilterCount = [filters.format, filters.tag, filters.series, filters.author].filter(Boolean).length
  const hasActiveFilters = activeFilterCount > 0 || filters.sort !== 'author' || filters.order !== 'asc'
  const clearFilters = () => setFilters({ format: '', tag: '', author: '', series: '', sort: 'author', order: 'asc' })

  const invalidateLibrary = () => {
    qc.invalidateQueries({ queryKey: ['books'] })
    qc.invalidateQueries({ queryKey: ['authors'] })
    qc.invalidateQueries({ queryKey: ['series'] })
    qc.invalidateQueries({ queryKey: ['stats'] })
  }

  const n = selectedBookIds.length
  const plural = (k: number) => `${k} book${k !== 1 ? 's' : ''}`

  const handleBulkDelete = () => {
    if (n === 0) return
    setConfirm({
      title: `Delete ${plural(n)}?`,
      body: 'The files are removed from your library folder. This cannot be undone.',
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        setDeleting(true)
        try {
          await api.bulkDeleteBooks(selectedBookIds)
          setSelectionMode(false)
          invalidateLibrary()
          addToast('success', `Deleted ${plural(n)}`)
        } catch (e) {
          addToast('error', (e as Error).message)
        } finally {
          setDeleting(false)
        }
      },
    })
  }

  const handleBulkTag = async (tagName: string) => {
    if (!tagName || n === 0) return
    setTagging(true)
    try {
      await api.bulkAddTag(selectedBookIds, tagName)
      setSelectionHasTaggedBooks(true)
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['tags'] })
      addToast('success', `Tagged ${plural(n)} with ${tagName}`)
    } finally {
      setTagging(false)
    }
  }

  const handleBulkClearTags = async () => {
    if (n === 0) return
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
    if (n === 0 || fetchMetaProgress) return
    const ids = [...selectedBookIds]
    setFetchMetaProgress({ done: 0, total: ids.length })
    // One at a time, to show progress and go easy on the metadata sources
    for (let i = 0; i < ids.length; i++) {
      try { await api.bulkFetchMetadata([ids[i]]) } catch { /* keep going */ }
      setFetchMetaProgress({ done: i + 1, total: ids.length })
    }
    setFetchMetaProgress(null)
    invalidateLibrary()
    addToast('success', `Fetched metadata for ${plural(ids.length)}`)
  }

  const handleBulkCleanup = async () => {
    if (n === 0 || cleanupProgress) return
    setCleanupProgress({ done: 0, total: n })
    // Refresh shortly after each batch starts so the books being cleaned show
    // their indicator; the library keeps polling while any of them are
    const showCleaning = () => setTimeout(() => qc.invalidateQueries({ queryKey: ['books'] }), 400)
    showCleaning()
    const res = await api.cleanupInBatches(selectedBookIds, (done, t) => {
      setCleanupProgress({ done, total: t })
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

  // ── Selection toolbar ──────────────────────────────────────────────────
  if (selectionMode) {
    return (
      <div className="shrink-0 border-b border-line px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelectionMode(false)} className="btn btn-ghost btn-icon btn-sm" aria-label="Exit selection" title="Exit selection">
              <X />
            </button>
            <span className="text-sm font-semibold tabular-nums text-ink">{n} selected</span>
          </div>

          <div className="flex items-center gap-1">
            <button type="button" onClick={() => selectAllBooks(visibleBookIds)} className="btn btn-ghost btn-sm">Select page</button>
            <button type="button" onClick={handleSelectAllLibrary} className="btn btn-ghost btn-sm">
              Select all{total != null ? ` ${total.toLocaleString()}` : ''}
            </button>
            {n > 0 && <button type="button" onClick={clearSelection} className="btn btn-ghost btn-sm">Clear</button>}
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={handleBulkFetchMetadata} disabled={n === 0 || fetchMetaProgress !== null} className="btn btn-secondary btn-sm">
              {fetchMetaProgress ? <Spinner size={14} /> : <Download />}
              {fetchMetaProgress ? `${fetchMetaProgress.done}/${fetchMetaProgress.total}` : 'Fetch metadata'}
            </button>
            <button type="button" onClick={handleBulkCleanup} disabled={n === 0 || cleanupProgress !== null} className="btn btn-secondary btn-sm" title="Run EPUB cleanup on the selected books">
              {cleanupProgress ? <Spinner size={14} /> : <Sparkles />}
              {cleanupProgress ? `${cleanupProgress.done}/${cleanupProgress.total}` : 'Clean up'}
            </button>
            {(tags.length > 0 || selectionHasTaggedBooks) && (
              <Menu
                align="end"
                width={220}
                trigger={({ ref, onClick, open }) => (
                  <button ref={ref} type="button" onClick={onClick} aria-expanded={open} disabled={n === 0 || tagging || clearingTags} className="btn btn-secondary btn-sm">
                    {tagging || clearingTags ? <Spinner size={14} /> : <TagIcon />} Tag <ChevronDown className="-mr-1 text-ink-faint" />
                  </button>
                )}
              >
                {close => (
                  <div className="max-h-72 overflow-y-auto">
                    {tags.length > 0 && <MenuLabel>Add tag</MenuLabel>}
                    {tags.map(t => (
                      <button key={t.id} type="button" className="menu-item" onClick={() => { close(); handleBulkTag(t.name) }}>
                        <TagIcon /> <span className="flex-1 truncate">{t.name}</span>
                        <span className="text-xs text-ink-faint">{t.book_count}</span>
                      </button>
                    ))}
                    {selectionHasTaggedBooks && (
                      <>
                        <MenuDivider />
                        <button type="button" className="menu-item menu-item-danger" onClick={() => { close(); handleBulkClearTags() }}>
                          <X /> Remove all tags
                        </button>
                      </>
                    )}
                  </div>
                )}
              </Menu>
            )}
            <button type="button" onClick={handleBulkDelete} disabled={n === 0 || deleting} className="btn btn-danger-soft btn-sm">
              {deleting ? <Spinner size={14} /> : <Trash2 />} Delete
            </button>
          </div>
        </div>
        <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      </div>
    )
  }

  // ── Filters ────────────────────────────────────────────────────────────
  const chips = (
    <>
      <FilterChip label="Filter by format" value={filters.format} onChange={format => setFilters({ format })}>
        <option value="">All formats</option>
        {FORMAT_OPTIONS.map(f => <option key={f} value={f}>{f.toUpperCase()}</option>)}
      </FilterChip>
      {authorList.length > 0 && (
        <FilterChip label="Filter by author" value={filters.author} onChange={author => setFilters({ author })}>
          <option value="">All authors</option>
          {authorList.map(a => <option key={a} value={a}>{a}</option>)}
        </FilterChip>
      )}
      {seriesList.length > 0 && (
        <FilterChip label="Filter by series" value={filters.series} onChange={series => setFilters({ series })}>
          <option value="">All series</option>
          {seriesList.map(s => <option key={s} value={s}>{s}</option>)}
        </FilterChip>
      )}
      {tags.length > 0 && (
        <FilterChip label="Filter by tag" value={filters.tag} onChange={tag => setFilters({ tag })}>
          <option value="">All tags</option>
          {tags.map(t => <option key={t.id} value={t.name}>{t.name} ({t.book_count})</option>)}
        </FilterChip>
      )}
      {hasActiveFilters && (
        <button type="button" onClick={clearFilters} className="btn btn-ghost btn-sm shrink-0 text-ink-faint">
          <X /> Reset
        </button>
      )}
    </>
  )

  return (
    <div className="shrink-0 border-b border-line">
      {/* Desktop */}
      <div className="hidden px-6 pt-5 pb-3 lg:block">
        <div className="flex items-center gap-4">
          <div className="min-w-0 mr-auto">
            <h1 className="text-xl font-semibold tracking-tight text-ink">Library</h1>
            <p className="text-[13px] text-ink-muted tabular-nums">
              {total == null ? ' ' : `${total.toLocaleString()} ${total === 1 ? 'book' : 'books'}${filters.q || activeFilterCount ? ' found' : ''}`}
            </p>
          </div>
          <div className="w-64 xl:w-80">
            <SearchBar />
          </div>
          {viewMode === 'grid' && <CardSizeControl />}
          <ViewModeControl />
          <button type="button" onClick={() => setSelectionMode(true)} className="btn btn-secondary btn-sm" title="Select books">
            <CheckSquare /> Select
          </button>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{chips}</div>
          <SortMenu />
        </div>
      </div>

      {/* Phone and tablet */}
      <div className="px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1"><SearchBar autoFocusShortcut={false} /></div>
          <button
            type="button"
            onClick={() => setFiltersOpen(v => !v)}
            aria-expanded={filtersOpen}
            aria-label="Filters and view"
            className={`btn btn-icon relative ${filtersOpen ? 'btn-primary' : 'btn-soft'}`}
          >
            <SlidersHorizontal />
            {activeFilterCount > 0 && !filtersOpen && (
              <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-accent text-[10px] font-semibold text-white ring-2 ring-canvas">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button type="button" onClick={() => setSelectionMode(true)} className="btn btn-soft btn-icon" aria-label="Select books">
            <CheckSquare />
          </button>
        </div>
        {filtersOpen && (
          <div className="anim-fade mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">{chips}</div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SortMenu />
              <div className="flex items-center gap-2">
                {viewMode === 'grid' && <CardSizeControl />}
                <ViewModeControl />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
