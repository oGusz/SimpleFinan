'use client'

import { useId } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { SPRING } from '@/components/ui/motion'

export interface SegmentedOption<T extends string> {
  id: T
  label: string
  /** Mostrado ao lado do rótulo, menor, e some em telas muito estreitas. */
  count?: number
}

/** Seletor de abas com uma pílula que desliza até a opção ativa. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  // Um id por instância: duas barras na mesma tela não podem disputar a mesma pílula.
  const pillId = useId()
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('grid rounded-xl border border-slate-800/80 bg-slate-950 p-1 text-xs font-semibold', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.id === value
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              'relative flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-1 transition-colors',
              active ? 'text-white' : 'text-slate-400 hover:text-slate-200',
            )}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                transition={SPRING}
                className="absolute inset-0 rounded-lg bg-slate-800 shadow-sm"
                aria-hidden="true"
              />
            )}
            <span className="relative truncate">{option.label}</span>
            {option.count !== undefined && (
              <span
                className={cn(
                  'relative hidden rounded-full px-1.5 py-px font-mono text-[10px] leading-4 min-[360px]:inline',
                  active ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800/80 text-slate-400',
                )}
              >
                {option.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
