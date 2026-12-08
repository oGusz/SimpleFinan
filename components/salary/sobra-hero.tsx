'use client'

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

import { AnimatedNumber } from '@/components/ui/motion'
import { formatBRL } from '@/lib/format'
import { buildSobraView, type SobraView } from '@/lib/sobra'
import type { SalaryPlan } from '@/lib/salary-plan'
import { cn } from '@/lib/utils'

const whole = (value: number) => formatBRL(value).replace(/,00$/, '')

/** Broto da marca: cresce com a sobra; com o mês no vermelho, as folhas caem e ficam Coral. */
export function Sprout({ growth, wilted, className }: { growth: number; wilted: boolean; className?: string }) {
  const stem = wilted ? 34 : 46 + 40 * growth
  const leaf = wilted ? '#FF6F59' : '#3DDC97'
  const tilt = wilted ? 62 : 0
  const top = 140 - stem
  return (
    <svg viewBox="10 0 180 220" className={cn('h-32 w-24 shrink-0', className)} aria-hidden="true">
      <ellipse cx="100" cy="214" rx="64" ry="6" fill="#000" opacity="0.3" />
      <path d={`M100 150V${top}`} stroke={leaf} strokeWidth="12" strokeLinecap="round" />
      <g transform={`translate(100 ${top + 22}) rotate(${-tilt}) scale(1.2)`}>
        <path d="M0 0C-26 0 -44 -14 -50 -40C-22 -42 -2 -26 0 0Z" fill={leaf} />
      </g>
      <g transform={`translate(100 ${top + 6}) rotate(${tilt}) scale(1.2)`}>
        <path d="M0 0C24 -2 44 -18 50 -44C22 -44 2 -26 0 0Z" fill={leaf} />
      </g>
      <circle cx="100" cy="174" r="38" fill="#FFC857" />
      <circle cx="100" cy="174" r="26" fill="none" stroke="#E0A32E" strokeWidth="6" />
    </svg>
  )
}

const PART_COLOR: Record<SobraView['parts'][number]['key'], string> = {
  fixed: 'bg-slate-500',
  variable: 'bg-slate-400',
  surplus: 'bg-amber-300',
}

/**
 * O número do mês no início: quanto sobra (ou falta) no fim do mês, pelo planejamento do salário.
 * Só a sobra aparece; a barra mostra a proporção de contas e dia a dia, sem valores, que ficam em /salario.
 */
export function SobraHero({ plan, today }: { plan: SalaryPlan; today: string }) {
  const view = buildSobraView({
    income: plan.income,
    fixed: plan.spending.fixed,
    variable: plan.expectedVariable,
    surplus: plan.projectedSurplus,
    today,
  })
  const short = view.tone === 'short'

  return (
    <Link
      href="/salario"
      className="group relative block overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#26302B] to-[#1F2824] p-5 shadow-lg shadow-black/30"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 pt-1">
          <p className="flex items-center gap-1 text-sm font-medium text-slate-300">
            {view.label}
            <ChevronRight className="size-4 text-slate-500 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </p>
          <p
            className={cn(
              'mt-1 font-display text-5xl font-bold tracking-tight tabular-nums [overflow-wrap:anywhere]',
              short ? 'text-[#FF8A78]' : 'text-amber-300',
            )}
          >
            <AnimatedNumber value={view.amount} format={whole} />
          </p>
          <p className="mt-2 text-sm leading-snug text-slate-300">{view.message}</p>
        </div>
        <Sprout growth={view.growth} wilted={short} className="-mr-1" />
      </div>

      {view.parts.length > 0 && (
        <>
          <div className="mt-4 flex h-3 w-full gap-1 overflow-hidden rounded-full" aria-hidden="true">
            {view.parts.map((part) => (
              <span
                key={part.key}
                className={cn('h-full rounded-full', PART_COLOR[part.key])}
                style={{ width: `${part.share * 100}%` }}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
            {view.parts.map((part) => (
              <li key={part.key} className="flex items-center gap-1.5">
                <span className={cn('size-2 rounded-full', PART_COLOR[part.key])} aria-hidden="true" />
                {part.label}
                <span className="sr-only">: {Math.round(part.share * 100)}% do salário</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Link>
  )
}
