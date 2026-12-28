import { useEffect, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

export default function Dialog({ open, onClose, title, description, children, footer, wide = false }: DialogProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="anim-fade pointer-events-none absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px] dark:bg-black/60" />

      <div
        className={[
          'anim-dialog relative flex w-full flex-col overflow-hidden bg-panel shadow-2xl ring-1 ring-line',
          'max-h-[92dvh] rounded-t-2xl sm:max-h-[85vh] sm:rounded-2xl',
          wide ? 'sm:max-w-3xl' : 'sm:max-w-lg',
        ].join(' ')}
      >
        {/* Grab handle on phones, where the dialog is a bottom sheet */}
        <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-ink/15 sm:hidden" />

        <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon btn-sm -mr-2 -mt-1" aria-label="Close">
            <X />
          </button>
        </div>

        <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>

        {footer && (
          <div className="shrink-0 border-t border-line px-5 py-3.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-3.5 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

// ─── Confirm ─────────────────────────────────────────────────────────────────

export interface ConfirmRequest {
  title: string
  body: ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
}

/** A small yes/no dialog. Render it with the request to show, or null to hide. */
export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest | null; onClose: () => void }) {
  return (
    <Dialog
      open={request !== null}
      onClose={onClose}
      title={request?.title ?? ''}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button
            type="button"
            autoFocus
            className={`btn ${request?.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => { request?.onConfirm(); onClose() }}
          >
            {request?.confirmLabel}
          </button>
        </div>
      }
    >
      <div className="px-5 pb-5 text-sm text-ink-muted sm:px-6">{request?.body}</div>
    </Dialog>
  )
}
