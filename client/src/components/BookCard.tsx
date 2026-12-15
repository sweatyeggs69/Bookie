import { useState } from 'react'
import { Check, CheckSquare, Download, Ellipsis, Send, SendHorizontal } from 'lucide-react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Book, EmailAddress } from '../types'
import * as api from '../api/client'
import SendDialog from './SendDialog'
import { useStore } from '../store'
import { useToast } from '../contexts/toast'
import { Cover, Menu, MenuDivider, coverUrlFor, formatPercent } from './ui'
import Spinner from './Spinner'

// Height of the title and author block under each cover. It is fixed so a
// card's size follows from its width alone (see the fit maths in LibraryPage).
export const CARD_INFO_H = 64

/** Selection-aware click handling shared by grid cards and list rows */
export function useBookSelectClick(book: Book, onOpen: () => void) {
  const { selectionMode, toggleBookSelection, selectRangeBooks, lastSelectedId, visibleBookIds } = useStore()
  return (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (!selectionMode) { onOpen(); return }
    if (e?.shiftKey && lastSelectedId !== null) {
      const from = visibleBookIds.indexOf(lastSelectedId)
      const to = visibleBookIds.indexOf(book.id)
      if (from !== -1 && to !== -1) {
        selectRangeBooks(visibleBookIds.slice(Math.min(from, to), Math.max(from, to) + 1))
        return
      }
    }
    toggleBookSelection(book.id)
  }
}

/** The "..." menu on a book: select, download, send */
export function BookActionsMenu({ book, triggerClassName }: { book: Book; triggerClassName: string }) {
  const { setSelectionMode, toggleBookSelection } = useStore()
  const { addToast } = useToast()
  const [sendOpen, setSendOpen] = useState(false)

  const { data: emailAddresses = [] } = useQuery<EmailAddress[]>({
    queryKey: ['emailAddresses'],
    queryFn: () => api.getEmailAddresses(),
    staleTime: 5 * 60 * 1000,
  })
  const target = emailAddresses.find(a => a.is_default) ?? emailAddresses[0]

  const quickSend = useMutation({
    mutationFn: () => api.sendBook(book.id, target?.email),
    onSuccess: () => addToast('success', `Sent to ${target?.label || target?.email}`),
    onError: (e: Error) => addToast('error', e.message),
  })

  return (
    <>
      <Menu
        align="end"
        width={220}
        trigger={({ ref, onClick, open }) => (
          <button
            ref={ref}
            type="button"
            onClick={onClick}
            onKeyDown={e => e.stopPropagation()}
            aria-label="Book actions"
            aria-expanded={open}
            className={`${triggerClassName} ${open ? 'opacity-100!' : ''}`}
          >
            {quickSend.isPending ? <Spinner size={14} /> : <Ellipsis className="size-4" />}
          </button>
        )}
      >
        {close => (
          <>
            <button type="button" className="menu-item" onClick={() => { close(); setSelectionMode(true); toggleBookSelection(book.id) }}>
              <CheckSquare /> Select
            </button>
            <a href={api.getDownloadUrl(book.id)} download className="menu-item" onClick={close}>
              <Download /> Download
            </a>
            {target && (
              <>
                <MenuDivider />
                <button type="button" className="menu-item" onClick={() => { close(); quickSend.mutate() }}>
                  <Send />
                  <span className="min-w-0 flex-1 truncate">Send to {target.label || target.email}</span>
                </button>
                <button type="button" className="menu-item" onClick={() => { close(); setSendOpen(true) }}>
                  <SendHorizontal /> Send to...
                </button>
              </>
            )}
          </>
        )}
      </Menu>
      {sendOpen && (
        <SendDialog bookId={book.id} bookTitle={book.title} emailAddresses={emailAddresses} onClose={() => setSendOpen(false)} />
      )}
    </>
  )
}

export function SelectCheck({ selected, className = '' }: { selected: boolean; className?: string }) {
  return (
    <span
      className={[
        'flex size-5 items-center justify-center rounded-full ring-2 transition-colors',
        selected ? 'bg-accent ring-accent text-white' : 'bg-black/30 ring-white/80 backdrop-blur-sm',
        className,
      ].join(' ')}
    >
      {selected && <Check className="size-3" strokeWidth={3} />}
    </span>
  )
}

interface BookCardProps {
  book: Book
  onClick: () => void
}

export default function BookCard({ book, onClick }: BookCardProps) {
  const { selectionMode, selectedBookIds, setSearchQuery } = useStore()
  const handleClick = useBookSelectClick(book, onClick)
  const isSelected = selectedBookIds.includes(book.id)
  const title = book.title ?? book.filename
  const progress = book.progress?.percentage ?? 0

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={e => handleClick(e)}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(e) } }}
      aria-label={`${selectionMode ? (isSelected ? 'Deselect' : 'Select') : 'Open'} ${title}`}
      aria-pressed={selectionMode ? isSelected : undefined}
      className="group relative flex min-w-0 flex-col text-left outline-none"
    >
      <div className="relative aspect-[2/3] w-full">
        <div
          className={[
            'absolute inset-0 rounded-md shadow-cover transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1)]',
            '[@media(hover:hover)]:group-hover:-translate-y-1 [@media(hover:hover)]:group-hover:shadow-cover-lg',
            'group-focus-visible:ring-2 group-focus-visible:ring-accent group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-panel',
            isSelected ? 'ring-[3px] ring-accent ring-offset-2 ring-offset-panel scale-[0.96]' : '',
          ].join(' ')}
        >
          <Cover src={coverUrlFor(book)} title={title} author={book.author} size="md" className="size-full" />

          {selectionMode && !isSelected && <div className="absolute inset-0 rounded-md bg-black/10" />}

          {book.cleaning && (
            <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 rounded-md bg-black/60 text-xs font-medium text-white backdrop-blur-[1px]">
              <Spinner size={18} />
              Cleaning up
            </div>
          )}

          {book.series_order != null && (
            <span className="absolute top-1.5 left-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
              #{book.series_order}
            </span>
          )}

          {progress > 0 && (
            <div className="absolute inset-x-0 bottom-0 overflow-hidden rounded-b-md">
              <div className="flex items-end justify-end bg-gradient-to-t from-black/60 to-transparent px-1.5 pt-5 pb-1.5">
                <span className="text-[10px] font-semibold text-white tabular-nums">{formatPercent(progress)}</span>
              </div>
              <div className="h-1 bg-white/25">
                <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          )}

          {selectionMode ? (
            <SelectCheck selected={isSelected} className="absolute top-1.5 right-1.5" />
          ) : (
            <BookActionsMenu
              book={book}
              triggerClassName="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-opacity hover:bg-black/65 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
            />
          )}
        </div>
      </div>

      <div className="min-w-0 overflow-hidden pt-2.5" style={{ height: CARD_INFO_H }}>
        <p className="line-clamp-2 text-[13px] leading-[18px] font-medium text-ink" title={title}>{title}</p>
        {book.author && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); setSearchQuery(book.author!) }}
            onKeyDown={e => e.stopPropagation()}
            className="mt-0.5 block max-w-full truncate text-left text-xs leading-4 text-ink-muted transition-colors [@media(hover:hover)]:hover:text-ink"
            title={`Show books by ${book.author}`}
            tabIndex={-1}
          >
            {book.author}
          </button>
        )}
      </div>
    </div>
  )
}
