import { useState, useRef, useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, CloudUpload, FileText, FolderOpen, X } from 'lucide-react'
import * as api from '../api/client'
import type { Tag } from '../types'
import Dialog from '../components/Dialog'
import Spinner from '../components/Spinner'
import { formatBytes } from '../components/ui'

interface FileItem {
  id: string
  file: File
  status: 'pending' | 'uploading' | 'done' | 'error'
  progress: number
  error?: string
  bookId?: number
}

interface Props {
  onClose: () => void
}

const ALLOWED = new Set(['epub', 'pdf', 'mobi', 'azw', 'azw3', 'fb2', 'djvu', 'cbz', 'cbr', 'txt'])

function ext(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? ''
}

async function collectFromEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise(resolve => {
      (entry as FileSystemFileEntry).file(f => resolve([f]), () => resolve([]))
    })
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    const entries = await new Promise<FileSystemEntry[]>(resolve => {
      const all: FileSystemEntry[] = []
      function read() {
        reader.readEntries(batch => {
          if (batch.length === 0) resolve(all)
          else { all.push(...batch); read() }
        }, () => resolve(all))
      }
      read()
    })
    const nested = await Promise.all(entries.map(collectFromEntry))
    return nested.flat()
  }
  return []
}

export default function UploadPage({ onClose }: Props) {
  const [items, setItems] = useState<FileItem[]>([])
  const [dragging, setDragging] = useState(false)
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const [skipped, setSkipped] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const folderRef = useRef<HTMLInputElement>(null)
  const qc = useQueryClient()

  const { data: allTags = [] } = useQuery<Tag[]>({ queryKey: ['tags'], queryFn: api.getTags })
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })
  const cleansOnUpload = settings?.epub_cleanup_on_upload === 'true'

  function addFiles(files: File[]) {
    const valid = files.filter(f => ALLOWED.has(ext(f.name)))
    setSkipped(files.filter(f => !ALLOWED.has(ext(f.name))).map(f => f.name))
    if (!valid.length) return
    setItems(prev => [
      ...prev,
      ...valid.map(f => ({ id: Math.random().toString(36).slice(2), file: f, status: 'pending' as const, progress: 0 })),
    ])
  }

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false)
    const entries = Array.from(e.dataTransfer.items).map(i => i.webkitGetAsEntry()).filter(Boolean) as FileSystemEntry[]
    if (entries.length > 0) addFiles((await Promise.all(entries.map(collectFromEntry))).flat())
    else addFiles(Array.from(e.dataTransfer.files))
  }, [])

  function toggleTag(name: string) {
    setSelectedTags(prev => prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name])
  }

  async function uploadAll() {
    const pending = items.filter(i => i.status === 'pending' || i.status === 'error')
    for (const item of pending) {
      setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: 'uploading', progress: 0, error: undefined } : i))
      try {
        const book = await api.uploadFile(item.file, progress => {
          setItems(prev => prev.map(i => i.id === item.id ? { ...i, progress } : i))
        })
        if (selectedTags.length > 0 && book?.id) {
          await Promise.all(selectedTags.map(tag => api.addBookTag(book.id, tag).catch(() => {})))
        }
        setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: 'done', progress: 100, bookId: book?.id } : i))
      } catch (err) {
        setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: 'error', error: (err as Error).message } : i))
      }
    }
    // Cached library pages and searches predate these uploads, so drop them
    qc.invalidateQueries({ queryKey: ['books'] })
    qc.invalidateQueries({ queryKey: ['series'] })
    qc.invalidateQueries({ queryKey: ['authors'] })
    qc.invalidateQueries({ queryKey: ['tags'] })
    qc.invalidateQueries({ queryKey: ['stats'] })
  }

  const pendingCount = items.filter(i => i.status === 'pending' || i.status === 'error').length
  const doneCount = items.filter(i => i.status === 'done').length
  const uploading = items.some(i => i.status === 'uploading')

  const footer = items.length > 0 ? (
    <div className="flex items-center gap-3">
      <button onClick={() => setItems([])} disabled={uploading} className="btn btn-ghost -ml-3">Clear</button>
      <span className="flex-1 text-[13px] text-ink-muted">
        {doneCount > 0 && <span className="text-success">{doneCount} added</span>}
      </span>
      {pendingCount === 0 && doneCount > 0 ? (
        <button className="btn btn-primary" onClick={onClose}>Done</button>
      ) : (
        <button className="btn btn-primary" onClick={uploadAll} disabled={pendingCount === 0 || uploading}>
          {uploading ? <Spinner size={14} /> : <CloudUpload />}
          Upload {pendingCount > 0 ? `${pendingCount} ${pendingCount === 1 ? 'book' : 'books'}` : ''}
        </button>
      )}
    </div>
  ) : undefined

  return (
    <Dialog open onClose={onClose} title="Upload books" footer={footer}>
      <div className="space-y-5 px-5 pb-5 sm:px-6">
        <div
          role="button"
          tabIndex={0}
          aria-label="Browse files or drop them here"
          onClick={() => inputRef.current?.click()}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
          onDragOver={e => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={[
            'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors select-none',
            dragging ? 'border-accent bg-accent/5' : 'border-line-strong hover:bg-ink/[0.02]',
          ].join(' ')}
        >
          <span className={`flex size-12 items-center justify-center rounded-2xl ${dragging ? 'bg-accent text-white' : 'bg-ink/[0.06] text-ink-muted'}`}>
            <CloudUpload className="size-6" />
          </span>
          <div>
            <p className="text-sm font-medium text-ink">
              Drop books here, or <span className="text-accent">browse</span>
            </p>
            <p className="mt-1 text-xs text-ink-muted">EPUB, PDF, MOBI, AZW3, FB2, DJVU, CBZ, CBR and TXT, up to 128 MB each</p>
          </div>
          <button
            type="button"
            onClick={e => { e.stopPropagation(); folderRef.current?.click() }}
            className="btn btn-soft btn-sm"
          >
            <FolderOpen /> Choose a folder
          </button>
          {/* No accept filter: mobile pickers map accept to MIME types, and formats
              without a registered MIME type (azw3, azw, fb2, cbr...) show up greyed
              out. addFiles() filters by extension instead. */}
          <input ref={inputRef} type="file" multiple className="hidden"
            onChange={e => addFiles(Array.from(e.target.files ?? []))} onClick={e => e.stopPropagation()} />
          <input ref={folderRef} type="file" multiple
            // @ts-ignore webkitdirectory is non-standard but universally supported
            webkitdirectory="" className="hidden"
            onChange={e => addFiles(Array.from(e.target.files ?? []))} onClick={e => e.stopPropagation()} />
        </div>

        {skipped.length > 0 && (
          <p className="flex items-start gap-2 text-[13px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>Skipped unsupported {skipped.length === 1 ? 'file' : 'files'}: {skipped.slice(0, 3).join(', ')}{skipped.length > 3 ? ` and ${skipped.length - 3} more` : ''}</span>
          </p>
        )}

        {allTags.length > 0 && (
          <div>
            <p className="label mb-2">Tag these books</p>
            <div className="flex flex-wrap gap-1.5">
              {allTags.map(t => {
                const on = selectedTags.includes(t.name)
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTag(t.name)}
                    aria-pressed={on}
                    className={`h-7 rounded-full px-3 text-[13px] font-medium transition-colors ${on ? 'bg-accent-solid text-white' : 'bg-ink/[0.06] text-ink-muted hover:text-ink'}`}
                  >
                    {t.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {items.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
            {items.map(item => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-3">
                <FileText className="size-4 shrink-0 text-ink-faint" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-sm text-ink">{item.file.name}</p>
                    <span className="shrink-0 text-xs tabular-nums text-ink-faint">{formatBytes(item.file.size)}</span>
                  </div>
                  {item.status === 'uploading' && (
                    <div className="mt-2">
                      <div className="h-1 overflow-hidden rounded-full bg-ink/10">
                        <div className="h-full rounded-full bg-accent transition-all duration-200" style={{ width: `${item.progress}%` }} />
                      </div>
                      {item.progress >= 100 && (
                        <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                          <Spinner size={11} />
                          {cleansOnUpload && ext(item.file.name) === 'epub' ? 'Processing and cleaning up the EPUB' : 'Processing, this may take a moment'}
                        </p>
                      )}
                    </div>
                  )}
                  {item.status === 'error' && <p className="mt-0.5 text-xs text-danger">{item.error}</p>}
                </div>
                {item.status === 'done' && <CheckCircle2 className="size-4 shrink-0 text-success" />}
                {item.status === 'error' && <AlertCircle className="size-4 shrink-0 text-danger" />}
                {(item.status === 'pending' || item.status === 'error') && (
                  <button onClick={() => setItems(prev => prev.filter(i => i.id !== item.id))} className="shrink-0 rounded-full p-1 text-ink-faint hover:bg-ink/10 hover:text-ink" aria-label="Remove">
                    <X className="size-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
