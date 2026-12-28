import { useState, useRef, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient, QueryClient } from '@tanstack/react-query'
import {
  AlertCircle, ArrowLeft, Check, Download, Ellipsis, ImagePlus, Plus, Search, Send, Sparkles, Tablet, Trash2, X,
} from 'lucide-react'
import * as api from '../api/client'
import { Book, Tag, MetaResult, EmailAddress } from '../types'
import MetaDialog from '../components/MetaDialog'
import CoverDialog from '../components/CoverDialog'
import SendDialog from '../components/SendDialog'
import { ConfirmDialog, ConfirmRequest } from '../components/Dialog'
import Spinner from '../components/Spinner'
import { Cover, Field, Menu, MenuDivider, MenuLabel, ProgressBar, formatBytes, formatDate, formatPercent } from '../components/ui'
import { useToast } from '../contexts/toast'
import { useStore } from '../store'

interface BookPageProps {
  bookId: number
  onClose: () => void
  onDelete: () => void
}

// The book as it appears in any cached library page, if there is one
function findListedBook(qc: QueryClient, bookId: number): Book | undefined {
  for (const [, page] of qc.getQueriesData<{ books: Book[] }>({ queryKey: ['books'] })) {
    const found = page?.books?.find(b => b.id === bookId)
    if (found) return found
  }
  return undefined
}

function formatSyncDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

// ─── Tag picker: chips for the book's tags plus an "Add tag" menu ─────────────

