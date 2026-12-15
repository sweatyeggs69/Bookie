import { useState } from 'react'
import { Mail, Send } from 'lucide-react'
import { useMutation } from '@tanstack/react-query'
import Dialog from './Dialog'
import Spinner from './Spinner'
import * as api from '../api/client'
import { EmailAddress } from '../types'
import { useToast } from '../contexts/toast'

interface SendDialogProps {
  bookId: number
  bookTitle?: string | null
  emailAddresses: EmailAddress[]
  onClose: () => void
}

export default function SendDialog({ bookId, bookTitle, emailAddresses, onClose }: SendDialogProps) {
  const [customEmail, setCustomEmail] = useState('')
  const [sendingTo, setSendingTo] = useState<string | null>(null)
  const { addToast } = useToast()

  const sendMutation = useMutation({
    mutationFn: (recipient: string) => { setSendingTo(recipient); return api.sendBook(bookId, recipient) },
    onSuccess: (_, recipient) => { addToast('success', `Sent to ${recipient}`); onClose() },
    onError: (e: Error) => addToast('error', e.message),
    onSettled: () => setSendingTo(null),
  })

  function sendToCustom() {
    const email = customEmail.trim()
    if (email) sendMutation.mutate(email)
  }

  return (
    <Dialog open onClose={onClose} title="Send book" description={bookTitle ?? undefined}>
      <div className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6">
        {emailAddresses.length > 0 && (
          <div className="overflow-hidden rounded-xl ring-1 ring-line divide-y divide-line">
            {emailAddresses.map(addr => (
              <button
                key={addr.id}
                type="button"
                onClick={() => sendMutation.mutate(addr.email)}
                disabled={sendMutation.isPending}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-ink/[0.04] disabled:opacity-60"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink/[0.06] text-ink-muted">
                  <Mail className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{addr.label || addr.email}</span>
                  {addr.label && <span className="block truncate text-[13px] text-ink-muted">{addr.email}</span>}
                </span>
                {sendingTo === addr.email ? <Spinner size={16} className="text-ink-muted" /> : <Send className="size-4 text-ink-faint" />}
              </button>
            ))}
          </div>
        )}

        <div>
          <label htmlFor="send-custom" className="label mb-1.5">
            {emailAddresses.length > 0 ? 'Or send to another address' : 'Email address'}
          </label>
          <div className="flex gap-2">
            <input
              id="send-custom"
              type="email"
              value={customEmail}
              onChange={e => setCustomEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendToCustom()}
              placeholder="you@kindle.com"
              className="field"
              autoFocus={emailAddresses.length === 0}
            />
            <button type="button" onClick={sendToCustom} disabled={!customEmail.trim() || sendMutation.isPending} className="btn btn-primary">
              {sendingTo === customEmail.trim() ? <Spinner size={14} /> : <Send />} Send
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
