import { useEffect, useState } from 'react'
import {
  ArrowUpCircle, ChevronsUpDown, Cpu, LibraryBig, LogOut, Mail, Menu as MenuIcon,
  Monitor, Moon, PanelLeftClose, PanelLeftOpen, Plus, RefreshCw, ScrollText, Sparkles, Sun, UserRound, X,
} from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import api from '../api/client'
import { useStore } from '../store'
import { useToast } from '../contexts/toast'
import { type ThemeMode, getThemeMode, setThemeMode } from '../theme'
import { Menu, MenuDivider, Segmented } from './ui'
import Spinner from './Spinner'

interface Props {
  onAuthChange: () => void
}

export const SETTINGS_SECTIONS = [
  { id: 'library', label: 'Library', icon: LibraryBig },
  { id: 'metadata', label: 'Metadata', icon: Cpu },
  { id: 'cleanup', label: 'EPUB Cleanup', icon: Sparkles },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'logs', label: 'Logs', icon: ScrollText },
] as const

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash.replace('#', ''))
  useEffect(() => {
    const onChange = () => setHash(window.location.hash.replace('#', ''))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

export function BrandMark({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#1e1b2e" />
      <g transform="translate(4,4)" stroke="#7c6af8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
        <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
      </g>
    </svg>
  )
}

function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <span className="flex items-center gap-2.5 min-w-0">
      <BrandMark />
      {!collapsed && <span className="text-[17px] font-semibold tracking-tight text-ink">Bookie</span>}
    </span>
  )
}

interface NavItemProps {
  label: string
  icon: typeof Sun
  active?: boolean
  onClick: () => void
  collapsed?: boolean
  busy?: boolean
  disabled?: boolean
  trailing?: React.ReactNode
}

function NavItem({ label, icon: Icon, active, onClick, collapsed, busy, disabled, trailing }: NavItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      aria-current={active ? 'page' : undefined}
      className={[
        'group relative flex w-full items-center gap-3 rounded-lg text-left text-sm font-medium transition-colors disabled:opacity-60 disabled:cursor-wait',
        collapsed ? 'h-9 justify-center' : 'h-9 px-2.5',
        active ? 'bg-ink/[0.07] text-ink' : 'text-ink-muted hover:bg-ink/[0.05] hover:text-ink',
      ].join(' ')}
    >
      {busy
        ? <Spinner size={16} className="shrink-0" />
        : <Icon className={`size-[18px] shrink-0 ${active ? 'text-ink' : 'text-ink-faint group-hover:text-ink-muted'}`} />}
      {!collapsed && <span className="flex-1 truncate">{label}</span>}
      {!collapsed && trailing}
    </button>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-1 px-2.5 text-xs font-medium text-ink-faint">{children}</div>
}

const THEMES: { value: ThemeMode; label: React.ReactNode; title: string }[] = [
  { value: 'system', label: <Monitor />, title: 'System' },
  { value: 'light', label: <Sun />, title: 'Light' },
  { value: 'dark', label: <Moon />, title: 'Dark' },
]

