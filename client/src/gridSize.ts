import { useSyncExternalStore } from 'react'

// The grid size slider sets a target card width in pixels. Phones get their
// own, smaller sizes and their own saved value, so a size picked on a laptop
// doesn't leave a phone with one giant card per row.

// The slider snaps to three sizes: small, medium and large
export const DESKTOP_STEPS = [110, 160, 230] as const
export const PHONE_STEPS = [80, 96, 150] as const // 4, 3 and 2 columns on a typical phone

export const DEFAULT_DESKTOP_SIZE = DESKTOP_STEPS[1]
export const DEFAULT_PHONE_SIZE = PHONE_STEPS[1]

/** Index of the step closest to *size*, so older saved widths still map to one */
export function nearestStep(size: number, steps: readonly number[]): number {
  let best = 0
  steps.forEach((s, i) => { if (Math.abs(s - size) < Math.abs(steps[best] - size)) best = i })
  return best
}

/** Snap a saved width to the nearest of the three sizes */
export function snapSize(size: number, steps: readonly number[]): number {
  return steps[nearestStep(size, steps)]
}

const PHONE_QUERY = '(max-width: 639px)'

function subscribe(cb: () => void) {
  const mq = window.matchMedia(PHONE_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE_QUERY).matches)
}
