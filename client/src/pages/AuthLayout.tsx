import { ReactNode } from 'react'
import { BrandMark } from '../components/Sidebar'
import { Cover } from '../components/ui'

const SHOWCASE = [
  { title: 'The Quiet Atlas', author: 'M. Ellery' },
  { title: 'Salt & Lantern', author: 'R. Okafor' },
  { title: 'A House of Small Hours', author: 'J. Varga' },
  { title: 'Northbound', author: 'T. Lindqvist' },
  { title: 'Paper Orchards', author: 'S. Amari' },
]

export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-panel">
      <div className="flex flex-1 flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="text-[17px] font-semibold tracking-tight text-ink">Bookie</span>
        </div>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm">
            <h1 className="font-serif text-4xl font-medium tracking-tight text-ink">{title}</h1>
            <p className="mt-2 text-[15px] text-ink-muted">{subtitle}</p>
            <div className="mt-8">{children}</div>
          </div>
        </div>

        <p className="text-xs text-ink-faint">Your self-hosted ebook library</p>
      </div>

      {/* Showcase panel on wide screens */}
      <div className="relative hidden flex-1 overflow-hidden bg-zinc-950 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_30%,rgb(124_106_248/0.35),transparent),radial-gradient(50%_40%_at_20%_80%,rgb(56_189_248/0.18),transparent)]" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative h-[340px] w-[520px]">
            {SHOWCASE.map((b, i) => {
              const offset = i - 2
              return (
                <div
                  key={b.title}
                  className="absolute top-1/2 left-1/2 w-44"
                  style={{
                    transform: `translate(-50%, -50%) translateX(${offset * 92}px) translateY(${Math.abs(offset) * 18}px) rotate(${offset * 6}deg)`,
                    zIndex: 10 - Math.abs(offset),
                  }}
                >
                  <Cover title={b.title} author={b.author} size="md" rounded="rounded-lg" className="aspect-[2/3] w-full shadow-[0_30px_60px_-15px_rgb(0_0_0/0.7)]" />
                </div>
              )
            })}
          </div>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-12">
          <p className="max-w-md font-serif text-3xl leading-tight text-white">Every book you own, organized and ready for any reader.</p>
          <p className="mt-3 text-sm text-white/60">Metadata, covers, OPDS, KOReader sync and send-to-device.</p>
        </div>
      </div>
    </div>
  )
}
