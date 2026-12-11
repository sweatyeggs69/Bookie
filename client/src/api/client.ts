import type {
  Book,
  BooksResponse,
  Filters,
  MetaResult,
  Settings,
  Tag,
  User,
  AuthStatus,
  UploadProgressCallback,
  EmailAddress,
  Stats,
  UpdateInfo,
} from '../types'

// ─── Base fetch wrapper ───────────────────────────────────────────────────────

async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  })

  if (response.status === 401) {
    // Force a full page reload so the server can redirect to the login page
    window.location.reload()
    // Return a promise that never resolves so callers don't proceed with stale state
    return new Promise<never>(() => {})
  }

  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const body = await response.json()
      if (typeof body?.error === 'string') message = body.error
      else if (typeof body?.message === 'string') message = body.message
    } catch {
      // Non-JSON error body — keep the default message
    }
    throw new Error(message)
  }

  // 204 No Content — return undefined cast to T
  if (response.status === 204) {
    return undefined as unknown as T
  }

  const text = await response.text()
  if (!text) return undefined as unknown as T
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`Unexpected non-JSON response from server (${response.status})`)
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildQueryString(params: Record<string, unknown>): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') qs.set(key, String(value))
  }
  return qs.toString()
}

// ─── Books ────────────────────────────────────────────────────────────────────

export type GetBooksParams = Partial<Filters> & { page?: number; per_page?: number }

export function getBooks(params: GetBooksParams = {}): Promise<BooksResponse> {
  const query = buildQueryString(params as Record<string, unknown>)
  return api<BooksResponse>(`/api/books${query ? `?${query}` : ''}`)
}

export function getBook(id: number): Promise<Book> {
  return api<Book>(`/api/books/${id}`)
}

