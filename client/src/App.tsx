import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'
import api from './api/client'
import { useStore } from './store'
import { Toast, ToastContext } from './contexts/toast'
import LoginPage from './pages/LoginPage'
import SetupPage from './pages/SetupPage'
import LibraryPage from './pages/LibraryPage'
import UploadPage from './pages/UploadPage'
import SettingsPage from './pages/SettingsPage'
import Sidebar from './components/Sidebar'
import Spinner from './components/Spinner'

let _toastId = 0

function ToastList({ toasts, remove }: { toasts: Toast[]; remove: (id: number) => void }) {
  if (toasts.length === 0) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:items-end sm:p-6">
      {toasts.map(t => (
        <div
          key={t.id}
          role="status"
          className="anim-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-panel px-4 py-3 text-sm text-ink shadow-pop"
        >
          {t.type === 'success' && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />}
          {t.type === 'error' && <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />}
          {t.type === 'info' && <Info className="mt-0.5 size-4 shrink-0 text-accent" />}
          <span className="flex-1 leading-5">{t.message}</span>
          <button onClick={() => remove(t.id)} className="-mr-1 shrink-0 rounded p-0.5 text-ink-faint hover:text-ink" aria-label="Dismiss">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}

type AuthState = 'loading' | 'first_run' | 'unauthenticated' | 'authenticated'

export default function App() {
  const { view, setView, setUser, sidebarCollapsed } = useStore()
  const [authState, setAuthState] = useState<AuthState>('loading')
  const [toasts, setToasts] = useState<Toast[]>([])

  const addToast = useCallback((type: Toast['type'], message: string) => {
    const id = ++_toastId
    setToasts(prev => [...prev, { id, type, message }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4500)
  }, [])

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const checkAuth = useCallback(async () => {
    try {
      const status = await api.getAuthStatus()
      if (status.first_run) {
        setAuthState('first_run')
        setUser(null)
      } else if (status.authenticated && status.username) {
        setAuthState('authenticated')
        setUser({ id: 0, username: status.username, role: 'user' })
      } else {
        setAuthState('unauthenticated')
        setUser(null)
      }
    } catch {
      setAuthState('unauthenticated')
      setUser(null)
    }
  }, [setUser])

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  return (
    <ToastContext.Provider value={{ addToast }}>
      <div className="min-h-dvh bg-canvas font-sans text-ink">
        {authState === 'loading' && (
          <div className="flex min-h-dvh items-center justify-center text-ink-faint">
            <Spinner size={28} />
          </div>
        )}

        {authState === 'first_run' && <SetupPage onSuccess={checkAuth} />}
        {authState === 'unauthenticated' && <LoginPage onSuccess={checkAuth} />}

        {authState === 'authenticated' && (
          <div className="flex min-h-dvh flex-col bg-panel lg:bg-canvas">
            <Sidebar onAuthChange={checkAuth} />
            {/* On desktop the page sits in an inset panel beside the sidebar */}
            <main
              className={[
                'flex min-w-0 flex-1 flex-col transition-[padding-left] duration-200 ease-out lg:p-2',
                sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-64',
              ].join(' ')}
            >
              <div className="flex min-w-0 flex-1 flex-col lg:rounded-xl lg:bg-panel lg:shadow-xs lg:ring-1 lg:ring-line">
                {(view === 'library' || view === 'upload') && <LibraryPage />}
                {view === 'settings' && <SettingsPage />}
              </div>
            </main>
            {view === 'upload' && <UploadPage onClose={() => setView('library')} />}
          </div>
        )}

        <ToastList toasts={toasts} remove={removeToast} />
      </div>
    </ToastContext.Provider>
  )
}
