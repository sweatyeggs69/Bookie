import { ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// ─── Switch ──────────────────────────────────────────────────────────────────

interface SwitchProps {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  label?: string
  id?: string
}

export function Switch({ checked, onChange, disabled, label, id }: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 disabled:opacity-50',
        checked ? 'bg-accent' : 'bg-ink/15',
      ].join(' ')}
    >
      <span
        className={[
          'size-5 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-200',
          checked ? 'translate-x-4' : 'translate-x-0',
        ].join(' ')}
      />
    </button>
  )
}

/** A labelled row with a switch on the right, for boolean settings */
export function SwitchRow({ title, description, checked, onChange, disabled }: {
  title: string
  description?: ReactNode
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="flex items-start justify-between gap-6 cursor-pointer">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-ink">{title}</span>
        {description && <span className="hint mt-0.5 block">{description}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} label={title} />
    </label>
  )
}

// ─── Field ───────────────────────────────────────────────────────────────────

export function Field({ label, hint, htmlFor, children, className = '' }: {
  label: string
  hint?: ReactNode
  htmlFor?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={htmlFor} className="label mb-1.5">{label}</label>
      {children}
      {hint && <p className="hint mt-1.5">{hint}</p>}
    </div>
  )
}

// ─── Segmented control ───────────────────────────────────────────────────────

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; title?: string }[]
  size?: 'sm' | 'md'
}) {
  return (
    <div className="inline-flex shrink-0 items-center rounded-full bg-ink/[0.06] p-0.5">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-label={o.title}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={[
            'inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition-all [&_svg]:size-4',
            size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
            value === o.value
              ? 'bg-panel text-accent shadow-sm ring-1 ring-line'
              : 'text-ink-muted hover:text-ink',
          ].join(' ')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ─── Anchored menu ───────────────────────────────────────────────────────────
// Renders in a portal so it is never clipped by a scrolling or overflow-hidden
// parent, and flips above the trigger when there's no room below.

interface MenuProps {
  trigger: (props: { ref: (el: HTMLElement | null) => void; onClick: (e: React.MouseEvent) => void; open: boolean }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'start' | 'end'
  width?: number
  onOpenChange?: (open: boolean) => void
}

export function Menu({ trigger, children, align = 'start', width = 208, onOpenChange }: MenuProps) {
  const [open, setOpenState] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; up: boolean } | null>(null)
  const anchor = useRef<HTMLElement | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  const setOpen = useCallback((v: boolean) => {
    setOpenState(v)
    onOpenChange?.(v)
  }, [onOpenChange])

  const close = useCallback(() => setOpen(false), [setOpen])

  const place = useCallback(() => {
    const el = anchor.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const h = panel.current?.offsetHeight ?? 200
    const up = r.bottom + h + 8 > window.innerHeight && r.top - h - 8 > 0
    let left = align === 'end' ? r.right - width : r.left
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8))
    setPos({ top: up ? r.top - h - 6 : r.bottom + 6, left, up })
  }, [align, width])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (panel.current?.contains(t) || anchor.current?.contains(t)) return
      close()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    const onMove = () => close()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
  }, [open, close])

  return (
    <>
      {trigger({
        ref: el => { anchor.current = el },
        onClick: e => { e.stopPropagation(); setOpen(!open) },
        open,
      })}
      {open && createPortal(
        <div
          ref={panel}
          role="menu"
          onClick={e => e.stopPropagation()}
          className="menu anim-pop fixed z-[60]"
          style={{
            width,
            top: pos?.top ?? -9999,
            left: pos?.left ?? -9999,
            transformOrigin: pos?.up ? 'bottom' : 'top',
          }}
        >
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  )
}

export function MenuDivider() {
  return <div className="my-1 h-px bg-line" />
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-ink-faint">{children}</div>
}

// ─── Book cover ──────────────────────────────────────────────────────────────
// Real cover art when there is some; otherwise a typeset placeholder in a
// colour picked from the title, so a shelf without covers still looks designed.

const PLACEHOLDER_HUES = [262, 222, 196, 160, 28, 350, 300, 42]

function hashString(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

interface CoverProps {
  src?: string | null
  title: string
  author?: string | null
  className?: string
  /** Scale of the placeholder typography */
  size?: 'xs' | 'sm' | 'md' | 'lg'
  rounded?: string
}

export function Cover({ src, title, author, className = '', size = 'md', rounded = 'rounded-md' }: CoverProps) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [src])
  const showImg = src && !failed

  const hue = PLACEHOLDER_HUES[hashString(title) % PLACEHOLDER_HUES.length]
  const titleCls = { xs: 'hidden', sm: 'text-[11px] leading-[1.15]', md: 'text-[15px] leading-[1.15]', lg: 'text-3xl leading-[1.1]' }[size]
  const authorCls = { xs: 'hidden', sm: 'hidden', md: 'text-[10px]', lg: 'text-sm' }[size]
  const pad = { xs: 'p-1', sm: 'p-2', md: 'p-3', lg: 'p-7' }[size]

  return (
    <div className={`relative overflow-hidden ${rounded} ${className}`}>
      {showImg ? (
        <img
          src={src}
          alt={title}
          onError={() => setFailed(true)}
          loading={size === 'lg' ? 'eager' : 'lazy'}
          draggable={false}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div
          className={`absolute inset-0 flex flex-col justify-between ${pad} text-white`}
          style={{
            background: `linear-gradient(155deg, hsl(${hue} 42% 46%), hsl(${(hue + 24) % 360} 48% 24%))`,
          }}
          aria-label={title}
          role="img"
        >
          <span className={`font-serif font-medium line-clamp-4 break-words ${titleCls}`}>{title}</span>
          {author && <span className={`uppercase tracking-wider opacity-75 line-clamp-1 ${authorCls}`}>{author}</span>}
        </div>
      )}
      {/* Spine highlight and a hairline edge, so covers read as objects */}
      <div className={`pointer-events-none absolute inset-0 ${rounded} ring-1 ring-inset ring-black/10 dark:ring-white/5`} />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[3%] bg-gradient-to-r from-black/20 to-transparent" />
    </div>
  )
}

// ─── Empty state ─────────────────────────────────────────────────────────────

export function EmptyState({ icon, title, description, action }: {
  icon: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-6 py-16">
      <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-ink/[0.06] text-ink-muted [&_svg]:size-6">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

// ─── Progress ────────────────────────────────────────────────────────────────

export function ProgressBar({ value, className = '' }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div
      className={`h-1.5 overflow-hidden rounded-full bg-ink/10 ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
    >
      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  )
}

// ─── Formatting helpers ──────────────────────────────────────────────────────

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !isFinite(bytes) || bytes < 0) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Unknown'
  const d = new Date(iso)
  return isNaN(d.getTime()) ? 'Unknown' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatPercent(p: number): string {
  return p >= 0.995 ? 'Finished' : `${Math.max(1, Math.round(p * 100))}%`
}

export function coverUrlFor(book: { id: number; cover_filename: string | null; date_modified?: string | null }): string | null {
  return book.cover_filename ? `/api/books/${book.id}/cover?t=${book.date_modified ?? ''}` : null
}
