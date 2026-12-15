import { Book } from '../types'
import { useStore } from '../store'
import { BookActionsMenu, SelectCheck, useBookSelectClick } from './BookCard'
import { Cover, coverUrlFor, formatBytes, formatDate, formatPercent } from './ui'
import Spinner from './Spinner'

interface BookListItemProps {
  book: Book
  onClick: () => void
}

export default function BookListItem({ book, onClick }: BookListItemProps) {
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
      className={[
        'group flex min-w-0 items-center gap-4 rounded-lg px-3 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent',
        isSelected ? 'bg-accent/10' : 'hover:bg-ink/[0.04]',
      ].join(' ')}
    >
      {selectionMode && <SelectCheck selected={isSelected} className={isSelected ? '' : 'bg-transparent! ring-line-strong!'} />}

      <Cover src={coverUrlFor(book)} title={title} size="xs" className="h-[54px] w-9 shrink-0 shadow-cover" rounded="rounded-[3px]" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{title}</p>
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-ink-muted">
          {book.author && (
            <button
              type="button"
              tabIndex={-1}
              onClick={e => { e.stopPropagation(); setSearchQuery(book.author!) }}
              className="truncate text-left hover:text-ink"
              title={`Show books by ${book.author}`}
            >
              {book.author}
            </button>
          )}
          {book.cleaning && (
            <span role="status" className="flex shrink-0 items-center gap-1 text-accent">
              <Spinner size={12} /> Cleaning up
            </span>
          )}
        </div>
      </div>

      <div className="hidden w-44 min-w-0 md:block">
        {book.series && (
          <p className="truncate text-[13px] text-ink-muted" title={book.series}>
            {book.series}
            {book.series_order != null && <span className="text-ink-faint"> #{book.series_order}</span>}
          </p>
        )}
      </div>

      <div className="hidden w-28 items-center gap-2 lg:flex">
        {progress > 0 && (
          <>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full bg-accent" style={{ width: `${progress * 100}%` }} />
            </div>
            <span className="w-12 text-right text-xs tabular-nums text-ink-muted">{formatPercent(progress)}</span>
          </>
        )}
      </div>

      <span className="badge hidden w-12 justify-center uppercase sm:inline-flex">{book.file_format}</span>
      <span className="hidden w-16 text-right text-[13px] tabular-nums text-ink-muted sm:inline">{formatBytes(book.file_size)}</span>
      <span className="hidden w-24 text-right text-[13px] text-ink-muted xl:inline">{formatDate(book.date_added)}</span>

      <div className="w-8 shrink-0">
        {!selectionMode && (
          <BookActionsMenu
            book={book}
            triggerClassName="flex size-8 items-center justify-center rounded-full text-ink-faint transition-opacity hover:bg-ink/[0.07] hover:text-ink [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100"
          />
        )}
      </div>
    </div>
  )
}
