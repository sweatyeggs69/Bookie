import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, BookOpen, ChevronLeft, ChevronRight, Plus, SearchX } from 'lucide-react'
import { useStore } from '../store'
import * as api from '../api/client'
import FilterBar from '../components/FilterBar'
import BookCard, { CARD_INFO_H } from '../components/BookCard'
import BookListItem from '../components/BookListItem'
import BookPage from './BookPage'
import { EmptyState } from '../components/ui'
import Spinner from '../components/Spinner'
import { useIsPhone, snapSize, PHONE_STEPS, DESKTOP_STEPS } from '../gridSize'

function getPageNumbers(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const result: (number | '…')[] = [1]
  if (current > 3) result.push('…')
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) result.push(p)
  if (current < total - 2) result.push('…')
  result.push(total)
  return result
}

// The open book lives in the URL hash (#book/123) so the browser back
// button and a page refresh both behave like the other views.
function getHashBookId(): number | null {
  const m = window.location.hash.match(/^#book\/(\d+)$/)
  return m ? Number(m[1]) : null
}

function useBookRoute() {
  const [bookId, setBookId] = useState<number | null>(getHashBookId)
  // True when the book was opened from the grid, so closing can step back in history
  const pushedRef = useRef(false)

  useEffect(() => {
    const onHashChange = () => setBookId(getHashBookId())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // Layout effect, so the book page is at the top before it first paints
  // instead of showing at the library's scroll position and then jumping
  useLayoutEffect(() => {
    if (bookId !== null) window.scrollTo(0, 0)
    else pushedRef.current = false
  }, [bookId])

  const open = (id: number) => {
    pushedRef.current = true
    window.location.hash = `book/${id}`
  }

  const close = () => {
    if (pushedRef.current) {
      history.back()
    } else {
      history.replaceState(null, '', window.location.pathname + window.location.search)
      setBookId(null)
    }
  }

  return { bookId, open, close }
}

// ─── Fit maths ───────────────────────────────────────────────────────────────
// The library shows exactly one screen of books with no scrolling, so the page
// size comes from the layout. Only the content area is measured; its size
// doesn't depend on the cards, so nothing here can feed back into itself.

const GAP_DESKTOP = 24
const GAP_PHONE = 14
const LIST_GAP = 2

interface GridLayout { rows: number; cols: number; cardW: number; gap: number }

const cardHeight = (cardW: number) => cardW * 1.5 + CARD_INFO_H

// Widest card for which `rows` rows fit in height h
function widthForRows(h: number, rows: number, gap: number) {
  const cardH = (h - gap * (rows - 1)) / rows
  return (cardH - CARD_INFO_H) / 1.5
}

// `target` is the chosen card width. Rows are fitted to the height at about
// that width, squeezing in one more row if the cards only shrink up to 15%
// for it, and as many columns as fit at the resulting width are used.
function gridLayout(w: number, h: number, target: number): GridLayout {
  const gap = GAP_DESKTOP
  const fitH = h - 0.5
  let rows = Math.max(1, Math.floor((fitH + gap) / (cardHeight(target) + gap)))
  if (widthForRows(fitH, rows + 1, gap) >= target * 0.85) rows += 1
  const maxW = widthForRows(fitH, rows, gap)
  const baseW = Math.max(40, Math.min(maxW, target * 1.1, w))
  let cols = Math.max(1, Math.floor((w + gap) / (baseW + gap)))
  // Rather than leave a strip empty on the right, fit one more column when
  // the cards only shrink a little for it
  if ((w - gap * cols) / (cols + 1) >= target * 0.85) cols += 1
  // Then spread the columns across the full width, as far as the height allows
  const cardW = Math.max(40, Math.floor(Math.min((w - gap * (cols - 1)) / cols, maxW)))
  return { rows, cols, cardW, gap }
}

// On phones, empty space at the sides is wasted, so columns stretch to fill
function phoneLayout(w: number, h: number, target: number): GridLayout {
  const gap = GAP_PHONE
  const cols = Math.max(1, Math.floor((w + gap) / (target + gap)))
  const colW = Math.min(w, (w - gap * (cols - 1)) / cols)
  const fitH = h - 0.5
  let rows = Math.max(1, Math.floor((fitH + gap) / (cardHeight(colW) + gap)))
  if (widthForRows(fitH, rows + 1, gap) >= colW * 0.85) rows += 1
  const cardW = Math.max(40, Math.floor(Math.min(colW, widthForRows(fitH, rows, gap))))
  return { rows, cols, cardW, gap }
}

function useFitLayout(viewMode: 'grid' | 'list', target: number, isPhone: boolean) {
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const [areaSize, setAreaSize] = useState({ w: 0, h: 0 })
  const [items, setItems] = useState<HTMLDivElement | null>(null)
  const [itemH, setItemH] = useState(0)

  // Measure before paint, so the first frame already has the right grid and
  // page size instead of a placeholder layout that then snaps into place
  useLayoutEffect(() => {
    if (!area) return
    const update = () => {
      const cs = getComputedStyle(area)
      setAreaSize({
        w: area.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
        h: area.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
      })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(area)
    return () => ro.disconnect()
  }, [area])

  // List rows vary with font settings, so measure a real one
  useEffect(() => {
    if (!items || viewMode !== 'list') return
    let ro: ResizeObserver | null = null
    const watch = () => {
      ro?.disconnect()
      const first = items.firstElementChild as HTMLElement | null
      if (!first) return
      const update = () => setItemH(first.offsetHeight)
      update()
      ro = new ResizeObserver(update)
      ro.observe(first)
    }
    watch()
    const mo = new MutationObserver(watch)
    mo.observe(items, { childList: true })
    return () => { mo.disconnect(); ro?.disconnect() }
  }, [items, viewMode])

  if (areaSize.h <= 0 || areaSize.w <= 0) {
    return { areaRef: setArea, itemsRef: setItems, count: 0, grid: null }
  }

  if (viewMode === 'list') {
    const h = itemH || 70
    const rows = Math.max(1, Math.floor((areaSize.h + LIST_GAP) / (h + LIST_GAP)))
    return { areaRef: setArea, itemsRef: setItems, count: Math.min(rows, 200), grid: null }
  }

  const grid = (isPhone ? phoneLayout : gridLayout)(areaSize.w, areaSize.h, target)
  return { areaRef: setArea, itemsRef: setItems, count: Math.min(grid.rows * grid.cols, 200), grid }
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function LibraryPage() {
  const { filters, page, setPage, viewMode, gridSize, gridSizePhone, setVisibleBookIds, setView } = useStore()
  const isPhone = useIsPhone()
  const target = isPhone ? snapSize(gridSizePhone, PHONE_STEPS) : snapSize(gridSize, DESKTOP_STEPS)
  const { bookId: selectedBookId, open: openBook, close: closeBook } = useBookRoute()

  const fit = useFitLayout(viewMode, target, isPhone)
  const perPage = fit.count

  // When the fit changes (resize, card size), stay near the same books
  const prevPerPage = useRef(perPage)
  useEffect(() => {
    const prev = prevPerPage.current
    prevPerPage.current = perPage
    if (prev > 0 && perPage > 0 && prev !== perPage) {
      setPage(Math.floor(((page - 1) * prev) / perPage) + 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perPage])

  const { data, isFetching, isError, error } = useQuery({
    queryKey: ['books', filters, page, perPage],
    queryFn: () =>
      api.getBooks({
        page,
        per_page: perPage,
        q: filters.q || undefined,
        format: filters.format || undefined,
        tag: filters.tag || undefined,
        author: filters.author || undefined,
        series: filters.series || undefined,
        sort: filters.sort,
        order: filters.order,
      }),
    enabled: perPage > 0,
    placeholderData: prev => prev,
    // Reading progress arrives from KOReader in the background, so pick it
    // up when the app comes back to the foreground
    refetchOnWindowFocus: true,
    // Keep checking while a book on this page is being cleaned
    refetchInterval: q => (q.state.data?.books.some(b => b.cleaning) ? 2000 : false),
  })

  const books = data?.books ?? []
  const pages = data?.pages ?? 1
  const total = data?.total ?? null

  // Keep the page in range if the library shrank or the fit grew
  useEffect(() => {
    if (data && page > data.pages && data.pages > 0) setPage(data.pages)
  }, [data, page, setPage])

  useEffect(() => {
    setVisibleBookIds((data?.books ?? []).map(b => b.id))
  }, [data?.books, setVisibleBookIds])

  if (selectedBookId !== null) {
    return <BookPage key={selectedBookId} bookId={selectedBookId} onClose={closeBook} onDelete={closeBook} />
  }

  const filtered = !!(filters.q || filters.format || filters.tag || filters.author || filters.series)
  const first = total ? (page - 1) * perPage + 1 : 0
  const last = total ? Math.min(total, page * perPage) : 0

  return (
    // Exactly one screen tall so the books fit without scrolling and the pager
    // sits on the bottom edge
    <div className="flex h-[calc(100dvh-3.5rem-env(safe-area-inset-top))] flex-col lg:h-[calc(100dvh-1rem)]">
      <FilterBar total={total} />

      <div ref={fit.areaRef} className="relative min-h-0 flex-1 overflow-y-auto no-scrollbar px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:px-6 lg:pt-6 lg:pb-3">
        {isFetching && books.length > 0 && (
          <div className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2 rounded-full bg-panel p-1.5 text-ink-muted shadow-pop">
            <Spinner size={14} />
          </div>
        )}

        {isError && (
          <EmptyState icon={<AlertCircle />} title="Couldn't load your library" description={(error as Error).message} />
        )}

        {!isError && isFetching && books.length === 0 && (
          <div className="flex h-full items-center justify-center text-ink-faint"><Spinner size={24} /></div>
        )}

        {/* Wait until the first fetch has answered, or returning to the library
            flashes "Your library is empty" for a frame while the grid is measured */}
        {!isError && !isFetching && data !== undefined && books.length === 0 && (
          filtered ? (
            <EmptyState icon={<SearchX />} title="No books match" description="Try a different search or clear the filters." />
          ) : (
            <EmptyState
              icon={<BookOpen />}
              title="Your library is empty"
              description="Upload EPUB, PDF, MOBI and more. Bookie fetches the covers and details for you."
              action={<button type="button" className="btn btn-primary" onClick={() => setView('upload')}><Plus /> Upload books</button>}
            />
          )
        )}

        {viewMode === 'grid' && books.length > 0 && (
          <div
            ref={fit.itemsRef}
            className="grid content-start justify-start"
            style={{
              gap: fit.grid?.gap ?? GAP_DESKTOP,
              gridTemplateColumns: fit.grid
                ? `repeat(${fit.grid.cols}, ${fit.grid.cardW}px)`
                : `repeat(auto-fill, minmax(${target}px, 1fr))`,
            }}
          >
            {books.map(book => (
              <BookCard key={book.id} book={book} onClick={() => openBook(book.id)} />
            ))}
          </div>
        )}

        {viewMode === 'list' && books.length > 0 && (
          <div ref={fit.itemsRef} className="-mx-3 flex flex-col" style={{ gap: LIST_GAP }}>
            {books.map(book => (
              <BookListItem key={book.id} book={book} onClick={() => openBook(book.id)} />
            ))}
          </div>
        )}
      </div>

      {pages > 1 && books.length > 0 && (
        <nav aria-label="Pagination" className="flex shrink-0 items-center justify-between gap-3 border-t border-line px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:px-6 lg:pb-2">
          <p className="hidden text-[13px] tabular-nums text-ink-muted sm:block">
            {first.toLocaleString()}-{last.toLocaleString()} of {total?.toLocaleString()}
          </p>

          <div className="flex flex-1 items-center justify-between gap-1 sm:flex-none sm:justify-end">
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
              <ChevronLeft />
            </button>

            <span className="text-[13px] tabular-nums text-ink-muted sm:hidden">Page {page} of {pages}</span>

            <div className="hidden items-center gap-0.5 sm:flex">
              {getPageNumbers(page, pages).map((p, i) =>
                p === '…' ? (
                  <span key={`e${i}`} className="w-6 text-center text-sm text-ink-faint select-none">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    aria-current={page === p ? 'page' : undefined}
                    className={[
                      'h-8 min-w-8 rounded-full px-2 text-[13px] font-medium tabular-nums transition-colors',
                      page === p ? 'bg-accent-solid text-white' : 'text-ink-muted hover:bg-ink/[0.06] hover:text-ink',
                    ].join(' ')}
                  >
                    {p}
                  </button>
                ),
              )}
            </div>

            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setPage(page + 1)} disabled={page >= pages} aria-label="Next page">
              <ChevronRight />
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}