function TagPicker({ allTags, bookTags, onAdd, onRemove }: {
  allTags: Tag[]
  bookTags: string[]
  onAdd: (name: string) => void
  onRemove: (name: string) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {bookTags.map(name => (
        <span key={name} className="inline-flex h-7 items-center gap-1 rounded-full bg-ink/[0.06] pl-3 pr-1 text-[13px] font-medium text-ink">
          {name}
          <button type="button" onClick={() => onRemove(name)} className="rounded-full p-0.5 text-ink-faint hover:bg-ink/10 hover:text-ink" aria-label={`Remove tag ${name}`}>
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <Menu
        width={220}
        trigger={({ ref, onClick, open }) => (
          <button ref={ref} type="button" onClick={onClick} aria-expanded={open}
            className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[13px] font-medium text-ink-muted border border-dashed border-line-strong hover:text-ink hover:bg-ink/[0.04]">
            <Plus className="size-3.5" /> Add tag
          </button>
        )}
      >
        {() => (
          <div className="max-h-64 overflow-y-auto">
            {allTags.length === 0 ? (
              <p className="px-2.5 py-2 text-[13px] text-ink-muted">No tags yet. Create them in Settings, Library.</p>
            ) : (
              <>
                <MenuLabel>Tags</MenuLabel>
                {allTags.map(tag => {
                  const on = bookTags.includes(tag.name)
                  return (
                    <button key={tag.id} type="button" className="menu-item" onClick={() => (on ? onRemove(tag.name) : onAdd(tag.name))}>
                      <span className={`flex size-4 shrink-0 items-center justify-center rounded ring-1 ring-inset ${on ? 'bg-accent ring-accent' : 'ring-line-strong'}`}>
                        {on && <Check className="size-3 text-white!" strokeWidth={3} />}
                      </span>
                      <span className="flex-1 truncate">{tag.name}</span>
                      <span className="text-xs text-ink-faint">{tag.book_count}</span>
                    </button>
                  )
                })}
              </>
            )}
          </div>
        )}
      </Menu>
    </div>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function BookPage({ bookId, onClose, onDelete }: BookPageProps) {
  const qc = useQueryClient()
  const { addToast } = useToast()
  const sidebarCollapsed = useStore(s => s.sidebarCollapsed)

  const { data: book, isLoading, isError } = useQuery<Book>({
    queryKey: ['book', bookId],
    queryFn: () => api.getBook(bookId),
    // Show the copy already in the library list right away, so opening a book
    // doesn't go library, then spinner, then page
    placeholderData: () => findListedBook(qc, bookId),
    // Poll while a cleanup runs (on upload or from the library) until it's done
    refetchInterval: q => (q.state.data?.cleaning ? 2000 : false),
  })
  const { data: allTags = [] } = useQuery<Tag[]>({ queryKey: ['tags'], queryFn: () => api.getTags() })
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings, staleTime: 60_000 })
  const { data: emailAddresses = [] } = useQuery<EmailAddress[]>({
    queryKey: ['emailAddresses'],
    queryFn: () => api.getEmailAddresses(),
    staleTime: 5 * 60 * 1000,
  })

  const [title, setTitle] = useState(book?.title ?? '')
  const [author, setAuthor] = useState(book?.author ?? '')
  const [publishedDate, setPublishedDate] = useState(book?.published_date ?? '')
  const [series, setSeries] = useState(book?.series ?? '')
  const [seriesOrder, setSeriesOrder] = useState(book?.series_order != null ? String(book.series_order) : '')

  // Tag and cover changes are held locally and committed on Save
  const [pendingTagsAdded, setPendingTagsAdded] = useState<string[]>([])
  const [pendingTagsRemoved, setPendingTagsRemoved] = useState<string[]>([])
  const [pendingCoverUrl, setPendingCoverUrl] = useState<string | null>(null)
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null)
  const [pendingCoverPreview, setPendingCoverPreview] = useState<string | null>(null)
  const objectUrlRef = useRef<string | null>(null)

  const [showMetaDialog, setShowMetaDialog] = useState(false)
  const [showCoverDialog, setShowCoverDialog] = useState(false)
  const [showSendDialog, setShowSendDialog] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  const resetForm = (b: Book) => {
    setTitle(b.title ?? '')
    setAuthor(b.author ?? '')
    setPublishedDate(b.published_date ?? '')
    setSeries(b.series ?? '')
    setSeriesOrder(b.series_order != null ? String(b.series_order) : '')
    setPendingTagsAdded([])
    setPendingTagsRemoved([])
  }

  // Sync the form when the book data changes. This runs during render rather
  // than in an effect: an effect left one painted frame where the fields were
  // empty and the "Unsaved changes" bar popped up and vanished.
  const [syncedBook, setSyncedBook] = useState(book)
  if (book !== syncedBook) {
    setSyncedBook(book)
    if (book) resetForm(book)
  }

  // Hold the spinner back briefly so a quick load doesn't flash it
  const [showSpinner, setShowSpinner] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShowSpinner(true), 300)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current) }, [])

  // Escape goes back to the library, unless a dialog or a text field has focus
  useEffect(() => {
    if (showMetaDialog || showCoverDialog || showSendDialog || confirm) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (document.querySelector('[role="menu"]')) return
      onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [showMetaDialog, showCoverDialog, showSendDialog, confirm, onClose])

  const displayTags = book
    ? [...book.tags.filter(t => !pendingTagsRemoved.includes(t)), ...pendingTagsAdded]
    : []

  function addTag(name: string) {
    if (pendingTagsRemoved.includes(name)) setPendingTagsRemoved(prev => prev.filter(t => t !== name))
    else if (!displayTags.includes(name)) setPendingTagsAdded(prev => [...prev, name])
  }

  function removeTag(name: string) {
    if (pendingTagsAdded.includes(name)) setPendingTagsAdded(prev => prev.filter(t => t !== name))
    else setPendingTagsRemoved(prev => [...prev, name])
  }

  function setPendingCover(cover: { url: string } | { file: File }) {
    if (objectUrlRef.current) { URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = null }
    if ('file' in cover) {
      const objUrl = URL.createObjectURL(cover.file)
      objectUrlRef.current = objUrl
      setPendingCoverFile(cover.file)
      setPendingCoverUrl(null)
      setPendingCoverPreview(objUrl)
    } else {
      setPendingCoverFile(null)
      setPendingCoverUrl(cover.url)
      setPendingCoverPreview(cover.url)
    }
  }

  function clearPendingCover() {
    if (objectUrlRef.current) { URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = null }
    setPendingCoverFile(null)
    setPendingCoverUrl(null)
    setPendingCoverPreview(null)
  }

  const dirty = !!book && (
    title !== (book.title ?? '') ||
    author !== (book.author ?? '') ||
    publishedDate !== (book.published_date ?? '') ||
    series !== (book.series ?? '') ||
    seriesOrder !== (book.series_order != null ? String(book.series_order) : '') ||
    pendingTagsAdded.length > 0 || pendingTagsRemoved.length > 0 ||
    pendingCoverPreview !== null
  )

  const saveMutation = useMutation({
    mutationFn: async () => {
      await api.updateBook(bookId, {
        title: title || null,
        author: author || null,
        published_date: publishedDate || null,
        series: series || null,
        series_order: seriesOrder !== '' ? Number(seriesOrder) : null,
      })
      if (pendingCoverFile) {
        await api.uploadCoverFile(bookId, pendingCoverFile).catch(() => {})
        if (book?.file_format?.toLowerCase() === 'epub') await api.embedCover(bookId).catch(() => {})
      } else if (pendingCoverUrl) {
        await api.setCoverFromUrl(bookId, pendingCoverUrl).catch(() => {})
      }
      for (const name of pendingTagsAdded) await api.addBookTag(bookId, name).catch(() => {})
      for (const name of pendingTagsRemoved) {
        const tagObj = allTags.find(t => t.name === name)
        if (tagObj) await api.removeBookTag(bookId, tagObj.id).catch(() => {})
      }
      // Fetch once every write is done so the cover and dates are final
      return api.getBook(bookId)
    },
    onSuccess: updated => {
      qc.setQueriesData<{ books: Book[]; total: number; pages: number; page: number }>(
        { queryKey: ['books'] },
        old => old ? { ...old, books: old.books.map(b => b.id === bookId ? { ...b, ...updated } : b) } : old,
      )
      qc.setQueryData(['book', bookId], updated)
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['book', bookId] })
      qc.invalidateQueries({ queryKey: ['tags'] })
      qc.invalidateQueries({ queryKey: ['authors'] })
      qc.invalidateQueries({ queryKey: ['series'] })
      clearPendingCover()
      addToast('success', 'Changes saved')
    },
    onError: (e: Error) => addToast('error', e.message || 'Failed to save changes'),
  })

  const cleanupMutation = useMutation({
    mutationFn: () => api.cleanupBook(bookId),
    onSuccess: ({ actions, book: cleaned }) => {
      qc.setQueryData(['book', bookId], cleaned)
      qc.invalidateQueries({ queryKey: ['books'] })
      addToast('success', actions.length ? `Cleaned up: ${actions.join('; ')}` : 'Nothing to clean up')
    },
    onError: (e: Error) => addToast('error', e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteBook(bookId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['authors'] })
      qc.invalidateQueries({ queryKey: ['series'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
      addToast('success', 'Book deleted')
      onDelete()
    },
    onError: (e: Error) => addToast('error', e.message),
  })

  const coverUrl = pendingCoverPreview ?? (book?.cover_filename ? `/api/books/${bookId}/cover?t=${book?.date_modified ?? ''}` : null)
  const isSaving = saveMutation.isPending
  const isCleaning = cleanupMutation.isPending || !!book?.cleaning
  const isEpub = book?.file_format?.toLowerCase() === 'epub'
  const displayTitle = book ? (book.title || book.filename) : ''
  const progress = book?.progress?.percentage ?? null

  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-4 pt-4 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-6">
        <button type="button" onClick={onClose} className="btn btn-ghost btn-sm -ml-3 mb-4 lg:mb-8">
          <ArrowLeft /> Library
        </button>

        {isLoading && showSpinner && <div className="flex justify-center py-32 text-ink-faint"><Spinner size={28} /></div>}

        {isError && (
          <div className="flex flex-col items-center gap-3 py-32 text-ink-muted">
            <AlertCircle className="size-8 text-danger" />
            <p className="text-sm">Couldn't load this book.</p>
          </div>
        )}

        {book && (
          <>
            {/* ── Hero ───────────────────────────────────────────────── */}
            <div className="grid gap-8 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14">
              <div className="mx-auto w-48 md:mx-0 md:w-full">
                <button
                  type="button"
                  onClick={() => setShowCoverDialog(true)}
                  disabled={isCleaning}
                  aria-label="Change cover"
                  className="group relative block w-full rounded-lg"
                >
                  <Cover
                    src={coverUrl}
                    title={displayTitle}
                    author={book.author}
                    size="lg"
                    rounded="rounded-lg"
                    className="aspect-[2/3] w-full shadow-cover-lg transition-transform duration-300 [@media(hover:hover)]:group-hover:-translate-y-1"
                  />
                  <span className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-1.5 rounded-full bg-black/60 py-2 text-[13px] font-medium text-white opacity-0 backdrop-blur-md transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
                    <ImagePlus className="size-4" /> Change cover
                  </span>
                </button>
                {pendingCoverPreview && (
                  <p className="mt-3 text-center text-[13px] text-ink-muted">
                    New cover, not saved yet.{' '}
                    <button type="button" onClick={clearPendingCover} className="font-medium text-ink underline underline-offset-2">Undo</button>
                  </p>
                )}
              </div>

              <div className="min-w-0 md:pt-2">
                {book.series && (
                  <p className="mb-2 text-xs font-semibold tracking-wider text-accent uppercase">
                    {book.series}{book.series_order != null && ` · Book ${book.series_order}`}
                  </p>
                )}
                <h1 className="font-serif text-[2rem] leading-[1.1] font-medium tracking-tight text-ink break-words sm:text-[2.6rem]">
                  {displayTitle}
                </h1>
                <p className="mt-2 text-lg text-ink-muted">{book.author || 'Unknown author'}</p>

                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-muted">
                  <span className="badge uppercase">{book.file_format}</span>
                  <span>{formatBytes(book.file_size)}</span>
                  {book.published_date && <><span className="text-ink-faint">·</span><span>{book.published_date.slice(0, 4)}</span></>}
                  {book.page_count ? <><span className="text-ink-faint">·</span><span>{book.page_count} pages</span></> : null}
                  <span className="text-ink-faint">·</span>
                  <span>Added {formatDate(book.date_added)}</span>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-2">
                  <a href={api.getDownloadUrl(book.id)} download className="btn btn-primary">
                    <Download /> Download
                  </a>
                  {emailAddresses.length > 0 && (
                    <button type="button" onClick={() => setShowSendDialog(true)} className="btn btn-secondary">
                      <Send /> Send
                    </button>
                  )}
                  <button type="button" onClick={() => setShowMetaDialog(true)} disabled={isCleaning} className="btn btn-secondary">
                    <Search /> Find metadata
                  </button>
                  <Menu
                    align="end"
                    width={220}
                    trigger={({ ref, onClick, open }) => (
                      <button ref={ref} type="button" onClick={onClick} aria-expanded={open} aria-label="More actions" className="btn btn-secondary btn-icon">
                        {cleanupMutation.isPending || deleteMutation.isPending ? <Spinner size={16} /> : <Ellipsis />}
                      </button>
                    )}
                  >
                    {close => (
                      <>
                        {isEpub && (
                          <button type="button" className="menu-item" disabled={isCleaning}
                            title="Runs the cleanup steps chosen in Settings, using the saved details"
                            onClick={() => { close(); cleanupMutation.mutate() }}>
                            <Sparkles /> Clean up EPUB
                          </button>
                        )}
                        <button type="button" className="menu-item" onClick={() => { close(); setShowCoverDialog(true) }} disabled={isCleaning}>
                          <ImagePlus /> Change cover
                        </button>
                        <MenuDivider />
                        <button type="button" className="menu-item menu-item-danger" disabled={isCleaning || deleteMutation.isPending}
                          onClick={() => {
                            close()
                            setConfirm({
                              title: 'Delete this book?',
                              body: <>"{displayTitle}" and its file will be removed from your library. This cannot be undone.</>,
                              confirmLabel: 'Delete book',
                              danger: true,
                              onConfirm: () => deleteMutation.mutate(),
                            })
                          }}>
                          <Trash2 /> Delete book
                        </button>
                      </>
                    )}
                  </Menu>
                </div>

                {/* Reading progress from KOReader */}
                <div className="mt-8 rounded-xl bg-ink/[0.03] p-4 ring-1 ring-line">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-ink">Reading progress</span>
                    <span className="text-sm tabular-nums text-ink-muted">
                      {progress != null ? formatPercent(progress) : 'Not synced yet'}
                    </span>
                  </div>
                  <ProgressBar value={progress ?? 0} className="mt-3" />
                  {book.devices?.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-[13px] text-ink-muted">
                      {book.devices.map((d, i) => (
                        <li key={i} className="flex items-center justify-between gap-3">
                          <span className="flex min-w-0 items-center gap-2">
                            <Tablet className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
                            <span className="truncate text-ink">{d.device || 'Unknown device'}</span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {d.percentage != null ? `${Math.round(d.percentage * 100)}%` : ''}
                            {d.timestamp ? ` · ${formatSyncDate(d.timestamp)}` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {isCleaning && (
              <div role="status" className="mt-8 flex items-center gap-2.5 rounded-xl bg-accent/10 px-4 py-3 text-sm text-ink ring-1 ring-accent/25">
                <Spinner size={16} className="text-accent" />
                Cleaning up this EPUB. Editing is paused until it finishes.
              </div>
            )}

            {/* ── Details form ───────────────────────────────────────── */}
            <fieldset disabled={isCleaning} className="mt-12 min-w-0 disabled:opacity-60">
              <div className="border-b border-line pb-4">
                <h2 className="text-base font-semibold text-ink">Details</h2>
                <p className="hint">Changes are written to the library, and into EPUB files when metadata writing is on.</p>
              </div>

              <div className="grid grid-cols-6 gap-x-4 gap-y-5 pt-6 sm:gap-x-6">
                <Field label="Title" htmlFor="bk-title" className="col-span-6 sm:col-span-3">
                  <input id="bk-title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Unknown title" className="field" />
                </Field>
                <Field label="Author" htmlFor="bk-author" className="col-span-6 sm:col-span-3">
                  <input id="bk-author" value={author} onChange={e => setAuthor(e.target.value)} placeholder="Unknown author" className="field" />
                </Field>
                <Field label="Series" htmlFor="bk-series" className="col-span-6 sm:col-span-3">
                  <input id="bk-series" value={series} onChange={e => setSeries(e.target.value)} placeholder="None" className="field" />
                </Field>
                <Field label="Number" htmlFor="bk-order" className="col-span-2 sm:col-span-1">
                  <input id="bk-order" type="number" inputMode="numeric" value={seriesOrder} onChange={e => setSeriesOrder(e.target.value)} placeholder="-" min={0} step={1} className="field" />
                </Field>
                <Field label="Year" htmlFor="bk-year" className="col-span-4 sm:col-span-2">
                  <input id="bk-year" value={publishedDate} onChange={e => setPublishedDate(e.target.value)} placeholder="YYYY" className="field" />
                </Field>
                <div className="col-span-6">
                  <span className="label mb-2">Tags</span>
                  <TagPicker allTags={allTags} bookTags={displayTags} onAdd={addTag} onRemove={removeTag} />
                </div>
              </div>
            </fieldset>

            {/* ── File ───────────────────────────────────────────────── */}
            <div className="mt-12">
              <div className="border-b border-line pb-4">
                <h2 className="text-base font-semibold text-ink">File</h2>
              </div>
              <dl className="divide-y divide-line text-sm">
                {([
                  ['Format', book.file_format?.toUpperCase()],
                  ['Size', formatBytes(book.file_size)],
                  ['ISBN', book.isbn13 || book.isbn],
                  ['Publisher', book.publisher],
                  ['Language', book.language],
                  ['Added', formatDate(book.date_added)],
                  ['Modified', formatDate(book.date_modified)],
                ] as [string, string | null | undefined][]).filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-3 gap-4 py-3">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd className="col-span-2 text-ink">{v}</dd>
                  </div>
                ))}
                <div className="grid grid-cols-3 gap-4 py-3">
                  <dt className="text-ink-muted">Filename</dt>
                  <dd className="col-span-2 font-mono text-xs leading-5 text-ink-muted break-all">{book.filename}</dd>
                </div>
              </dl>
            </div>
          </>
        )}
      </div>

      {/* Floating save bar, shown while there are unsaved edits */}
      {book && (dirty || isSaving) && (
        <div className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] ${sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64'}`}>
          <div className="anim-toast pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-full bg-zinc-900 py-2 pr-2 pl-5 text-white shadow-2xl ring-1 ring-white/10 dark:bg-zinc-800">
            <span className="flex-1 text-sm">Unsaved changes</span>
            <button type="button" onClick={() => { resetForm(book); clearPendingCover() }} disabled={isSaving} className="btn btn-sm text-white/70 hover:bg-white/10 hover:text-white">
              Discard
            </button>
            <button type="button" onClick={() => saveMutation.mutate()} disabled={isSaving || isCleaning} className="btn btn-sm bg-white text-zinc-900 hover:bg-white/90">
              {isSaving ? <Spinner size={14} /> : <Check />} Save
            </button>
          </div>
        </div>
      )}

      {showCoverDialog && book && (
        <CoverDialog
          bookTitle={book.title ?? undefined}
          bookAuthor={book.author ?? undefined}
          onClose={() => setShowCoverDialog(false)}
          onSelected={cover => { setPendingCover(cover); setShowCoverDialog(false) }}
        />
      )}

      {showMetaDialog && book && (
        <MetaDialog
          bookTitle={book.title ?? book.filename}
          bookAuthor={book.author ?? undefined}
          onClose={() => setShowMetaDialog(false)}
          onApplied={(result: MetaResult) => {
            if (result.title) setTitle(result.title)
            if (result.author) setAuthor(result.author)
            if (result.published_date) setPublishedDate(result.published_date)
            // Apply the result's cover too, unless that's turned off in Settings
            if (settings?.apply_meta_cover !== 'false' && result.cover_url) setPendingCover({ url: result.cover_url })
          }}
        />
      )}

      {showSendDialog && book && (
        <SendDialog bookId={book.id} bookTitle={book.title} emailAddresses={emailAddresses} onClose={() => setShowSendDialog(false)} />
      )}

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}