function UserMenu({ collapsed, onLogout }: { collapsed: boolean; onLogout: () => void }) {
  const user = useStore(s => s.user)
  const [theme, setTheme] = useState<ThemeMode>(getThemeMode)
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: api.getSettings, staleTime: 60_000 })
  const name = (typeof settings?.display_name === 'string' && settings.display_name.trim()) || user?.username || 'Account'
  const initial = name.trim().charAt(0).toUpperCase()

  return (
    <Menu
      align="start"
      width={240}
      trigger={({ ref, onClick, open }) => (
        <button
          ref={ref}
          type="button"
          onClick={onClick}
          aria-expanded={open}
          title={collapsed ? name : undefined}
          className={[
            'flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-ink/[0.05]',
            open ? 'bg-ink/[0.05]' : '',
            collapsed ? 'justify-center' : '',
          ].join(' ')}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-400 to-indigo-600 text-[13px] font-semibold text-white">
            {initial}
          </span>
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{name}</span>
                {user?.username && name !== user.username && (
                  <span className="block truncate text-xs text-ink-faint">{user.username}</span>
                )}
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-ink-faint" />
            </>
          )}
        </button>
      )}
    >
      {close => (
        <>
          <div className="flex items-center justify-between gap-3 px-2.5 py-1.5">
            <span className="text-sm text-ink-muted">Theme</span>
            <Segmented size="sm" value={theme} onChange={m => { setTheme(m); setThemeMode(m) }} options={THEMES} />
          </div>
          <MenuDivider />
          <button type="button" className="menu-item" onClick={() => { close(); window.location.hash = 'account'; useStore.getState().setView('settings') }}>
            <UserRound /> Account settings
          </button>
          <button type="button" className="menu-item" onClick={() => { close(); onLogout() }}>
            <LogOut /> Sign out
          </button>
        </>
      )}
    </Menu>
  )
}