export function updateBook(id: number, data: Partial<Book>): Promise<Book> {
  return api<Book>(`/api/books/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function deleteBook(id: number): Promise<void> {
  return api<void>(`/api/books/${id}`, { method: 'DELETE' })
}

export function getBookIds(params: Omit<GetBooksParams, 'page' | 'per_page'> = {}): Promise<{ ids: number[] }> {
  const query = buildQueryString(params as Record<string, unknown>)
  return api<{ ids: number[] }>(`/api/books/ids${query ? `?${query}` : ''}`)
}

export function bulkFetchMetadata(ids: number[]): Promise<{ updated: number }> {
  return api<{ updated: number }>('/api/books/bulk-fetch-metadata', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export function bulkDeleteBooks(ids: number[]): Promise<{ deleted: number }> {
  return api<{ deleted: number }>('/api/books/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export function bulkAddTag(ids: number[], tag: string): Promise<{ added: number }> {
  return api<{ added: number }>('/api/books/bulk-tag', {
    method: 'POST',
    body: JSON.stringify({ ids, tag }),
  })
}

export function bulkRemoveTag(ids: number[], tag: string): Promise<{ removed: number }> {
  return api<{ removed: number }>('/api/books/bulk-untag', {
    method: 'POST',
    body: JSON.stringify({ ids, tag }),
  })
}

export interface CleanupResult {
  actions: string[]
  book: Book
}

export function cleanupBook(id: number): Promise<CleanupResult> {
  return api<CleanupResult>(`/api/books/${id}/cleanup`, { method: 'POST' })
}

export interface BulkCleanupResult {
  cleaned: number
  unchanged: number
  skipped: number
  errors: { id: number; title: string | null; error: string }[]
}

export function bulkCleanupBooks(ids: number[]): Promise<BulkCleanupResult> {
  return api<BulkCleanupResult>('/api/books/bulk-cleanup', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })
}

export interface PageSummary {
  title: string
  heading: string
}

export interface CleanupPreview {
  token?: string
  actions: string[]
  pages: { page: string; before: PageSummary; after: PageSummary | null }[]
  toc_before: string[]
  toc_after: string[]
  removed_files: string[]
  added_files: string[]
  /** One page rendered as inert HTML, before and after, for a sandboxed frame. */
  page: string | null
  page_before: string
  page_after: string
}

/** Run the given steps on Bookie's built-in sample book. */
export function previewCleanupSample(steps: string[]): Promise<CleanupPreview> {
  return api<CleanupPreview>('/api/cleanup/sample-preview', {
    method: 'POST',
    body: JSON.stringify({ steps: steps.join(',') }),
  })
}

/** Clean an uploaded EPUB with the given steps, without adding it to the library. */
export async function previewCleanup(file: File, steps: string[]): Promise<CleanupPreview> {
  const form = new FormData()
  form.append('file', file)
  form.append('steps', steps.join(','))
  const response = await fetch('/api/cleanup/preview', { method: 'POST', body: form, credentials: 'include' })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof body?.error === 'string' ? body.error : `HTTP ${response.status}`)
  return body as CleanupPreview
}

export function cleanupPreviewDownloadUrl(token: string): string {
  return `/api/cleanup/preview/${encodeURIComponent(token)}`
}

/** Clean books a few at a time, so progress can be shown and no request runs long. */
export async function cleanupInBatches(
  ids: number[],
  onProgress: (done: number, total: number) => void,
  batchSize = 5,
): Promise<BulkCleanupResult> {
  const total: BulkCleanupResult = { cleaned: 0, unchanged: 0, skipped: 0, errors: [] }
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize)
    try {
      const res = await bulkCleanupBooks(batch)
      total.cleaned += res.cleaned
      total.unchanged += res.unchanged
      total.skipped += res.skipped
      total.errors.push(...res.errors)
    } catch (e) {
      total.errors.push(...batch.map(id => ({ id, title: null, error: (e as Error).message })))
    }
    onProgress(Math.min(i + batchSize, ids.length), ids.length)
  }
  return total
}

// ─── Authors ──────────────────────────────────────────────────────────────────

export function getAuthors(): Promise<string[]> {
  return api<string[]>('/api/authors')
}

// ─── Series ───────────────────────────────────────────────────────────────────

export function getSeries(): Promise<string[]> {
  return api<string[]>('/api/series')
}

// ─── Tags ─────────────────────────────────────────────────────────────────────

export function getTags(): Promise<Tag[]> {
  return api<Tag[]>('/api/tags')
}

export function getBookTags(bookId: number): Promise<Tag[]> {
  return api<Tag[]>(`/api/books/${bookId}/tags`)
}

export function addBookTag(bookId: number, name: string): Promise<Tag> {
  return api<Tag>(`/api/books/${bookId}/tags`, {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function removeBookTag(bookId: number, tagId: number): Promise<void> {
  return api<void>(`/api/books/${bookId}/tags/${tagId}`, { method: 'DELETE' })
}

// ─── Cover ────────────────────────────────────────────────────────────────────

export function getCoverUrl(bookId: number): string {
  return `/api/books/${bookId}/cover`
}

// ─── Library scan ─────────────────────────────────────────────────────────────

export function scanLibrary(): Promise<{ added: number; removed: number }> {
  return api('/api/books/scan', { method: 'POST' })
}

// ─── Metadata search ──────────────────────────────────────────────────────────

export function searchMeta(query: string): Promise<MetaResult[]> {
  const qs = new URLSearchParams({ q: query })
  return api<MetaResult[]>(`/api/metadata/search?${qs}`)
}

export function applyMeta(bookId: number, meta: MetaResult): Promise<Book> {
  return api<Book>(`/api/books/${bookId}/apply-metadata`, {
    method: 'POST',
    body: JSON.stringify(meta),
  })
}

// ─── Upload ───────────────────────────────────────────────────────────────────

export function uploadFile(
  file: File,
  onProgress?: UploadProgressCallback,
): Promise<Book> {
  return new Promise<Book>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const formData = new FormData()
    formData.append('file', file)

    xhr.open('POST', '/api/books/upload')
    xhr.withCredentials = true

    if (onProgress) {
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100))
        }
      })
    }

    xhr.addEventListener('load', () => {
      if (xhr.status === 401) {
        window.location.reload()
        return
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as Book)
        } catch {
          reject(new Error('Invalid JSON in upload response'))
        }
      } else {
        let message = `Upload failed (HTTP ${xhr.status})`
        try {
          const body = JSON.parse(xhr.responseText)
          if (body?.error) message = body.error
          else if (body?.message) message = body.message
        } catch {
          // keep default message
        }
        reject(new Error(message))
      }
    })

    xhr.addEventListener('error', () => {
      reject(new Error('Network error during upload'))
    })

    xhr.addEventListener('abort', () => {
      reject(new Error('Upload aborted'))
    })

    xhr.send(formData)
  })
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export interface UnmatchedSync {
  document: string
  device: string | null
  percentage: number | null
  timestamp: number | null
}

/** KOReader progress that matches no book in the library */
export function getUnmatchedSyncs(): Promise<UnmatchedSync[]> {
  return api<UnmatchedSync[]>('/api/kosync/unmatched')
}

/** Link a synced KOReader document to a library book */
export function linkSync(document: string, bookId: number): Promise<Book> {
  return api<Book>('/api/kosync/link', {
    method: 'POST',
    body: JSON.stringify({ document, book_id: bookId }),
  })
}

export function getSettings(): Promise<Settings> {
  return api<Settings>('/api/settings')
}

export function saveSettings(data: Partial<Settings>): Promise<Settings> {
  return api<Settings>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export function login(username: string, password: string): Promise<User> {
  return api<User>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function logout(): Promise<void> {
  return api<void>('/api/auth/logout', { method: 'POST' })
}

export function getAuthStatus(): Promise<AuthStatus> {
  return api<AuthStatus>('/api/auth/status')
}

// ─── User management ──────────────────────────────────────────────────────────

export function getUsers(): Promise<User[]> {
  return api<User[]>('/api/admin/users')
}

export function createUser(data: {
  username: string
  password: string
  role: string
}): Promise<User> {
  return api<User>('/api/admin/users', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function deleteUser(id: number): Promise<void> {
  return api<void>(`/api/admin/users/${id}`, { method: 'DELETE' })
}

export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return api<void>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  })
}

export function adminCreateTag(name: string): Promise<Tag> {
  return api<Tag>('/api/tags', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function adminDeleteTag(id: number): Promise<void> {
  return api<void>(`/api/tags/${id}`, { method: 'DELETE' })
}

// ─── Download ─────────────────────────────────────────────────────────────────

export function getDownloadUrl(bookId: number): string {
  return `/api/books/${bookId}/download`
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export function getStats(): Promise<Stats> {
  return api<Stats>('/api/stats')
}

// ─── Update check ─────────────────────────────────────────────────────────────

export function getUpdateInfo(): Promise<UpdateInfo> {
  return api<UpdateInfo>('/api/update-check')
}

// ─── Metadata sources ─────────────────────────────────────────────────────────

export interface MetadataSources {
  all: string[]
  priority: string[]
  disabled: string[]
  labels: Record<string, string>
}

export function getMetadataSources(): Promise<MetadataSources> {
  return api<MetadataSources>('/api/metadata/sources')
}

export function saveMetadataSources(data: { priority: string[]; disabled: string[] }): Promise<MetadataSources> {
  return api<MetadataSources>('/api/metadata/sources', {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

// ─── Bulk rename ──────────────────────────────────────────────────────────────

export interface BulkRenameResult {
  original: string
  new: string
  changed: boolean
  error?: string
}

export interface BulkRenameResponse {
  results: BulkRenameResult[]
  errors: { original: string; error: string }[]
}

export function bulkRename(apply: boolean): Promise<BulkRenameResponse> {
  return api<BulkRenameResponse>('/api/rename/bulk', {
    method: 'POST',
    body: JSON.stringify({ apply }),
  })
}

// ─── Logs ─────────────────────────────────────────────────────────────────────

export function getLogs(level: string): Promise<{ logs: string[] }> {
  return api<{ logs: string[] }>(`/api/logs?level=${encodeURIComponent(level)}`)
}

export function setLogLevel(level: string): Promise<void> {
  return api<void>('/api/logs/level', {
    method: 'PUT',
    body: JSON.stringify({ level }),
  })
}

// ─── Cover ────────────────────────────────────────────────────────────────────

export function setCoverFromUrl(bookId: number, url: string): Promise<Book> {
  return api<Book>(`/api/books/${bookId}/cover`, {
    method: 'POST',
    body: JSON.stringify({ url }),
  })
}

export function uploadCoverFile(bookId: number, file: File): Promise<Book> {
  const formData = new FormData()
  formData.append('file', file)
  return fetch(`/api/books/${bookId}/cover`, {
    method: 'POST', credentials: 'include', body: formData,
  }).then(async r => {
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      throw new Error((body as { error?: string }).error ?? `Upload failed (HTTP ${r.status})`)
    }
    return r.json().catch(() => { throw new Error('Invalid response from server') }) as Promise<Book>
  })
}

export function embedCover(bookId: number): Promise<{ success: boolean }> {
  return api<{ success: boolean }>(`/api/books/${bookId}/cover/embed`, { method: 'POST' })
}

// ─── Send test email ──────────────────────────────────────────────────────────

export function sendTestEmail(data: {
  smtp_host: string; smtp_port: string; smtp_user: string
  smtp_password: string; use_tls: boolean; sender_email: string; recipient: string
}): Promise<{ success: boolean; message?: string; error?: string }> {
  return api('/api/settings/test-smtp-send', { method: 'POST', body: JSON.stringify(data) })
}

// ─── Email addresses ──────────────────────────────────────────────────────────

export function getEmailAddresses(): Promise<EmailAddress[]> {
  return api<EmailAddress[]>('/api/email-addresses')
}

export function addEmailAddress(data: { email: string; label?: string; is_default?: boolean }): Promise<EmailAddress> {
  return api<EmailAddress>('/api/email-addresses', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateEmailAddress(id: number, data: Partial<Pick<EmailAddress, 'label' | 'email' | 'is_default'>>): Promise<EmailAddress> {
  return api<EmailAddress>(`/api/email-addresses/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

export function deleteEmailAddress(id: number): Promise<void> {
  return api<void>(`/api/email-addresses/${id}`, { method: 'DELETE' })
}

export function setDefaultEmailAddress(id: number): Promise<EmailAddress> {
  return api<EmailAddress>(`/api/email-addresses/${id}/set-default`, { method: 'POST' })
}

export function sendBook(bookId: number, recipient?: string): Promise<{ success: boolean; message: string }> {
  return api(`/api/books/${bookId}/send`, {
    method: 'POST',
    body: JSON.stringify(recipient ? { recipient } : {}),
  })
}

// ─── Default export (namespace object) ───────────────────────────────────────

export default {
  // Auth
  getAuthStatus,
  login,
  logout,
  changePassword,
  // Books
  getBooks,
  getBook,
  updateBook,
  deleteBook,
  bulkDeleteBooks,
  bulkAddTag,
  bulkRemoveTag,
  // Tags
  getTags,
  getBookTags,
  addBookTag,
  removeBookTag,
  // Cover
  getCoverUrl,
  // Library
  scanLibrary,
  // Metadata
  searchMeta,
  applyMeta,
  // Upload
  uploadFile,
  // Settings
  getSettings,
  saveSettings,
  // User management
  getUsers,
  createUser,
  deleteUser,
  // Series
  getSeries,
  // Tags admin
  adminCreateTag,
  adminDeleteTag,
  // Stats
  getStats,
  // Update check
  getUpdateInfo,
  // Download
  getDownloadUrl,
  // Metadata sources
  getMetadataSources,
  saveMetadataSources,
  // Bulk rename
  bulkRename,
  // Epub cleanup
  cleanupBook,
  bulkCleanupBooks,
  cleanupInBatches,
  // Logs
  getLogs,
  setLogLevel,
  // Cover extended
  setCoverFromUrl,
  uploadCoverFile,
  embedCover,
  // Send test email
  sendTestEmail,
  // Email addresses
  getEmailAddresses,
  addEmailAddress,
  updateEmailAddress,
  deleteEmailAddress,
  setDefaultEmailAddress,
  sendBook,
}
