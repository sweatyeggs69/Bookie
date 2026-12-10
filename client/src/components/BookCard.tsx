import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { BookOpen, MoreVertical, Download, Send, Check, CheckSquare, MoreHorizontal, Loader2 } from 'lucide-react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Book, EmailAddress } from '../types'
import * as api from '../api/client'
import SendDialog from './SendDialog'
import { useStore } from '../store'
import { useToast } from '../contexts/toast'

interface BookCardProps {
  book: Book
  onClick: () => void
}

const MENU_WIDTH = 144 // w-36 = 9rem = 144px

export default function BookCard({ book, onClick }: BookCardProps) {
  const [imgError, setImgError] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 })
  const [sendOpen, setSendOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const { selectionMode, selectedBookIds, toggleBookSelection, selectRangeBooks, lastSelectedId, visibleBookIds, setSearchQuery, setSelectionMode } = useStore()

  const coverUrl = book.cover_filename && !imgError
    ? `/api/books/${book.id}/cover?t=${book.date_modified ?? ''}`
    : null

  const isSelected = selectedBookIds.includes(book.id)

  const { addToast } = useToast()

  const { data: emailAddresses = [] } = useQuery<EmailAddress[]>({
    queryKey: ['emailAddresses'],
    queryFn: () => api.getEmailAddresses(),
    staleTime: 5 * 60 * 1000,
  })

  const quickSendMutation = useMutation({
    mutationFn: () => api.sendBook(book.id, emailAddresses[0]?.email),
    onSuccess: () => addToast('success', 'Book sent!'),
    onError: (e: Error) => addToast('error', e.message),
  })

  const handleCardClick = (e?: React.MouseEvent) => {
    if (selectionMode) {
      if (e?.shiftKey && lastSelectedId !== null) {
        const fromIdx = visibleBookIds.indexOf(lastSelectedId)
        const toIdx = visibleBookIds.indexOf(book.id)
        if (fromIdx !== -1 && toIdx !== -1) {
          const start = Math.min(fromIdx, toIdx)
          const end = Math.max(fromIdx, toIdx)
          selectRangeBooks(visibleBookIds.slice(start, end + 1))
          return
        }
      }
      toggleBookSelection(book.id)
    } else {
      onClick()
    }
  }

  const openMenu = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect()
      const left = Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8)
      setMenuPos({ top: rect.bottom + 2, left })
    }
    setMenuOpen(v => !v)
  }

  const seriesBadge = book.series_order != null ? `#${book.series_order}` : null

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onClick={e => handleCardClick(e)}
        onKeyDown={e => e.key === 'Enter' && handleCardClick()}
        className={[
          'group relative flex flex-col w-full text-left',
          'rounded-xl overflow-visible',
          'border transition-all duration-200 ease-out',
          'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent',
          'cursor-pointer min-w-0',
          isSelected
            ? 'bg-accent/10 border-accent shadow-lg shadow-accent/20'
            : 'bg-surface-card border-line [@media(hover:hover)]:hover:border-line-strong [@media(hover:hover)]:hover:scale-[1.02] active:scale-[0.98]',
        ].join(' ')}
        aria-label={`${selectionMode ? 'Select' : 'Open'} ${book.title ?? book.filename}`}
      >
        {/* Cover */}
        {/* Cover: a fixed 2:3 box. Covers of any shape are cropped to it, so
            the card's height depends only on its width. */}
        <div className="relative w-full aspect-[2/3] shrink-0 rounded-t-xl overflow-hidden">
          <div className="absolute inset-0">
            {coverUrl ? (
              <img src={coverUrl} alt={book.title ?? book.filename} onError={() => setImgError(true)}
                className="w-full h-full object-cover" loading="lazy" draggable={false} />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-surface-raised gap-2">
                <BookOpen size={32} className="text-ink-faint" />
              </div>
            )}
          </div>

          {book.cleaning && (
            <div role="status" className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1.5 bg-black/55 text-white text-xs font-medium">
              <Loader2 size={20} className="animate-spin" />
              Cleaning up…
            </div>
          )}

          {book.progress?.percentage != null && book.progress.percentage > 0 && (
            <>
              <span className="absolute bottom-2.5 right-1.5 z-10 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-black/60 text-white backdrop-blur-xs border border-white/10">
                {book.progress.percentage >= 0.995 ? 'Finished' : `${Math.max(1, Math.round(book.progress.percentage * 100))}%`}
              </span>
              <div className="absolute inset-x-0 bottom-0 z-10 h-1.5 bg-black/40" title={`${Math.round(book.progress.percentage * 100)}% read`}>
                <div className="h-full bg-accent" style={{ width: `${book.progress.percentage * 100}%` }} />
              </div>
            </>
          )}

          {seriesBadge && (
            <span className="absolute top-2 right-2 z-10 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-black/60 text-white backdrop-blur-xs border border-white/10">
              {seriesBadge}
            </span>
          )}
        </div>

        {/* Selection checkbox — top-left, always visible in selection mode */}
        {selectionMode ? (
          <div className="absolute top-1 left-1 z-20">
            <div className={[
              'w-6 h-6 rounded border-2 flex items-center justify-center',
              isSelected ? 'bg-accent border-accent' : 'bg-black/60 border-white/60',
            ].join(' ')}>
              {isSelected && <Check size={12} strokeWidth={3} className="text-white" />}
            </div>
          </div>
        ) : (
          /* Three-dot menu trigger */
          <button
            ref={btnRef}
            type="button"
            onClick={openMenu}
            className="absolute top-1 left-1 z-20 w-7 h-7 flex items-center justify-center rounded bg-black/25 text-white hover:bg-black/45 transition-colors"
            aria-label="Book actions"
          >
            <MoreVertical size={13} />
          </button>
        )}

        {/* Text */}
        {/* Fixed height (CARD_INFO_H in LibraryPage) so every card is the same
            size whether the title takes one line or two, or has no author */}
        <div className="h-[73px] shrink-0 overflow-hidden px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
          <p className="text-ink text-sm font-medium leading-snug line-clamp-2 min-h-[2.75em]" title={book.title ?? book.filename}>
            {book.title ?? book.filename}
          </p>
          {book.author && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); setSearchQuery(book.author!) }}
              className="text-ink-muted text-xs leading-snug truncate text-left [@media(hover:hover)]:hover:text-accent [@media(hover:hover)]:hover:underline transition-colors"
              title={`Filter by ${book.author}`}
            >
              {book.author}
            </button>
          )}
        </div>
      </div>

      {/* Menu rendered in a portal so it's always above every card regardless of stacking context */}
      {menuOpen && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden />
          <div
            className="fixed z-50 w-36 bg-surface-card border border-line rounded-xl shadow-xl py-1 overflow-hidden book-menu-pop"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            <button type="button" onClick={() => { setMenuOpen(false); setSelectionMode(true); toggleBookSelection(book.id) }}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-ink hover:bg-surface-high transition-colors">
              <CheckSquare size={14} className="text-ink-muted" /> Select
            </button>
            <a href={api.getDownloadUrl(book.id)} download onClick={() => setMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-surface-high transition-colors">
              <Download size={14} className="text-ink-muted" /> Download
            </a>
            {emailAddresses.length > 0 && (
              <div className="flex items-stretch">
                <button type="button" onClick={() => { setMenuOpen(false); quickSendMutation.mutate() }}
                  className="flex items-center gap-2 flex-3 px-3 py-2 text-sm text-ink hover:bg-surface-high transition-colors">
                  <Send size={14} className="text-ink-muted" /> Send
                </button>
                <button type="button" onClick={() => { setMenuOpen(false); setSendOpen(true) }}
                  className="flex items-center justify-center flex-1 px-2 py-2 text-ink-muted hover:text-ink hover:bg-surface-high transition-colors border-l border-line"
                  aria-label="Choose recipient">
                  <MoreHorizontal size={14} />
                </button>
              </div>
            )}
          </div>
        </>,
        document.body
      )}

      {sendOpen && (
        <SendDialog bookId={book.id} bookTitle={book.title} emailAddresses={emailAddresses} onClose={() => setSendOpen(false)} />
      )}
    </>
  )
}
