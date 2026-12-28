import { useState, useEffect, useRef, ReactNode, useLayoutEffect } from 'react'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import {
  AlertCircle, ArrowDown, ArrowRight, ArrowUp, Check, CheckCircle2, ChevronDown, Copy, Download, GripVertical, Plus,
  RefreshCw, Trash2, Upload, XCircle,
} from 'lucide-react'
import { useToast } from '../contexts/toast'
import * as api from '../api/client'
import type { EmailAddress, Stats } from '../types'
import { SETTINGS_SECTIONS } from '../components/Sidebar'
import { Field, Menu, Segmented, Switch, SwitchRow, formatBytes } from '../components/ui'
import { ConfirmDialog, ConfirmRequest } from '../components/Dialog'
import Spinner from '../components/Spinner'

interface KosyncStatus {
  last_sync: { device: string | null; timestamp: number | null } | null
  unmatched: number
}

function formatSyncTime(timestamp: number): string {
  const minutes = Math.round((Date.now() / 1000 - timestamp) / 60)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`
  return 'on ' + new Date(timestamp * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

type Tab = typeof SETTINGS_SECTIONS[number]['id']
const VALID_TABS = SETTINGS_SECTIONS.map(s => s.id) as Tab[]
const DEFAULT_TAB: Tab = 'library'

const DESCRIPTIONS: Record<Tab, string> = {
  library: 'Tags, file naming, folder layout and library statistics.',
  metadata: 'Where book details come from and when they are fetched.',
  cleanup: 'Tidy EPUB files on upload or across the whole library.',
  email: 'The outgoing mail server used to send books to your devices.',
  account: 'Your profile, send-to addresses, OPDS feed, KOReader sync and password.',
  logs: 'Application logs and how much detail they record.',
}

function getHashTab(): Tab {
  const hash = window.location.hash.replace('#', '') as Tab
  return VALID_TABS.includes(hash) ? hash : DEFAULT_TAB
}

// ─── Layout pieces ───────────────────────────────────────────────────────────

function Section({ title, description, children, footer, full = false }: {
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  full?: boolean
}) {
  return (
    <section className={`grid gap-x-12 gap-y-5 border-b border-line py-8 first:pt-2 last:border-0 ${full ? '' : 'md:grid-cols-[15rem_minmax(0,1fr)]'}`}>
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {description && <p className="hint mt-1">{description}</p>}
      </div>
      <div className="min-w-0 space-y-5">
        {children}
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 pt-1">{footer}</div>}
      </div>
    </section>
  )
}

function SaveButton({ pending, onClick, disabled, label = 'Save' }: { pending: boolean; onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <button type="button" className="btn btn-primary" onClick={onClick} disabled={pending || disabled}>
      {pending && <Spinner size={14} />} {label}
    </button>
  )
}

function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input className="field font-mono text-[13px]" readOnly value={value} onFocus={e => e.target.select()} />
        <button
          type="button"
          className="btn btn-secondary btn-icon"
          aria-label="Copy"
          onClick={() => { navigator.clipboard?.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }) }}
        >
          {copied ? <Check className="text-success" /> : <Copy />}
        </button>
      </div>
    </Field>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const [tab, setTabState] = useState<Tab>(getHashTab)

  useEffect(() => {
    const hash = window.location.hash.replace('#', '')
    if (!VALID_TABS.includes(hash as Tab)) {
      window.location.replace(`${window.location.pathname}${window.location.search}#${DEFAULT_TAB}`)
    }
    const onHashChange = () => setTabState(getHashTab())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => { window.scrollTo(0, 0) }, [tab])

  return (
    <div className={`mx-auto w-full ${tab === 'cleanup' ? 'max-w-6xl' : 'max-w-5xl'} px-4 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:py-10`}>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>
      <p className="mt-1 text-sm text-ink-muted">{DESCRIPTIONS[tab]}</p>

      <SectionPicker tab={tab} />
      <nav className="no-scrollbar mt-6 mb-8 hidden gap-1 overflow-x-auto border-b border-line sm:flex" aria-label="Settings sections">
        {SETTINGS_SECTIONS.map(t => (
          <a
            key={t.id}
            href={`#${t.id}`}
            aria-current={tab === t.id ? 'page' : undefined}
            className={[
              'relative -mb-px shrink-0 border-b-2 px-3 pb-3 pt-1 text-sm font-medium whitespace-nowrap transition-colors',
              tab === t.id ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink',
            ].join(' ')}
          >
            {t.label}
          </a>
        ))}
      </nav>

      {tab === 'library' && <LibraryTab />}
      {tab === 'metadata' && <MetadataTab />}
      {tab === 'cleanup' && <CleanupTab />}
      {tab === 'email' && <EmailTab />}
      {tab === 'account' && <AccountTab />}
      {tab === 'logs' && <LogsTab />}
    </div>
  )
}

