import type { ComponentType, ReactNode } from 'react'
import { cn } from '@/lib/utils'

const TONES = {
  emerald: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  sky: 'border-sky-500/20 bg-sky-500/10 text-sky-400',
  amber: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  violet: 'border-violet-500/20 bg-violet-500/10 text-violet-400',
  slate: 'border-slate-700/60 bg-slate-800/60 text-slate-300',
} as const

/** Cabeçalho comum das abas: ícone, título, subtítulo opcional e uma ação à direita. */
export function PageHeader({
  icon: Icon,
  title,
  subtitle,
  action,
  tone = 'emerald',
  className,
}: {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: 'true' }>
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  tone?: keyof typeof TONES
  className?: string
}) {
  return (
    <header className={cn('flex min-h-11 items-center justify-between gap-2', className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <div className={cn('flex size-10 shrink-0 items-center justify-center rounded-2xl border', TONES[tone])}>
          <Icon className="size-5 stroke-[2.2]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xl leading-tight font-bold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="truncate text-xs text-slate-400">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  )
}
