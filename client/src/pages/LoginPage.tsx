import { FormEvent, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import api from '../api/client'
import AuthLayout from './AuthLayout'
import Spinner from '../components/Spinner'

interface Props {
  onSuccess: () => void
}

export default function LoginPage({ onSuccess }: Props) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!username.trim() || !password) return
    setError('')
    setLoading(true)
    try {
      await api.login(username.trim(), password)
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your library.">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-danger/10 px-3.5 py-3 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </div>
        )}
        <div>
          <label htmlFor="username" className="label mb-1.5">Username</label>
          <input id="username" type="text" autoComplete="username" autoFocus value={username}
            onChange={e => setUsername(e.target.value)} className="field h-11 rounded-xl" disabled={loading} />
        </div>
        <div>
          <label htmlFor="password" className="label mb-1.5">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password}
            onChange={e => setPassword(e.target.value)} className="field h-11 rounded-xl" disabled={loading} />
        </div>
        <button type="submit" disabled={loading || !username.trim() || !password} className="btn btn-primary btn-lg w-full">
          {loading ? <><Spinner size={16} /> Signing in</> : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  )
}