export default function Sidebar({ onAuthChange }: Props) {
  const { view, setView, setPage, sidebarCollapsed, setSidebarCollapsed } = useStore()
  const { addToast } = useToast()
  const hash = useHash()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scanning, setScanning] = useState(false)

  const { data: updateInfo } = useQuery({ queryKey: ['update-check'], queryFn: api.getUpdateInfo, staleTime: 3_600_000, retry: false })
  const { data: stats } = useQuery({ queryKey: ['stats'], queryFn: api.getStats, staleTime: 60_000 })

  // Ctrl/Cmd+B collapses the desktop sidebar to an icon rail
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && window.innerWidth >= 1024) {
        e.preventDefault()
        setSidebarCollapsed(!useStore.getState().sidebarCollapsed)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setSidebarCollapsed])

  // Lock page scroll behind the open drawer
  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [mobileOpen])

  function go(fn: () => void) {
    fn()
    setMobileOpen(false)
  }

  function goLibrary() {
    go(() => {
      setView('library')
      setPage(1)
      history.replaceState(null, '', window.location.pathname + window.location.search)
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
  }

  function goSettings(section: string) {
    go(() => {
      setView('settings')
      window.location.hash = section
    })
  }

  async function handleScan() {
    if (scanning) return
    setScanning(true)
    try {
      const result = await api.scanLibrary()
      const parts: string[] = []
      if (result.added) parts.push(`${result.added} ${result.added === 1 ? 'book' : 'books'} added`)
      if (result.removed) parts.push(`${result.removed} ${result.removed === 1 ? 'book' : 'books'} removed`)
      addToast('success', parts.length ? parts.join(', ') + '.' : 'Library is up to date')
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Scan failed')
    } finally {
      setScanning(false)
    }
  }

  async function handleLogout() {
    setMobileOpen(false)
    try {
      await api.logout()
    } finally {
      onAuthChange()
    }
  }

  const libraryActive = view === 'library' && !hash.startsWith('book/')
  const bookCount = stats?.total_books

  const content = (collapsed: boolean) => (
    <>
      <div className={`flex h-14 shrink-0 items-center ${collapsed ? 'justify-center' : 'justify-between pl-4 pr-2'}`}>
        {collapsed ? (
          <button type="button" onClick={() => setSidebarCollapsed(false)} className="btn btn-ghost btn-icon" title="Expand sidebar (Ctrl+B)" aria-label="Expand sidebar">
            <PanelLeftOpen />
          </button>
        ) : (
          <>
            <button type="button" onClick={goLibrary} aria-label="Library" className="rounded-lg">
              <Brand />
            </button>
            <button type="button" onClick={() => setSidebarCollapsed(true)} className="btn btn-ghost btn-icon btn-sm hidden lg:inline-flex" title="Collapse sidebar (Ctrl+B)" aria-label="Collapse sidebar">
              <PanelLeftClose />
            </button>
            <button type="button" onClick={() => setMobileOpen(false)} className="btn btn-ghost btn-icon btn-sm lg:hidden" aria-label="Close menu">
              <X />
            </button>
          </>
        )}
      </div>

      <div className={`flex min-h-0 flex-1 flex-col overflow-y-auto no-scrollbar ${collapsed ? 'px-2.5' : 'px-3'} pb-3`}>
        <button
          type="button"
          onClick={() => go(() => setView('upload'))}
          title={collapsed ? 'Upload books' : undefined}
          aria-label="Upload books"
          className={`btn btn-primary mt-1 mb-5 ${collapsed ? 'btn-icon mx-auto' : 'w-full'}`}
        >
          <Plus />
          {!collapsed && 'Upload books'}
        </button>

        <nav className="flex flex-col gap-0.5">
          <NavItem
            label="Library"
            icon={LibraryBig}
            active={libraryActive}
            onClick={goLibrary}
            collapsed={collapsed}
            trailing={bookCount != null && <span className="text-xs tabular-nums text-ink-faint">{bookCount.toLocaleString()}</span>}
          />
          <NavItem label="Rescan folder" icon={RefreshCw} busy={scanning} disabled={scanning} onClick={handleScan} collapsed={collapsed} />
        </nav>

        <nav className="mt-6 flex flex-col gap-0.5">
          {!collapsed && <SectionLabel>Settings</SectionLabel>}
          {collapsed && <div className="mx-auto mb-2 h-px w-6 bg-line" />}
          {SETTINGS_SECTIONS.map(s => (
            <NavItem
              key={s.id}
              label={s.label}
              icon={s.icon}
              active={view === 'settings' && hash === s.id}
              onClick={() => goSettings(s.id)}
              collapsed={collapsed}
            />
          ))}
        </nav>

        <div className="flex-1" />

        {updateInfo?.update_available && (
          collapsed ? (
            <span className="anim-pulse mx-auto mb-2 flex size-9 items-center justify-center rounded-lg text-success" title="Update available">
              <ArrowUpCircle className="size-[18px]" />
            </span>
          ) : (
            <div className="mb-3 rounded-xl bg-success/10 p-3 ring-1 ring-success/20">
              <p className="flex items-center gap-2 text-sm font-medium text-ink">
                <ArrowUpCircle className="size-4 text-success" /> Update available
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Pull the latest image to update{updateInfo.latest_build ? ` (${updateInfo.latest_build})` : ''}.
              </p>
            </div>
          )
        )}
      </div>

      <div className={`shrink-0 border-t border-line ${collapsed ? 'p-2.5' : 'p-2'}`}>
        <UserMenu collapsed={collapsed} onLogout={handleLogout} />
      </div>
    </>
  )

  return (
    <>
      {/* Mobile top bar */}
      <header className="pt-safe sticky top-0 z-40 border-b border-line bg-panel/85 backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center justify-between gap-3 px-3">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setMobileOpen(true)} className="btn btn-ghost btn-icon" aria-label="Open menu">
              <MenuIcon />
            </button>
            <button type="button" onClick={goLibrary} aria-label="Library">
              <Brand />
            </button>
          </div>
          <button type="button" onClick={() => setView('upload')} className="btn btn-primary btn-sm" aria-label="Upload books">
            <Plus /> Upload
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="anim-fade fixed inset-0 z-50 bg-zinc-950/40 backdrop-blur-[2px] lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />
      )}
      <aside
        aria-label="Sidebar"
        className={[
          'pt-safe fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-panel shadow-2xl ring-1 ring-line transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1)] lg:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        ].join(' ')}
      >
        {content(false)}
      </aside>

      {/* Desktop sidebar */}
      <aside
        aria-label="Sidebar"
        className={[
          'fixed inset-y-0 left-0 z-30 hidden flex-col transition-[width] duration-200 ease-out lg:flex',
          sidebarCollapsed ? 'w-16' : 'w-64',
        ].join(' ')}
      >
        {content(sidebarCollapsed)}
      </aside>
    </>
  )
}

