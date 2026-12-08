'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { BrandLogo, iconForKey } from '@/components/bills/BillIcon'
import { buildMonthGrid, heatByDay, summarizeByDay, type CalendarBill, type DayStatus, type HeatLevel } from '@/lib/bill-calendar'
import { formatBRL, plural } from '@/lib/format'

const WEEKDAYS = [
  { short: 'D', long: 'domingo' },
  { short: 'S', long: 'segunda' },
  { short: 'T', long: 'terça' },
  { short: 'Q', long: 'quarta' },
  { short: 'Q', long: 'quinta' },
  { short: 'S', long: 'sexta' },
  { short: 'S', long: 'sábado' },
]

const ICON_CLASS: Record<DayStatus, string> = {
  overdue: 'text-rose-400',
  attention: 'text-amber-400',
  upcoming: 'text-slate-300',
  paid: 'text-emerald-400',
}

// No logo, a situação do dia vira um anel em volta da imagem.
const RING_CLASS: Record<DayStatus, string> = {
  overdue: 'ring-rose-400',
  attention: 'ring-amber-400',
  upcoming: 'ring-slate-500',
  paid: 'ring-emerald-400',
}

const DOT_CLASS: Record<DayStatus, string> = {
  overdue: 'bg-rose-400',
  attention: 'bg-amber-400',
  upcoming: 'bg-slate-400',
  paid: 'bg-emerald-400',
}

const STATUS_LABEL: Record<DayStatus, string> = {
  overdue: 'com atraso',
  attention: 'pede atenção',
  upcoming: 'a vencer',
  paid: 'tudo pago',
}

// Termômetro: o fundo do dia esquenta no tom Moeda conforme o peso das contas.
const HEAT_CLASS: Record<HeatLevel, string> = {
  0: '',
  1: 'bg-[#FFC857]/[0.10]',
  2: 'bg-[#FFC857]/[0.24]',
  3: 'bg-[#FFC857]/[0.42]',
}

const HEAT_LABEL: Record<HeatLevel, string> = {
  0: '',
  1: 'dia leve',
  2: 'dia médio',
  3: 'dia pesado',
}

const LEGEND: DayStatus[] = ['paid', 'upcoming', 'attention', 'overdue']
const LEGEND_LABEL: Record<DayStatus, string> = {
  paid: 'Pago',
  upcoming: 'A vencer',
  attention: 'Hoje / conferir',
  overdue: 'Atrasado',
}

interface BillCalendarProps {
  year: number
  /** De 1 a 12. */
  month: number
  bills: CalendarBill[]
  today: string
  selectedDay: string | null
  onSelectDay: (day: string | null) => void
}

export function BillCalendar({ year, month, bills, today, selectedDay, onSelectDay }: BillCalendarProps) {
  const weeks = useMemo(() => buildMonthGrid(year, month), [year, month])
  const days = useMemo(() => summarizeByDay(bills, today), [bills, today])
  const heat = useMemo(() => heatByDay(days), [days])

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Calendário de vencimentos" className="flex flex-col gap-1">
        <div aria-hidden="true" className="grid grid-cols-7">
          {WEEKDAYS.map((weekday) => (
            <span
              key={weekday.long}
              className="text-center text-[11px] font-semibold text-slate-400"
            >
              {weekday.short}
            </span>
          ))}
        </div>

        {weeks.map((week) => (
          <div key={week.find(Boolean)} className="grid grid-cols-7 gap-1">
            {week.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} aria-hidden="true" />

              const summary = days.get(day)
              const isToday = day === today
              const isSelected = day === selectedDay
              const dayNumber = Number(day.slice(8, 10))
              const heatLevel = heat.get(day) ?? 0
              const Icon = summary ? iconForKey(summary.icon) : null
              // Sem logo, o ícone vai num círculo do mesmo tamanho, com o anel da situação do dia.
              const genericIcon =
                summary && Icon ? (
                  <span
                    className={`flex size-[18px] items-center justify-center rounded-full ring-[1.5px] ${
                      isSelected ? 'bg-on-accent/15 ring-on-accent' : `bg-slate-800 ${RING_CLASS[summary.status]}`
                    }`}
                  >
                    <Icon
                      className={`size-[11px] ${isSelected ? 'text-on-accent' : ICON_CLASS[summary.status]}`}
                      strokeWidth={2.5}
                    />
                  </span>
                ) : null
              const label = summary
                ? `Dia ${dayNumber}: ${plural(summary.count, 'conta', 'contas')}, ${formatBRL(summary.total)}, ${HEAT_LABEL[heatLevel]}, ${STATUS_LABEL[summary.status]}`
                : `Dia ${dayNumber}: sem contas`

              return (
                <span key={day}>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => onSelectDay(isSelected ? null : day)}
                    aria-label={label}
                    aria-pressed={isSelected}
                    aria-current={isToday ? 'date' : undefined}
                    className={`relative flex h-12 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-sm tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-emerald-500 font-bold text-on-accent'
                        : isToday
                          ? `border border-emerald-500/60 font-bold text-white ${HEAT_CLASS[heatLevel]}`
                          : summary
                            ? `font-semibold text-slate-100 hover:brightness-125 ${HEAT_CLASS[heatLevel]}`
                            : 'text-slate-400 hover:bg-slate-800/40'
                    }`}
                  >
                    <span className={`leading-none ${summary ? 'text-[11px]' : ''}`}>{dayNumber}</span>
                    {summary && genericIcon && (
                      <span className="flex h-[18px] items-center gap-0.5" aria-hidden="true">
                        {summary.brand ? (
                          <BrandLogo
                            domain={summary.brand}
                            className={`size-[18px] rounded-full ring-[1.5px] ${isSelected ? 'ring-on-accent' : RING_CLASS[summary.status]}`}
                            fallback={genericIcon}
                          />
                        ) : (
                          genericIcon
                        )}
                        {summary.count > 1 && (
                          <span
                            className={`text-[9px] leading-none font-bold ${isSelected ? 'text-on-accent' : 'text-slate-300'}`}
                          >
                            +{summary.count - 1}
                          </span>
                        )}
                      </span>
                    )}
                  </motion.button>
                </span>
              )
            })}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400" aria-hidden="true">
        <span>Dia leve</span>
        {([1, 2, 3] as const).map((level) => (
          <span key={level} className={`h-2.5 w-5 rounded-[4px] ring-1 ring-slate-700/60 ${HEAT_CLASS[level]}`} />
        ))}
        <span>Dia pesado</span>
      </div>

      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400" aria-label="Legenda">
        {LEGEND.map((status) => (
          <li key={status} className="flex items-center gap-1">
            <span className={`size-1.5 rounded-full ${DOT_CLASS[status]}`} aria-hidden="true" />
            {LEGEND_LABEL[status]}
          </li>
        ))}
      </ul>
    </div>
  )
}
