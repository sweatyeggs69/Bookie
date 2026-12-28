// ─── In-app navigation through the URL hash ──────────────────────────────────
//
// Views and the open book live in the URL hash so the back button and a
// refresh work. Changing the hash with history.pushState/replaceState instead
// of assigning location.hash or calling location.replace() keeps every change
// inside the current page: when Bookie runs as an installed app on iPhone,
// those location changes reloaded the whole app, which blanked the screen on
// every view change.

function urlFor(hash: string): string {
  return window.location.pathname + window.location.search + (hash ? `#${hash}` : '')
}

/** Set the hash (without the '#'), or clear it with ''. */
export function setHash(hash: string, { replace = false }: { replace?: boolean } = {}) {
  const url = urlFor(hash)
  const current = window.location.pathname + window.location.search + window.location.hash
  if (url === current) return
  if (replace) history.replaceState(null, '', url)
  else history.pushState(null, '', url)
  // pushState and replaceState don't fire hashchange, so tell listeners
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Run cb whenever the hash changes, including on back and forward. */
export function onHashChange(cb: () => void): () => void {
  window.addEventListener('hashchange', cb)
  window.addEventListener('popstate', cb)
  return () => {
    window.removeEventListener('hashchange', cb)
    window.removeEventListener('popstate', cb)
  }
}
