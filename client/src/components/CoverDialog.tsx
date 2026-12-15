import { useState, useRef, useEffect } from 'react'
import { Check, ImageOff, Link2, Search, Upload, X } from 'lucide-react'
import Dialog from './Dialog'
import Spinner from './Spinner'

interface Props {
  bookTitle?: string
  bookAuthor?: string
  onClose: () => void
  onSelected: (cover: { url: string } | { file: File }) => void
}

interface CoverResult {
  title: string
  cover_url: string
  source: string
}

const SOURCE_LABELS: Record<string, string> = {
  open_library: 'Open Library',
  goodreads: 'Goodreads',
  itunes: 'Apple Books',
}

export default function CoverDialog({ bookTitle, bookAuthor, onClose, onSelected }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [searchQuery, setSearchQuery] = useState([bookTitle, bookAuthor].filter(Boolean).join(' '))
  const [coverResults, setCoverResults] = useState<CoverResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [selectedUrl, setSelectedUrl] = useState<string | null>(null)
  const [manualUrl, setManualUrl] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewFile, setPreviewFile] = useState<File | null>(null)

  const objectUrlRef = useRef<string | null>(null)
  useEffect(() => () => { if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current) }, [])

  useEffect(() => {
    if (searchQuery.trim()) searchCovers()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function searchCovers() {
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    setCoverResults([])
    setHidden(new Set())
    try {
      const results = await fetch(`/api/metadata/search?q=${encodeURIComponent(q)}`, { credentials: 'include' })
        .then(r => r.json()) as CoverResult[]
      setCoverResults(Array.isArray(results) ? results.filter(r => r.cover_url) : [])
    } catch {
      setCoverResults([])
    } finally {
      setSearching(false)
      setSearched(true)
    }
  }

  // Low-resolution and broken images are hidden rather than offered
  const hide = (url: string) => setHidden(prev => new Set(prev).add(url))

  function selectSearchResult(url: string) {
    setSelectedUrl(url); setPreviewUrl(url); setPreviewFile(null); setManualUrl('')
  }

  function applyManualUrl() {
    const url = manualUrl.trim()
    if (!url) return
    setSelectedUrl(url); setPreviewUrl(url); setPreviewFile(null)
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    const objUrl = URL.createObjectURL(file)
    objectUrlRef.current = objUrl
    setPreviewFile(file); setPreviewUrl(objUrl); setSelectedUrl(null); setManualUrl('')
    e.target.value = ''
  }

  function clearPreview() {
    if (objectUrlRef.current) { URL.revokeObjectURL(objectUrlRef.current); objectUrlRef.current = null }
    setPreviewUrl(null); setPreviewFile(null); setSelectedUrl(null)
  }

  function handleSelect() {
    if (previewFile) onSelected({ file: previewFile })
    else if (selectedUrl) onSelected({ url: selectedUrl })
    onClose()
  }

  const visible = coverResults.filter(r => !hidden.has(r.cover_url))

  const footer = (
    <div className="flex items-center gap-3">
      {previewUrl ? (
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <img src={previewUrl} alt="" className="h-12 w-8 shrink-0 rounded-[3px] object-cover shadow-cover" />
          <p className="min-w-0 truncate text-[13px] text-ink-muted">{previewFile ? previewFile.name : 'Cover selected'}</p>
          <button type="button" onClick={clearPreview} className="shrink-0 rounded-full p-1 text-ink-faint hover:bg-ink/10 hover:text-ink" aria-label="Clear selection">
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <p className="flex-1 text-[13px] text-ink-faint">Pick a cover, paste a link or upload an image</p>
      )}
      <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
      <button type="button" onClick={handleSelect} disabled={!previewUrl} className="btn btn-primary">Use cover</button>
    </div>
  )

  return (
    <Dialog open onClose={onClose} title="Change cover" footer={footer} wide>
      <div className="space-y-4 px-5 pb-5 sm:px-6">
        <form onSubmit={e => { e.preventDefault(); searchCovers() }} className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
          <input className="field pl-9 pr-24" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search covers by title or author" />
          <button type="submit" disabled={searching || !searchQuery.trim()} className="btn btn-soft btn-sm absolute right-1 top-1/2 h-7 -translate-y-1/2">
            Search
          </button>
        </form>

        <div className="min-h-48">
          {searching && <div className="flex justify-center py-16 text-ink-faint"><Spinner size={22} /></div>}
          {!searching && visible.length > 0 && (
            <div className="grid max-h-[46vh] grid-cols-3 gap-4 overflow-y-auto p-1 sm:max-h-80 sm:grid-cols-5">
              {visible.map(r => {
                const sel = selectedUrl === r.cover_url
                return (
                  <button
                    key={r.cover_url}
                    type="button"
                    onClick={() => selectSearchResult(r.cover_url)}
                    className="group text-left"
                    title={`${r.title} (${SOURCE_LABELS[r.source] ?? r.source})`}
                  >
                    <span className={`relative block aspect-[2/3] overflow-hidden rounded-md bg-ink/5 shadow-cover transition-all ${sel ? 'ring-[3px] ring-accent ring-offset-2 ring-offset-panel' : 'group-hover:-translate-y-0.5'}`}>
                      <img
                        src={r.cover_url}
                        alt={r.title}
                        loading="lazy"
                        className="size-full object-cover"
                        onLoad={e => { if (e.currentTarget.naturalHeight < 1000) hide(r.cover_url) }}
                        onError={() => hide(r.cover_url)}
                      />
                      {sel && (
                        <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-white">
                          <Check className="size-3" strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="mt-1.5 block truncate text-[11px] text-ink-faint">{SOURCE_LABELS[r.source] ?? r.source}</span>
                  </button>
                )
              })}
            </div>
          )}
          {!searching && searched && visible.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-2 py-14 text-center text-ink-muted">
              <ImageOff className="size-6 text-ink-faint" />
              <p className="text-sm">No high-resolution covers found. Try a different search.</p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row">
          <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleFileSelect} />
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint" />
            <input
              className="field pl-9"
              value={manualUrl}
              onChange={e => setManualUrl(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && applyManualUrl()}
              onBlur={applyManualUrl}
              placeholder="Paste an image URL"
              type="url"
            />
          </div>
          <button type="button" onClick={() => fileInputRef.current?.click()} className="btn btn-secondary">
            <Upload /> Upload image
          </button>
        </div>
      </div>
    </Dialog>
  )
}
