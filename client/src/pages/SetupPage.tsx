import { FormEvent, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import AuthLayout from './AuthLayout'
import Spinner from '../components/Spinner'

interface Props {
  onSuccess: () => void
}

export default function SetupPage({ onSuccess }: Props) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!username.trim()) { setError('Username is required.'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return }
    if (password !== confirm) { setError('Passwords do not match.'); return }

    setLoading(true)
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? body.message ?? `HTTP ${res.status}`)
      }
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Set up Bookie" subtitle="Create the administrator account to get started.">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-3 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </div>
        )}
        <div>
          <label htmlFor="su-username" className="label mb-1.5">Username</label>
          <input id="su-username" type="text" autoComplete="username" autoFocus value={username}
            onChange={e => setUsername(e.target.value)} className="field h-11 rounded-xl" disabled={loading} />
        </div>
        <div>
          <label htmlFor="su-password" className="label mb-1.5">Password</label>
          <input id="su-password" type="password" autoComplete="new-password" value={password}
            onChange={e => setPassword(e.target.value)} className="field h-11 rounded-xl" placeholder="At least 6 characters" disabled={loading} />
        </div>
        <div>
          <label htmlFor="su-confirm" className="label mb-1.5">Confirm password</label>
          <input id="su-confirm" type="password" autoComplete="new-password" value={confirm}
            onChange={e => setConfirm(e.target.value)} className="field h-11 rounded-xl" disabled={loading} />
        </div>
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg w-full">
          {loading ? <><Spinner size={16} /> Creating account</> : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  )
}
