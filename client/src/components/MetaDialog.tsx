import { useState, useEffect } from 'react'
import { AlertCircle, ArrowLeft, ChevronRight, Search, SearchX } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import * as api from '../api/client'
import { MetaResult } from '../types'
import Dialog from './Dialog'
import Spinner from './Spinner'
import { Cover } from './ui'

interface MetaDialogProps {
  bookTitle: string
  bookAuthor?: string
  onClose: () => void
  onApplied: (result: MetaResult) => void
}

const SOURCE_LABELS: Record<string, string> = {
  open_library: 'Open Library',
  goodreads: 'Goodreads',
  itunes: 'Apple Books',
}

export default function MetaDialog({ bookTitle, bookAuthor, onClose, onApplied }: MetaDialogProps) {
  const [query, setQuery] = useState([bookTitle, bookAuthor].filter(Boolean).join(' '))
  const [results, setResults] = useState<MetaResult[] | null>(null)
  const [previewResult, setPreviewResult] = useState<MetaResult | null>(null)

  const searchMutation = useMutation({
    mutationFn: () => api.searchMeta(query.trim()),
    onSuccess: data => setResults(data),
  })

  useEffect(() => {
    if (query.trim()) searchMutation.mutate()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!query.trim()) return
    setResults(null)
    searchMutation.mutate()
  }

  const apply = (result: MetaResult) => { onApplied(result); onClose() }

  // Touch screens get a preview step first, since there's no hover to inspect a result
  const handleResultClick = (result: MetaResult) => {
    if (window.matchMedia('(hover: hover)').matches) apply(result)
    else setPreviewResult(result)
  }

  return (
    <Dialog open onClose={onClose} title="Find metadata" description="Pick a match to fill in the details. Nothing is saved until you press Save." wide>
      <div className="flex flex-col gap-4 px-5 pb-5 sm:px-6">
        <form onSubmit={handleSearch} className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Title, author or ISBN"
            className="field pl-9 pr-24"
          />
          <button type="submit" disabled={searchMutation.isPending || !query.trim()} className="btn btn-soft btn-sm absolute right-1 top-1/2 h-7 -translate-y-1/2">
            Search
          </button>
        </form>

        {searchMutation.isPending && <div className="flex justify-center py-16 text-ink-faint"><Spinner size={22} /></div>}

        {searchMutation.isError && (
          <div className="flex items-center gap-2 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            <AlertCircle className="size-4" /> The search failed. Please try again.
          </div>
        )}

        {results !== null && results.length === 0 && !searchMutation.isPending && (
          <div className="flex flex-col items-center gap-2 py-14 text-center text-ink-muted">
            <SearchX className="size-6 text-ink-faint" />
            <p className="text-sm">No matches. Try fewer words or the ISBN.</p>
          </div>
        )}

        {results !== null && results.length > 0 && (
          <div className="-mx-2 flex flex-col">
            {results.map((result, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleResultClick(result)}
                className="group flex w-full items-center gap-4 rounded-xl p-2 text-left transition-colors hover:bg-ink/[0.04]"
              >
                <Cover src={result.cover_url} title={result.title ?? 'Untitled'} size="xs" className="h-[72px] w-12 shrink-0 shadow-cover" rounded="rounded-[4px]" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-medium text-ink">{result.title ?? 'Unknown title'}</p>
                  {result.author && <p className="truncate text-[13px] text-ink-muted">{result.author}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-faint">
                    <span className="badge">{SOURCE_LABELS[result.source] ?? result.source}</span>
                    {result.published_date && <span>{result.published_date.slice(0, 4)}</span>}
                    {result.publisher && <span className="truncate">{result.publisher}</span>}
                    {result.isbn13 && <span className="font-mono">{result.isbn13}</span>}
                  </div>
                </div>
                <span className="btn btn-sm btn-soft hidden shrink-0 opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:hover)]:inline-flex">Use</span>
                <ChevronRight className="size-4 shrink-0 text-ink-faint [@media(hover:hover)]:hidden" />
              </button>
            ))}
          </div>
        )}
      </div>

      {previewResult && (
        <div className="anim-fade absolute inset-0 z-10 flex flex-col bg-panel">
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <button type="button" onClick={() => setPreviewResult(null)} className="btn btn-ghost btn-sm -ml-2">
              <ArrowLeft /> Back
            </button>
            <button type="button" onClick={() => apply(previewResult)} className="btn btn-primary btn-sm">Use this</button>
          </div>
          <div className="flex gap-5 p-5">
            <Cover src={previewResult.cover_url} title={previewResult.title ?? 'Untitled'} author={previewResult.author} size="md" className="aspect-[2/3] w-32 shrink-0 shadow-cover-lg" />
            <div className="min-w-0">
              <p className="font-serif text-xl leading-tight font-medium text-ink">{previewResult.title ?? 'Unknown title'}</p>
              {previewResult.author && <p className="mt-1 text-sm text-ink-muted">{previewResult.author}</p>}
              <div className="mt-3 space-y-0.5 text-[13px] text-ink-muted">
                {previewResult.published_date && <p>{previewResult.published_date.slice(0, 4)}</p>}
                {previewResult.publisher && <p>{previewResult.publisher}</p>}
                {previewResult.isbn13 && <p className="font-mono text-xs">{previewResult.isbn13}</p>}
                <p className="text-ink-faint">{SOURCE_LABELS[previewResult.source] ?? previewResult.source}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  )
}
