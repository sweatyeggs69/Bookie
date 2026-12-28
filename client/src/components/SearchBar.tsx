import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useStore } from '../store'
import * as api from '../api/client'
import { Book } from '../types'
import { Cover, coverUrlFor } from './ui'
import { setHash } from '../nav'

export default function SearchBar({ autoFocusShortcut = true }: { autoFocusShortcut?: boolean }) {
  const { filters, setFilters } = useStore()

  const [localQ, setLocalQ] = useState(filters.q)
  const [results, setResults] = useState<Book[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  const mainDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dropDebounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setLocalQ(filters.q) }, [filters.q])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  // "/" or Cmd/Ctrl+K focuses search
  useEffect(() => {
    if (!autoFocusShortcut) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        if (!inputRef.current || inputRef.current.offsetParent === null) return
        e.preventDefault()
        inputRef.current.focus()
        inputRef.current.select()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [autoFocusShortcut])

  function handleChange(value: string) {
    setLocalQ(value)
    setActive(-1)
    if (mainDebounce.current) clearTimeout(mainDebounce.current)
    mainDebounce.current = setTimeout(() => setFilters({ q: value }), 350)

    if (dropDebounce.current) clearTimeout(dropDebounce.current)
    if (value.trim().length >= 2) {
      dropDebounce.current = setTimeout(async () => {
        try {
          const res = await api.getBooks({ q: value.trim(), per_page: 6 })
          setResults(res.books)
          setOpen(true)
        } catch {
          setResults([])
        }
      }, 180)
    } else {
      setResults([])
      setOpen(false)
    }
  }

  function clear() {
    setLocalQ('')
    setFilters({ q: '' })
    setResults([])
    setOpen(false)
    inputRef.current?.focus()
  }

  function openBook(book: Book) {
    setOpen(false)
    inputRef.current?.blur()
    setHash(`book/${book.id}`)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && open && results.length) {
      e.preventDefault()
      setActive(i => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp' && open && results.length) {
      e.preventDefault()
      setActive(i => (i <= 0 ? results.length - 1 : i - 1))
    } else if (e.key === 'Enter') {
      if (open && active >= 0 && results[active]) { openBook(results[active]); return }
      setOpen(false)
      if (mainDebounce.current) clearTimeout(mainDebounce.current)
      setFilters({ q: localQ.trim() })
    } else if (e.key === 'Escape') {
      if (open) setOpen(false)
      else inputRef.current?.blur()
    }
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
      <input
        ref={inputRef}
        type="search"
        value={localQ}
        onChange={e => handleChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => results.length > 0 && setOpen(true)}
        placeholder="Search books"
        aria-label="Search library"
        className="h-9 w-full rounded-full bg-ink/[0.05] pl-9 pr-14 text-sm text-ink ring-1 ring-transparent ring-inset placeholder:text-ink-faint transition-shadow hover:bg-ink/[0.07] focus:bg-panel focus:ring-2 focus:ring-accent [&::-webkit-search-cancel-button]:hidden"
        autoComplete="off"
        spellCheck={false}
      />
      <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center">
        {localQ ? (
          <button type="button" onClick={clear} className="rounded-full p-1 text-ink-faint hover:bg-ink/10 hover:text-ink" aria-label="Clear search" tabIndex={-1}>
            <X className="size-3.5" />
          </button>
        ) : (
          <span className="kbd hidden sm:inline-flex">/</span>
        )}
      </div>

      {open && results.length > 0 && (
        <div className="menu anim-pop absolute inset-x-0 top-full z-50 mt-2 w-auto p-1.5">
          <div className="px-2 pt-1 pb-1.5 text-xs font-medium text-ink-faint">Books</div>
          {results.map((book, i) => (
            <button
              key={book.id}
              type="button"
              onMouseDown={e => { e.preventDefault(); openBook(book) }}
              onMouseEnter={() => setActive(i)}
              className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors ${i === active ? 'bg-ink/[0.06]' : ''}`}
            >
              <Cover src={coverUrlFor(book)} title={book.title ?? book.filename} size="xs" className="h-11 w-[30px] shrink-0" rounded="rounded-[3px]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{book.title ?? book.filename}</span>
                {book.author && <span className="block truncate text-xs text-ink-muted">{book.author}</span>}
              </span>
              <span className="badge shrink-0 uppercase">{book.file_format}</span>
            </button>
          ))}
          <div className="mt-1 border-t border-line px-2 pt-2 pb-1 text-xs text-ink-faint">
            Press <span className="kbd">Enter</span> to filter the library
          </div>
        </div>
      )}
    </div>
  )
}