function SectionPicker({ tab }: { tab: Tab }) {
  const current = SETTINGS_SECTIONS.find(s => s.id === tab) ?? SETTINGS_SECTIONS[0]
  const CurrentIcon = current.icon
  return (
    <div className="mt-6 mb-8 sm:hidden">
      <Menu
        width={Math.min(window.innerWidth - 32, 360)}
        trigger={({ ref, onClick, open }) => (
          <button
            ref={ref}
            type="button"
            onClick={onClick}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`Settings section: ${current.label}`}
            className={[
              'inline-flex h-10 w-full items-center gap-2.5 rounded-lg bg-panel px-3 text-left text-sm font-medium text-ink ring-inset shadow-xs transition-shadow',
              open ? 'ring-2 ring-accent' : 'ring-1 ring-line-strong',
            ].join(' ')}
          >
            <CurrentIcon className="size-[18px] shrink-0 text-accent" />
            <span className="flex-1 truncate">{current.label}</span>
            <ChevronDown className={`size-4 shrink-0 text-ink-faint transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      >
        {close => SETTINGS_SECTIONS.map(s => {
          const Icon = s.icon
          const active = s.id === tab
          return (
            <button
              key={s.id}
              type="button"
              role="menuitemradio"
              aria-checked={active}
              className={`menu-item ${active ? 'bg-accent/10' : ''}`}
              onClick={() => { close(); if (!active) window.location.hash = s.id }}
            >
              <Icon className={active ? '!text-accent' : ''} />
              <span className="flex-1">{s.label}</span>
              {active && <Check className="!text-accent" />}
            </button>
          )
        })}
      </Menu>
    </div>
  )
}

// ─── Email / SMTP ────────────────────────────────────────────────────────────

function EmailTab() {
  const { addToast } = useToast()
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })
  const [smtpHost, setSmtpHost] = useState('')
  const [smtpPort, setSmtpPort] = useState('587')
  const [smtpUser, setSmtpUser] = useState('')
  const [smtpPass, setSmtpPass] = useState('')
  const [smtpFrom, setSmtpFrom] = useState('')
  const [smtpTls, setSmtpTls] = useState(true)
  const [testRecipient, setTestRecipient] = useState('')
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)

  useLayoutEffect(() => {
    if (settings) {
      setSmtpHost(String(settings.smtp_host || ''))
      setSmtpPort(String(settings.smtp_port || '587'))
      setSmtpUser(String(settings.smtp_user || settings.smtp_username || ''))
      setSmtpFrom(String(settings.smtp_from || settings.smtp_sender || ''))
      setSmtpTls((settings.smtp_tls ?? 'true') !== 'false')
    }
  }, [settings])

  const saveMutation = useMutation({
    mutationFn: () => api.saveSettings({
      smtp_host: smtpHost, smtp_port: smtpPort, smtp_user: smtpUser,
      smtp_password: smtpPass || undefined, smtp_sender: smtpFrom,
      smtp_tls: smtpTls ? 'true' : 'false',
    }),
    onSuccess: () => addToast('success', 'Mail server saved'),
    onError: (e: Error) => addToast('error', e.message),
  })

  const testConnMutation = useMutation({
    mutationFn: () => fetch('/api/settings/test-smtp', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ smtp_host: smtpHost, smtp_port: smtpPort, smtp_user: smtpUser, smtp_password: smtpPass, use_tls: smtpTls }),
    }).then(r => r.json()),
    onSuccess: (data: { success?: boolean; error?: string }) => {
      setTestResult({ ok: !!data.success, msg: data.success ? 'Connected to the mail server' : (data.error || 'Connection failed') })
    },
    onError: (e: Error) => setTestResult({ ok: false, msg: e.message }),
  })

  const testSendMutation = useMutation({
    mutationFn: () => {
      if (!testRecipient.trim()) throw new Error('Enter a test recipient email')
      return api.sendTestEmail({
        smtp_host: smtpHost, smtp_port: smtpPort, smtp_user: smtpUser,
        smtp_password: smtpPass, use_tls: smtpTls, sender_email: smtpFrom, recipient: testRecipient.trim(),
      })
    },
    onSuccess: data => setTestResult({ ok: !!data.success, msg: data.success ? (data.message || 'Test email sent') : (data.error || 'Failed') }),
    onError: (e: Error) => setTestResult({ ok: false, msg: e.message }),
  })

  return (
    <div>
      <Section
        title="Mail server"
        description="Used to email books to Kindle and other devices. Gmail and most providers need an app password."
        footer={<SaveButton pending={saveMutation.isPending} onClick={() => saveMutation.mutate()} />}
      >
        <div className="grid gap-5 sm:grid-cols-6">
          <Field label="Host" htmlFor="smtp-host" className="sm:col-span-4">
            <input id="smtp-host" className="field" value={smtpHost} onChange={e => setSmtpHost(e.target.value)} placeholder="smtp.gmail.com" />
          </Field>
          <Field label="Port" htmlFor="smtp-port" className="sm:col-span-2">
            <input id="smtp-port" className="field" value={smtpPort} onChange={e => setSmtpPort(e.target.value)} placeholder="587" type="number" />
          </Field>
          <Field label="Username" htmlFor="smtp-user" className="sm:col-span-3">
            <input id="smtp-user" className="field" value={smtpUser} onChange={e => setSmtpUser(e.target.value)} placeholder="you@gmail.com" autoComplete="off" />
          </Field>
          <Field label="Password" htmlFor="smtp-pass" className="sm:col-span-3">
            <input id="smtp-pass" className="field" type="password" value={smtpPass} onChange={e => setSmtpPass(e.target.value)} placeholder="Unchanged" autoComplete="new-password" />
          </Field>
          <Field label="From address" htmlFor="smtp-from" className="sm:col-span-6">
            <input id="smtp-from" className="field" value={smtpFrom} onChange={e => setSmtpFrom(e.target.value)} placeholder="bookie@example.com" />
          </Field>
        </div>
        <SwitchRow title="Use STARTTLS" description="Encrypt the connection. Leave on unless your server doesn't support it." checked={smtpTls} onChange={setSmtpTls} />
      </Section>

      <Section title="Test" description="Check the settings above before saving. A test email shows exactly what your device will receive.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className="field" value={testRecipient} onChange={e => setTestRecipient(e.target.value)} placeholder="Send a test email to" type="email" />
          <div className="flex gap-2">
            <button className="btn btn-secondary" onClick={() => { setTestResult(null); testSendMutation.mutate() }} disabled={testSendMutation.isPending || !testRecipient.trim()}>
              {testSendMutation.isPending && <Spinner size={14} />} Send test
            </button>
            <button className="btn btn-secondary" onClick={() => { setTestResult(null); testConnMutation.mutate() }} disabled={testConnMutation.isPending}>
              {testConnMutation.isPending && <Spinner size={14} />} Test connection
            </button>
          </div>
        </div>
        {testResult && (
          <p className={`flex items-center gap-2 text-sm ${testResult.ok ? 'text-success' : 'text-danger'}`}>
            {testResult.ok ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}
            {testResult.msg}
          </p>
        )}
      </Section>
    </div>
  )
}

// ─── Library ─────────────────────────────────────────────────────────────────

function LibraryTab() {
  const { addToast } = useToast()
  const qc = useQueryClient()
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })
  const { data: tags = [], refetch: refetchTags } = useQuery({ queryKey: ['tags'], queryFn: api.getTags })
  const { data: stats } = useQuery<Stats>({ queryKey: ['stats'], queryFn: api.getStats })

  const [newTag, setNewTag] = useState('')
  const [renameScheme, setRenameScheme] = useState('original')
  const [customTemplate, setCustomTemplate] = useState('')
  const [folderOrganization, setFolderOrganization] = useState('flat')
  const [bulkStatus, setBulkStatus] = useState<string | null>(null)
  const [bulkPreview, setBulkPreview] = useState<api.BulkRenameResult[]>([])
  const [bulkErrors, setBulkErrors] = useState<{ original: string; error: string }[]>([])
  const [canApply, setCanApply] = useState(false)

  useLayoutEffect(() => {
    if (settings) {
      setRenameScheme(String(settings.rename_scheme || 'title_author'))
      setCustomTemplate(String(settings.rename_custom_template || ''))
      setFolderOrganization(String(settings.folder_organization || 'by_author'))
    }
  }, [settings])

  const addTagMutation = useMutation({
    mutationFn: () => api.adminCreateTag(newTag.trim()),
    onSuccess: () => { setNewTag(''); refetchTags(); qc.invalidateQueries({ queryKey: ['tags'] }) },
    onError: (e: Error) => addToast('error', e.message),
  })

  const deleteTagMutation = useMutation({
    mutationFn: (id: number) => api.adminDeleteTag(id),
    onSuccess: () => { refetchTags(); qc.invalidateQueries({ queryKey: ['tags'] }) },
    onError: (e: Error) => addToast('error', e.message),
  })

  const saveMutation = useMutation({
    mutationFn: () => api.saveSettings({ rename_scheme: renameScheme, rename_custom_template: customTemplate, folder_organization: folderOrganization }),
    onSuccess: () => addToast('success', 'File organization saved'),
    onError: (e: Error) => addToast('error', e.message),
  })

  const previewMutation = useMutation({
    mutationFn: () => api.bulkRename(false),
    onSuccess: res => {
      const changed = res.results.filter(r => r.changed)
      const unchanged = res.results.filter(r => !r.changed).length
      setBulkPreview(changed); setBulkErrors(res.errors)
      if (!changed.length && !res.errors.length) {
        setBulkStatus(`All ${unchanged} files already match the current scheme.`); setCanApply(false)
      } else {
        setBulkStatus(`${changed.length} file${changed.length !== 1 ? 's' : ''} will be renamed, ${unchanged} already match.${res.errors.length ? ` ${res.errors.length} error(s).` : ''}`)
        setCanApply(changed.length > 0)
      }
    },
    onError: (e: Error) => addToast('error', e.message),
  })

  const applyMutation = useMutation({
    mutationFn: () => api.bulkRename(true),
    onSuccess: res => {
      const changed = res.results.filter(r => r.changed).length
      setBulkStatus(`Done. ${changed} file${changed !== 1 ? 's' : ''} renamed.`)
      setBulkPreview([]); setBulkErrors([]); setCanApply(false)
      qc.invalidateQueries({ queryKey: ['books'] })
    },
    onError: (e: Error) => addToast('error', e.message),
  })

  const formats = stats?.formats ? Object.entries(stats.formats).sort((a, b) => b[1] - a[1]) : []
  const maxFormat = formats[0]?.[1] ?? 1

  return (
    <div>
      {stats && (
        <Section title="Overview" description="What's in your library right now.">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-ink/[0.03] p-4 ring-1 ring-line">
              <p className="text-[13px] text-ink-muted">Books</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">{stats.total_books.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-ink/[0.03] p-4 ring-1 ring-line">
              <p className="text-[13px] text-ink-muted">On disk</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-ink">{formatBytes(stats.total_size_bytes)}</p>
            </div>
          </div>
          {formats.length > 0 && (
            <div className="space-y-2">
              {formats.map(([fmt, count]) => (
                <div key={fmt} className="flex items-center gap-3 text-[13px]">
                  <span className="w-12 font-mono text-xs font-medium text-ink-muted uppercase">{fmt}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink/[0.06]">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(count / maxFormat) * 100}%` }} />
                  </div>
                  <span className="w-12 text-right tabular-nums text-ink">{count.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      <Section title="Tags" description="Shelves for grouping books. Assign them on a book's page or to many books at once from the library.">
        <form onSubmit={e => { e.preventDefault(); if (newTag.trim()) addTagMutation.mutate() }} className="flex gap-2">
          <input className="field" value={newTag} onChange={e => setNewTag(e.target.value)} placeholder="New tag name" />
          <button type="submit" className="btn btn-secondary" disabled={!newTag.trim() || addTagMutation.isPending}>
            <Plus /> Add
          </button>
        </form>
        {tags.length === 0 ? (
          <p className="text-sm text-ink-muted">No tags yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
            {tags.map(t => (
              <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="flex-1 truncate text-sm text-ink">{t.name}</span>
                <span className="text-[13px] tabular-nums text-ink-muted">{t.book_count} book{t.book_count !== 1 ? 's' : ''}</span>
                <button onClick={() => deleteTagMutation.mutate(t.id)} className="btn btn-ghost btn-icon btn-sm -mr-2 hover:text-danger" aria-label={`Delete tag ${t.name}`}>
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="File organization"
        description="How files are named and arranged in your library folder. Applies to new uploads; use Rename below for existing files."
        footer={<SaveButton pending={saveMutation.isPending} onClick={() => saveMutation.mutate()} />}
      >
        <Field label="File names" htmlFor="rename-scheme">
          <select id="rename-scheme" className="field field-select" value={renameScheme} onChange={e => setRenameScheme(e.target.value)}>
            <option value="original">Keep the original name</option>
            <option value="title">Title</option>
            <option value="author_title">Author - Title</option>
            <option value="title_author">Title - Author</option>
            <option value="author_series_title">Author - Series # - Title</option>
            <option value="custom">Custom template</option>
          </select>
        </Field>
        {renameScheme === 'custom' && (
          <Field label="Template" htmlFor="rename-template" hint={<>Use {'{author}'}, {'{title}'}, {'{series}'}, {'{year}'} and {'{format}'}.</>}>
            <input id="rename-template" className="field font-mono text-[13px]" value={customTemplate} onChange={e => setCustomTemplate(e.target.value)} placeholder="{author} - {title}" />
          </Field>
        )}
        <Field label="Folders" htmlFor="folder-org">
          <select id="folder-org" className="field field-select" value={folderOrganization} onChange={e => setFolderOrganization(e.target.value)}>
            <option value="flat">One folder, no subfolders</option>
            <option value="by_author">By author</option>
            <option value="by_format">By format</option>
            <option value="by_author_format">By author, then format</option>
          </select>
        </Field>
      </Section>

      <Section title="Rename existing files" description="Apply the saved naming scheme to every file already in the library. Preview first to see what changes.">
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary" onClick={() => previewMutation.mutate()} disabled={previewMutation.isPending || applyMutation.isPending}>
            {previewMutation.isPending && <Spinner size={14} />} Preview
          </button>
          <button className="btn btn-primary" onClick={() => applyMutation.mutate()} disabled={!canApply || applyMutation.isPending}>
            {applyMutation.isPending && <Spinner size={14} />} Rename files
          </button>
        </div>
        {bulkStatus && <p className="text-sm text-ink-muted">{bulkStatus}</p>}
        {(bulkPreview.length > 0 || bulkErrors.length > 0) && (
          <div className="max-h-72 overflow-y-auto rounded-xl ring-1 ring-line divide-y divide-line font-mono text-xs">
            {bulkPreview.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-3 py-2">
                <span className="truncate text-ink-muted">{r.original}</span>
                <ArrowRight className="size-3.5 text-ink-faint" />
                <span className="truncate text-ink">{r.new}</span>
              </div>
            ))}
            {bulkErrors.map((e, i) => <div key={i} className="px-3 py-2 text-danger">{e.original}: {e.error}</div>)}
          </div>
        )}
      </Section>
    </div>
  )
}

// ─── EPUB cleanup ────────────────────────────────────────────────────────────

const CLEANUP_STEPS: { id: string; label: string; description: string }[] = [
  { id: 'metadata', label: 'Write metadata into the file', description: 'Title, author, series and ISBN, so KOReader matches Bookie. Also runs when you edit a book.' },
  { id: 'distributor', label: 'Remove distributor pages', description: "ePubLibre, Anna's Archive and similar pages and logos." },
  { id: 'junk', label: 'Remove conversion leftovers', description: 'Empty Calibre anchors, page-break divs, word joiners and tool tags.' },
  { id: 'headings', label: 'Fix chapter headings', description: 'Turn a styled first line like "Chapter 3" or "IV" into a real heading.' },
  { id: 'heading_style', label: 'Style chapter headings', description: 'Small "CHAPTER" label over the number, title below. Titles and contents follow.' },
  { id: 'titles', label: 'Fill empty page titles', description: 'Give each page a title from its heading.' },
  { id: 'toc', label: 'Rebuild missing contents', description: 'Rebuild an empty or one-entry table of contents from the headings.' },
  { id: 'toc_case', label: 'Fix all-caps contents', description: '"CHAPTER ONE: THE WRONG DOOR" becomes "Chapter One: The Wrong Door".' },
]

function CleanupTab() {
  const { addToast } = useToast()
  const qc = useQueryClient()
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })
  const { data: stats } = useQuery<Stats>({ queryKey: ['stats'], queryFn: api.getStats })

  const [onUpload, setOnUpload] = useState(false)
  const [steps, setSteps] = useState<Set<string>>(new Set(CLEANUP_STEPS.map(s => s.id)))
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<api.BulkCleanupResult | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  useLayoutEffect(() => {
    if (settings) {
      setOnUpload(settings.epub_cleanup_on_upload === 'true')
      // Unset means every step is on
      const raw = settings.epub_cleanup_steps
      if (typeof raw === 'string') setSteps(new Set(raw.split(',').filter(Boolean)))
    }
  }, [settings])

  const orderedSteps = CLEANUP_STEPS.map(s => s.id).filter(id => steps.has(id))

  const saveMutation = useMutation({
    mutationFn: () => api.saveSettings({
      epub_cleanup_on_upload: onUpload ? 'true' : 'false',
      epub_cleanup_steps: orderedSteps.join(','),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); addToast('success', 'Cleanup settings saved') },
    onError: (e: Error) => addToast('error', e.message),
  })

  function toggleStep(id: string) {
    setSteps(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  async function runLibraryCleanup() {
    setResult(null)
    try {
      const { ids } = await api.getBookIds({ format: 'epub' })
      setProgress({ done: 0, total: ids.length })
      const res = await api.cleanupInBatches(ids, (done, total) => setProgress({ done, total }))
      setResult(res)
      qc.invalidateQueries({ queryKey: ['books'] })
      qc.invalidateQueries({ queryKey: ['stats'] })
    } catch (e) {
      addToast('error', (e as Error).message)
    } finally {
      setProgress(null)
    }
  }

  function cleanLibrary() {
    const epubCount = stats?.formats?.epub ?? 0
    setConfirm({
      title: 'Clean up the whole library?',
      body: `Every ${epubCount ? `one of your ${epubCount} EPUB files` : 'EPUB'} is cleaned with the saved steps. Files are changed in place.`,
      confirmLabel: 'Clean up all EPUBs',
      onConfirm: runLibraryCleanup,
    })
  }

  const dirty = !!settings && (
    (settings.epub_cleanup_on_upload === 'true') !== onUpload ||
    (typeof settings.epub_cleanup_steps === 'string' ? settings.epub_cleanup_steps : CLEANUP_STEPS.map(s => s.id).join(',')) !== orderedSteps.join(',')
  )

  return (
    <div>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <div className="space-y-8">
          <div className="space-y-5">
            <SwitchRow
              title="Clean up EPUBs on upload"
              description="Runs after the book's metadata is fetched."
              checked={onUpload}
              onChange={setOnUpload}
            />
          </div>

          <div>
            <h2 className="text-[15px] font-semibold text-ink">Steps</h2>
            <p className="hint mt-0.5">The story text is never changed.</p>
            <div className="mt-4 divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
              {CLEANUP_STEPS.map(step => (
                <label key={step.id} className="flex cursor-pointer items-start gap-4 px-4 py-3 transition-colors hover:bg-ink/[0.02]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{step.label}</span>
                    <span className="hint block">{step.description}</span>
                  </span>
                  <Switch checked={steps.has(step.id)} onChange={() => toggleStep(step.id)} label={step.label} />
                </label>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <SaveButton pending={saveMutation.isPending} onClick={() => saveMutation.mutate()} disabled={!dirty} label={dirty ? 'Save' : 'Saved'} />
            </div>
          </div>

          <div className="rounded-xl bg-ink/[0.03] p-5 ring-1 ring-line">
            <h2 className="text-[15px] font-semibold text-ink">Clean up library</h2>
            <p className="hint mt-1">Run the saved steps on every EPUB. To clean only some, select them in the library and choose Clean up.</p>
            {dirty && <p className="mt-2 text-[13px] text-accent">Save first: this uses the saved steps.</p>}
            <button className="btn btn-secondary mt-4 w-full" onClick={cleanLibrary} disabled={progress !== null || steps.size === 0}>
              {progress && <Spinner size={14} />}
              {progress ? `Cleaning ${progress.done} of ${progress.total}` : 'Clean up all EPUBs'}
            </button>
            {result && (
              <div className="mt-3 space-y-1 text-[13px] text-ink-muted">
                <p>Done. {result.cleaned} cleaned, {result.unchanged} already clean{result.errors.length ? `, ${result.errors.length} failed` : ''}.</p>
                {result.errors.length > 0 && (
                  <div className="max-h-48 space-y-1 overflow-y-auto font-mono text-xs">
                    {result.errors.map(e => <div key={e.id} className="text-danger">{e.title ?? `Book ${e.id}`}: {e.error}</div>)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <CleanupPreviewCard steps={orderedSteps} />
        </div>
      </div>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return debounced
}

function CleanupPreviewCard({ steps }: { steps: string[] }) {
  const { addToast } = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'sample' | 'file'>('sample')
  const [fileName, setFileName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filePreview, setFilePreview] = useState<api.CleanupPreview | null>(null)

  // The sample re-runs whenever the steps change, after a short pause
  const stepKey = useDebounced(steps.join(','), 250)
  const sample = useQuery({
    queryKey: ['cleanupSample', stepKey],
    queryFn: () => api.previewCleanupSample(stepKey ? stepKey.split(',') : []),
    enabled: mode === 'sample',
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  })

  async function run(file: File) {
    setFileName(file.name)
    setBusy(true)
    setFilePreview(null)
    try {
      setFilePreview(await api.previewCleanup(file, steps))
    } catch (e) {
      addToast('error', (e as Error).message)
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const preview = mode === 'sample' ? sample.data ?? null : filePreview
  const updating = (mode === 'sample' && (sample.isFetching || stepKey !== steps.join(','))) || busy

  return (
    <section className="card p-5">
      <div className="flex items-center gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Preview</h2>
        {updating && <Spinner size={14} className="text-ink-faint" />}
        <div className="ml-auto">
          <Segmented size="sm" value={mode} onChange={setMode} options={[
            { value: 'sample', label: 'Sample book' },
            { value: 'file', label: 'Your EPUB' },
          ]} />
        </div>
      </div>

      {mode === 'file' && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input ref={inputRef} type="file" accept=".epub,application/epub+zip" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; if (f) run(f) }} />
          <button className="btn btn-secondary btn-sm" onClick={() => inputRef.current?.click()} disabled={busy || steps.length === 0}>
            <Upload /> {busy ? 'Cleaning' : fileName ? 'Choose another' : 'Choose an EPUB'}
          </button>
          {fileName && <span className="min-w-0 flex-1 truncate text-[13px] text-ink-muted">{fileName}</span>}
          {filePreview?.token && (
            <a className="btn btn-primary btn-sm" href={api.cleanupPreviewDownloadUrl(filePreview.token)}>
              <Download /> Download result
            </a>
          )}
          {!fileName && <p className="hint w-full">Nothing is added to the library. Writing metadata is skipped.</p>}
        </div>
      )}

      {mode === 'sample' && sample.isError && (
        <p className="mt-4 text-sm text-danger">Couldn't load the sample: {(sample.error as Error).message}</p>
      )}
      {preview && <div className="mt-5"><CleanupPreviewResult preview={preview} /></div>}
    </section>
  )
}

function PageFrame({ label, html }: { label: string; html: string }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 text-xs font-medium text-ink-muted">{label}</figcaption>
      {html ? (
        <iframe title={`${label} page`} sandbox="" srcDoc={html}
          className="block aspect-[3/4] max-h-[26rem] w-full rounded-lg bg-white shadow-cover ring-1 ring-line" />
      ) : (
        <div className="flex aspect-[3/4] max-h-[26rem] items-center justify-center rounded-lg border border-dashed border-line-strong text-xs text-ink-faint">
          Page removed
        </div>
      )}
    </figure>
  )
}

type DetailTab = 'changes' | 'pages' | 'toc'

function CleanupPreviewResult({ preview }: { preview: api.CleanupPreview }) {
  const [tab, setTab] = useState<DetailTab>('changes')
  const pageName = (p: string) => p.split('/').pop() ?? p
  const tocRows = Math.max(preview.toc_before.length, preview.toc_after.length)
  const tocChanges = Array.from({ length: tocRows }, (_, i) => (preview.toc_before[i] ?? '') !== (preview.toc_after[i] ?? '')).filter(Boolean).length

  const tabs: { value: DetailTab; label: ReactNode }[] = [
    { value: 'changes', label: <>Changes <span className="text-ink-faint tabular-nums">{preview.actions.length}</span></> },
    { value: 'pages', label: <>Headings <span className="text-ink-faint tabular-nums">{preview.pages.length}</span></> },
    { value: 'toc', label: <>Contents <span className="text-ink-faint tabular-nums">{tocChanges}</span></> },
  ]

  return (
    <div className="space-y-5">
      {preview.page ? (
        <div className="grid grid-cols-2 gap-4">
          <PageFrame label="Before" html={preview.page_before} />
          <PageFrame label="After" html={preview.page_after} />
        </div>
      ) : (
        <p className="text-sm text-ink-muted">No page changes to show with these steps.</p>
      )}

      <div>
        <Segmented size="sm" value={tab} onChange={setTab} options={tabs} />
        <div className="mt-3 max-h-72 overflow-y-auto">
          {tab === 'changes' && (
            preview.actions.length === 0 ? (
              <p className="text-[13px] text-ink-muted">Nothing to change with these steps.</p>
            ) : (
              <ul className="space-y-1.5 text-[13px] text-ink">
                {preview.actions.map(a => (
                  <li key={a} className="flex items-start gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-success" />{a}</li>
                ))}
                {preview.removed_files.length > 0 && (
                  <li className="pt-1 text-ink-muted">Removed: <span className="font-mono text-xs">{preview.removed_files.map(pageName).join(', ')}</span></li>
                )}
                {preview.added_files.length > 0 && (
                  <li className="text-ink-muted">Added: <span className="font-mono text-xs">{preview.added_files.map(pageName).join(', ')}</span></li>
                )}
              </ul>
            )
          )}
          {tab === 'pages' && (
            preview.pages.length === 0 ? (
              <p className="text-[13px] text-ink-muted">No headings or page titles change.</p>
            ) : (
              <BeforeAfterRows rows={preview.pages.map(p => ({
                key: p.page,
                before: p.before.heading || '(no heading)',
                after: p.after ? p.after.heading || '(no heading)' : null,
                note: p.after && p.after.title !== p.before.title ? `Title: ${p.after.title || 'empty'}` : undefined,
              }))} />
            )
          )}
          {tab === 'toc' && (
            tocRows === 0 ? (
              <p className="text-[13px] text-ink-muted">This book has no table of contents.</p>
            ) : (
              <BeforeAfterRows rows={Array.from({ length: tocRows }, (_, i) => ({
                key: String(i),
                before: preview.toc_before[i] ?? '',
                after: preview.toc_after[i] ?? '',
              }))} />
            )
          )}
        </div>
      </div>
    </div>
  )
}

function BeforeAfterRows({ rows }: { rows: { key: string; before: string; after: string | null; note?: string }[] }) {
  return (
    <div className="divide-y divide-line text-[13px]">
      <div className="grid grid-cols-2 gap-3 pb-1.5 text-xs font-medium text-ink-faint">
        <span>Before</span><span>After</span>
      </div>
      {rows.map(r => {
        const changed = r.after !== r.before
        return (
          <div key={r.key} className="grid grid-cols-2 gap-3 py-1.5">
            <p className="break-words text-ink-muted">{r.before}</p>
            <div className="break-words">
              {r.after === null
                ? <p className="text-danger">Removed</p>
                : <p className={changed ? 'font-medium text-ink' : 'text-ink-muted'}>{r.after}</p>}
              {r.note && <p className="mt-0.5 text-ink-faint">{r.note}</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Metadata ────────────────────────────────────────────────────────────────

function MetadataTab() {
  const { addToast } = useToast()
  const qc = useQueryClient()
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })
  const { data: srcData } = useQuery({ queryKey: ['metadataSources'], queryFn: api.getMetadataSources })

  const [autoMetadata, setAutoMetadata] = useState(false)
  const [metaReplaceMissing, setMetaReplaceMissing] = useState(true)
  const [applyMetaCover, setApplyMetaCover] = useState(true)
  const [priority, setPriority] = useState<string[]>([])
  const [disabled, setDisabled] = useState<Set<string>>(new Set())
  const [dragOver, setDragOver] = useState<number | null>(null)
  const dragSrc = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (settings) {
      setAutoMetadata((settings.auto_metadata ?? 'false') === 'true')
      setMetaReplaceMissing((settings.meta_replace_missing ?? 'true') === 'true')
      setApplyMetaCover((settings.apply_meta_cover ?? 'true') !== 'false')
    }
  }, [settings])

  useLayoutEffect(() => {
    if (srcData) {
      setPriority([
        ...srcData.priority.filter((s: string) => srcData.all.includes(s)),
        ...srcData.all.filter((s: string) => !srcData.priority.includes(s)),
      ])
      setDisabled(new Set(srcData.disabled))
    }
  }, [srcData])

  const saveSettingsMutation = useMutation({
    mutationFn: () => api.saveSettings({
      auto_metadata: autoMetadata ? 'true' : 'false',
      meta_replace_missing: metaReplaceMissing ? 'true' : 'false',
      apply_meta_cover: applyMetaCover ? 'true' : 'false',
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); addToast('success', 'Saved') },
    onError: (e: Error) => addToast('error', e.message),
  })

  const saveSourcesMutation = useMutation({
    mutationFn: () => api.saveMetadataSources({ priority, disabled: [...disabled] }),
    onSuccess: () => addToast('success', 'Sources saved'),
    onError: (e: Error) => addToast('error', e.message),
  })

  function toggleDisabled(source: string) {
    setDisabled(prev => { const n = new Set(prev); if (n.has(source)) n.delete(source); else n.add(source); return n })
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= priority.length || from === to) return
    const next = [...priority]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    setPriority(next)
  }

  const sourceLabels = srcData?.labels ?? { open_library: 'Open Library', itunes: 'Apple Books', goodreads: 'Goodreads' }

  return (
    <div>
      <Section
        title="Behavior"
        description="When Bookie looks up details, and what it's allowed to change."
        footer={<SaveButton pending={saveSettingsMutation.isPending} onClick={() => saveSettingsMutation.mutate()} />}
      >
        <SwitchRow title="Fetch metadata on import" description="Look up details automatically when a new book is added." checked={autoMetadata} onChange={setAutoMetadata} />
        <SwitchRow title="Only fill in missing fields" description="Keep details a book already has when metadata is imported." checked={metaReplaceMissing} onChange={setMetaReplaceMissing} />
        <SwitchRow title="Use the cover from metadata" description="When you apply a search result, take its cover image too." checked={applyMetaCover} onChange={setApplyMetaCover} />
      </Section>

      <Section
        title="Sources"
        description="Searched top to bottom. Drag to reorder, or use the arrows."
        footer={<SaveButton pending={saveSourcesMutation.isPending} onClick={() => saveSourcesMutation.mutate()} />}
      >
        <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
          {priority.map((src, idx) => (
            <li
              key={src}
              draggable
              onDragStart={() => { dragSrc.current = idx }}
              onDragOver={e => { e.preventDefault(); setDragOver(idx) }}
              onDragLeave={() => setDragOver(null)}
              onDrop={() => {
                if (dragSrc.current !== null) move(dragSrc.current, idx)
                dragSrc.current = null
                setDragOver(null)
              }}
              onDragEnd={() => { dragSrc.current = null; setDragOver(null) }}
              className={`flex items-center gap-3 px-3 py-2.5 select-none ${dragOver === idx ? 'bg-accent/10' : ''}`}
            >
              <GripVertical className="size-4 shrink-0 cursor-grab text-ink-faint active:cursor-grabbing" />
              <span className="w-5 text-[13px] tabular-nums text-ink-faint">{idx + 1}</span>
              <span className={`flex-1 text-sm ${disabled.has(src) ? 'text-ink-faint line-through' : 'text-ink'}`}>{sourceLabels[src] ?? src}</span>
              <div className="flex items-center">
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => move(idx, idx - 1)} disabled={idx === 0} aria-label="Move up"><ArrowUp /></button>
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => move(idx, idx + 1)} disabled={idx === priority.length - 1} aria-label="Move down"><ArrowDown /></button>
              </div>
              <Switch checked={!disabled.has(src)} onChange={() => toggleDisabled(src)} label={`Use ${sourceLabels[src] ?? src}`} />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  )
}

// ─── Logs ────────────────────────────────────────────────────────────────────

function LogsTab() {
  const { addToast } = useToast()
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })
  const [level, setLevel] = useState('INFO')
  const [logs, setLogs] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const logRef = useRef<HTMLPreElement>(null)
  const savedLevel = (settings as Record<string, string> | undefined)?.log_level

  useEffect(() => { if (savedLevel) setLevel(savedLevel) }, [savedLevel])

  async function loadLogs(lvl = level) {
    setLoading(true)
    try {
      const data = await api.getLogs(lvl)
      setLogs((data.logs || []).join('\n') || '(no log entries)')
      requestAnimationFrame(() => { if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight })
    } catch (e) {
      addToast('error', (e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function changeLevel(lvl: string) {
    setLevel(lvl)
    try { await api.setLogLevel(lvl) } catch { /* ignore */ }
    loadLogs(lvl)
  }

  function exportLogs() {
    if (!logs) return
    const blob = new Blob([logs], { type: 'text/plain' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bookie-logs-${new Date().toISOString().slice(0, 10)}.txt`
    a.click(); URL.revokeObjectURL(a.href)
  }

  useEffect(() => { loadLogs() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={level} onChange={changeLevel} options={['DEBUG', 'INFO', 'WARNING', 'ERROR'].map(l => ({ value: l, label: l.charAt(0) + l.slice(1).toLowerCase() }))} />
        <div className="ml-auto flex gap-2">
          <button onClick={() => loadLogs()} disabled={loading} className="btn btn-secondary btn-sm">
            {loading ? <Spinner size={14} /> : <RefreshCw />} Refresh
          </button>
          <button onClick={exportLogs} disabled={!logs} className="btn btn-secondary btn-sm">
            <Download /> Export
          </button>
        </div>
      </div>
      <pre ref={logRef} className="h-[60vh] w-full overflow-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-zinc-300 ring-1 ring-line">
        {loading && !logs ? 'Loading...' : (logs || '(no log entries)')}
      </pre>
    </div>
  )
}

// ─── Account ─────────────────────────────────────────────────────────────────

// KOReader progress whose file Bookie can't match to a book, usually because
// Bookie changed its copy after the download. Each can be linked by hand.
function UnmatchedSyncs() {
  const qc = useQueryClient()
  const { addToast } = useToast()
  const { data: rows = [] } = useQuery({ queryKey: ['kosyncUnmatched'], queryFn: api.getUnmatchedSyncs })
  if (rows.length === 0) return null
  return (
    <div className="space-y-3 rounded-xl bg-amber-500/10 p-4 ring-1 ring-amber-500/20">
      <p className="flex items-start gap-2 text-[13px] text-ink">
        <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-500" />
        {rows.length === 1 ? '1 synced book matches' : `${rows.length} synced books match`} no book in your library. Pick the book each one is to show its progress.
      </p>
      <ul className="space-y-2">
        {rows.map(row => (
          <UnmatchedSyncRow key={row.document} row={row} onLinked={title => {
            addToast('success', `Progress linked to ${title}`)
            qc.invalidateQueries({ queryKey: ['kosyncUnmatched'] })
            qc.invalidateQueries({ queryKey: ['settings'] })
            qc.invalidateQueries({ queryKey: ['books'] })
          }} onError={msg => addToast('error', msg)} />
        ))}
      </ul>
    </div>
  )
}

function UnmatchedSyncRow({ row, onLinked, onError }: {
  row: api.UnmatchedSync
  onLinked: (title: string) => void
  onError: (msg: string) => void
}) {
  const [q, setQ] = useState('')
  const { data } = useQuery({
    queryKey: ['kosyncLinkSearch', q],
    queryFn: () => api.getBooks({ q, per_page: 6, sort: 'title', order: 'asc' }),
    enabled: q.trim().length > 0,
  })
  const link = useMutation({
    mutationFn: (bookId: number) => api.linkSync(row.document, bookId),
    onSuccess: book => onLinked(book.title ?? book.filename),
    onError: (e: Error) => onError(e.message),
  })
  return (
    <li className="space-y-2 rounded-lg bg-panel p-3 ring-1 ring-line">
      <div className="flex items-center justify-between gap-3 text-[13px]">
        <span className="text-ink">
          {row.percentage != null ? `${Math.round(row.percentage * 100)}% read` : 'Progress'}
          {row.device ? ` on ${row.device}` : ''}
        </span>
        {row.timestamp && <span className="text-ink-muted">{formatSyncTime(row.timestamp)}</span>}
      </div>
      <input className="field" placeholder="Search your library for this book" value={q}
        onChange={e => setQ(e.target.value)} aria-label="Search for the book to link" />
      {q.trim() && (data?.books ?? []).length > 0 && (
        <div className="flex flex-col">
          {data!.books.map(book => (
            <button key={book.id} type="button" disabled={link.isPending} onClick={() => link.mutate(book.id)}
              className="truncate rounded-md px-2 py-1.5 text-left text-[13px] text-ink hover:bg-ink/[0.05]">
              {book.title ?? book.filename}
              {book.author && <span className="text-ink-muted"> · {book.author}</span>}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}

function AccountTab() {
  const { addToast } = useToast()
  const qc = useQueryClient()
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwError, setPwError] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newEmailLabel, setNewEmailLabel] = useState('')
  const [displayName, setDisplayName] = useState('')

  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings })

  useLayoutEffect(() => {
    if (settings?.display_name) setDisplayName(String(settings.display_name))
  }, [settings])

  const opdsEnabled = settings?.opds_enabled === 'true'
  const opdsUrl = `${window.location.origin}/opds`
  const opdsMutation = useMutation({
    mutationFn: (enabled: boolean) => api.saveSettings({ opds_enabled: enabled ? 'true' : 'false' }),
    onSuccess: (_, enabled) => {
      qc.invalidateQueries({ queryKey: ['settings'] })
      addToast('success', enabled ? 'OPDS feed turned on' : 'OPDS feed turned off')
    },
    onError: (e: Error) => addToast('error', e.message),
  })

  const kosyncEnabled = settings?.kosync_enabled === 'true'
  const kosyncUrl = `${window.location.origin}/kosync`
  const kosyncMutation = useMutation({
    mutationFn: (enabled: boolean) => api.saveSettings({ kosync_enabled: enabled ? 'true' : 'false' }),
    onSuccess: (_, enabled) => {
      qc.invalidateQueries({ queryKey: ['settings'] })
      addToast('success', enabled ? 'KOReader sync turned on' : 'KOReader sync turned off')
    },
    onError: (e: Error) => addToast('error', e.message),
  })

  const saveDisplayNameMutation = useMutation({
    mutationFn: () => api.saveSettings({ display_name: displayName.trim() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); addToast('success', 'Display name saved') },
    onError: (e: Error) => addToast('error', e.message),
  })

  const { data: emailAddresses = [] } = useQuery<EmailAddress[]>({ queryKey: ['emailAddresses'], queryFn: api.getEmailAddresses })

  const addEmailMutation = useMutation({
    mutationFn: () => api.addEmailAddress({ email: newEmail.trim(), label: newEmailLabel.trim() || undefined }),
    onSuccess: () => { setNewEmail(''); setNewEmailLabel(''); qc.invalidateQueries({ queryKey: ['emailAddresses'] }); addToast('success', 'Address added') },
    onError: (e: Error) => addToast('error', e.message),
  })

  const deleteEmailMutation = useMutation({
    mutationFn: (id: number) => api.deleteEmailAddress(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emailAddresses'] }),
    onError: (e: Error) => addToast('error', e.message),
  })

  const setDefaultEmailMutation = useMutation({
    mutationFn: (id: number) => api.setDefaultEmailAddress(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['emailAddresses'] }),
    onError: (e: Error) => addToast('error', e.message),
  })

  const changeMutation = useMutation({
    mutationFn: () => api.changePassword(currentPw, newPw),
    onSuccess: () => { addToast('success', 'Password changed'); setCurrentPw(''); setNewPw(''); setConfirmPw(''); setPwError('') },
    onError: (e: Error) => addToast('error', e.message),
  })

  function submitPassword() {
    if (newPw.length < 8) { setPwError('Password must be at least 8 characters'); return }
    if (newPw !== confirmPw) { setPwError('Passwords do not match'); return }
    setPwError(''); changeMutation.mutate()
  }

  const kosyncStatus = settings?.kosync_status as KosyncStatus | undefined
  const lastSync = kosyncStatus?.last_sync

  return (
    <div>
      <Section title="Profile" description="The name shown in the sidebar.">
        <form onSubmit={e => { e.preventDefault(); saveDisplayNameMutation.mutate() }} className="flex gap-2">
          <input className="field" placeholder="Display name" value={displayName} onChange={e => setDisplayName(e.target.value)} aria-label="Display name" />
          <SaveButton pending={saveDisplayNameMutation.isPending} onClick={() => saveDisplayNameMutation.mutate()} />
        </form>
      </Section>

      <Section title="Send-to addresses" description="Your Kindle and other devices. The default is used for one-click Send from the library.">
        {emailAddresses.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
            {emailAddresses.map(addr => (
              <li key={addr.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate text-sm font-medium text-ink">
                    {addr.label || addr.email}
                    {addr.is_default && <span className="badge bg-accent/15! text-accent!">Default</span>}
                  </p>
                  {addr.label && <p className="truncate text-[13px] text-ink-muted">{addr.email}</p>}
                </div>
                {!addr.is_default && (
                  <button onClick={() => setDefaultEmailMutation.mutate(addr.id)} className="btn btn-ghost btn-sm">Make default</button>
                )}
                <button onClick={() => deleteEmailMutation.mutate(addr.id)} className="btn btn-ghost btn-icon btn-sm -mr-2 hover:text-danger" aria-label={`Remove ${addr.email}`}>
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={e => { e.preventDefault(); if (newEmail.trim()) addEmailMutation.mutate() }} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
          <input className="field" placeholder="Label, like My Kindle" value={newEmailLabel} onChange={e => setNewEmailLabel(e.target.value)} aria-label="Label" />
          <input className="field" type="email" placeholder="name@kindle.com" value={newEmail} onChange={e => setNewEmail(e.target.value)} aria-label="Email address" />
          <button type="submit" className="btn btn-secondary" disabled={!newEmail.trim() || addEmailMutation.isPending}>
            {addEmailMutation.isPending ? <Spinner size={14} /> : <Plus />} Add
          </button>
        </form>
      </Section>

      <Section title="OPDS feed" description="Lets reading apps such as KOReader browse and download your library. Sign in from the app with your Bookie username and password.">
        <SwitchRow title="Turn on the OPDS feed" checked={opdsEnabled} onChange={v => opdsMutation.mutate(v)} disabled={opdsMutation.isPending} />
        {opdsEnabled && <CopyField label="Feed URL" value={opdsUrl} />}
      </Section>

      <Section
        title="KOReader sync"
        description={<>Keeps your place in step across KOReader devices and shows progress on each book. In KOReader, open Tools &gt; Progress sync &gt; Custom sync server, enter the URL, then log in with your Bookie username and password.</>}
      >
        <SwitchRow title="Turn on KOReader sync" checked={kosyncEnabled} onChange={v => kosyncMutation.mutate(v)} disabled={kosyncMutation.isPending} />
        {kosyncEnabled && <CopyField label="Sync server URL" value={kosyncUrl} />}
        {kosyncEnabled && settings?.kosync_key_set !== false && (
          <>
            <p className="flex items-start gap-2 text-[13px] text-ink-muted">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${lastSync?.timestamp ? 'bg-success' : 'bg-ink-faint'}`} />
              <span>
                {lastSync?.timestamp
                  ? <>Last progress received {formatSyncTime(lastSync.timestamp)}{lastSync.device ? <> from <span className="text-ink">{lastSync.device}</span></> : null}.</>
                  : 'No progress received yet. In KOReader, open a book and choose Tools > Progress sync > Push progress from this device to test it.'}
              </span>
            </p>
            {!!kosyncStatus?.unmatched && <UnmatchedSyncs />}
          </>
        )}
        {kosyncEnabled && settings?.kosync_key_set === false && (
          <p className="flex items-start gap-2 text-[13px] text-ink-muted">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-500" />
            Sign out of Bookie and back in once, or open the OPDS feed in KOReader, so KOReader can log in with your password.
          </p>
        )}
      </Section>

      <Section
        title="Password"
        description="At least 8 characters. Also used by OPDS and KOReader."
        footer={
          <button className="btn btn-primary" onClick={submitPassword} disabled={!currentPw || !newPw || !confirmPw || changeMutation.isPending}>
            {changeMutation.isPending && <Spinner size={14} />} Update password
          </button>
        }
      >
        <Field label="Current password" htmlFor="pw-current">
          <input id="pw-current" className="field" type="password" autoComplete="current-password" value={currentPw} onChange={e => setCurrentPw(e.target.value)} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="New password" htmlFor="pw-new">
            <input id="pw-new" className="field" type="password" autoComplete="new-password" value={newPw} onChange={e => setNewPw(e.target.value)} />
          </Field>
          <Field label="Confirm new password" htmlFor="pw-confirm">
            <input id="pw-confirm" className="field" type="password" autoComplete="new-password" value={confirmPw} onChange={e => setConfirmPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && submitPassword()} />
          </Field>
        </div>
        {pwError && (
          <p className="flex items-center gap-2 text-sm text-danger"><AlertCircle className="size-4 shrink-0" />{pwError}</p>
        )}
      </Section>
    </div>
  )
}
