// ─── Book ────────────────────────────────────────────────────────────────────

export interface Book {
  id: number
  filename: string
  file_format: string
  file_size: number

  // Bibliographic metadata
  title: string | null
  author: string | null
  isbn: string | null
  isbn13: string | null
  publisher: string | null
  published_date: string | null
  language: string | null
  page_count: number | null

  // User metadata
  rating: number | null

  // External IDs
  goodreads_id: string | null

  // Cover
  cover_filename: string | null

  // Series
  series: string | null
  series_order: number | null

  // True while an EPUB cleanup is rewriting the file; the book can't be edited meanwhile
  cleaning?: boolean

  // Timestamps
  date_added: string
  date_modified: string

  // Tags
  tags: string[]

  // Latest position synced from KOReader
  progress: ReadingProgress | null
  // Each device syncing this book, newest first
  devices: ReadingProgress[]
}

export interface ReadingProgress {
  percentage: number | null
  device: string | null
  timestamp: number | null // Unix seconds
}

// ─── Tag ─────────────────────────────────────────────────────────────────────

export interface Tag {
  id: number
  name: string
  book_count: number
}

// ─── User ────────────────────────────────────────────────────────────────────

export interface User {
  id: number
  username: string
  role: 'admin' | 'user'
}

// ─── Paginated books response ────────────────────────────────────────────────

export interface BooksResponse {
  books: Book[]
  total: number
  pages: number
  page: number
}

// ─── Filters ─────────────────────────────────────────────────────────────────

export type SortField =
  | 'title'
  | 'author'
  | 'series'
  | 'date_added'
  | 'date_modified'
  | 'published_date'
  | 'rating'
  | 'file_size'
  | 'page_count'

export interface Filters {
  q: string
  format: string
  tag: string
  author: string
  series: string
  sort: SortField
  order: 'asc' | 'desc'
}

// ─── Settings ────────────────────────────────────────────────────────────────

export interface Settings {
  library_name: string
  theme: string
  library_path: string
  cover_path: string
  books_per_page: number
  allow_registration: boolean
  scan_on_startup: boolean
  default_sort: SortField
  default_order: 'asc' | 'desc'
  [key: string]: unknown
}

// ─── Metadata search result ───────────────────────────────────────────────────

export interface MetaResult {
  title: string | null
  author: string | null
  published_date: string | null
  isbn: string | null
  isbn13: string | null
  publisher: string | null
  cover_url: string | null
  source: string
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export interface AuthStatus {
  authenticated: boolean
  username: string | null
  first_run: boolean
}

// ─── Upload progress callback ─────────────────────────────────────────────────

export type UploadProgressCallback = (percent: number) => void

// ─── Email address ────────────────────────────────────────────────────────────

export interface EmailAddress {
  id: number
  label: string
  email: string
  is_default: boolean
}

// ─── Library stats ────────────────────────────────────────────────────────────

export interface Stats {
  total_books: number
  formats: Record<string, number>
  total_size_bytes: number
}

// ─── Update check ─────────────────────────────────────────────────────────────

export interface UpdateInfo {
  update_available: boolean
  current_build?: string
  latest_build?: string
  reason?: string
}
