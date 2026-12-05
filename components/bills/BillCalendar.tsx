'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { buildMonthGrid, summarizeByDay, type CalendarBill, type DayStatus } from '@/lib/bill-calendar'
import { plural } from '@/lib/format'

const WEEKDAYS = [
  { short: 'D', long: 'domingo' },
  { short: 'S', long: 'segunda' },
  { short: 'T', long: 'terça' },
  { short: 'Q', long: 'quarta' },
  { short: 'Q', long: 'quinta' },
  { short: 'S', long: 'sexta' },
  { short: 'S', long: 'sábado' },
]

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

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label="Calendário de vencimentos" className="flex flex-col gap-1">
        <div aria-hidden="true" className="grid grid-cols-7">
          {WEEKDAYS.map((weekday) => (
            <span
              key={weekday.long}
              className="text-center text-[11px] font-semibold text-slate-500"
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
              const label = summary
                ? `Dia ${dayNumber}: ${plural(summary.count, 'conta', 'contas')}, ${STATUS_LABEL[summary.status]}`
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
                    className={`relative flex h-11 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-sm tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-emerald-500 font-bold text-slate-950'
                        : isToday
                          ? 'border border-emerald-500/60 font-bold text-white'
                          : summary
                            ? 'font-semibold text-slate-100 hover:bg-slate-800/60'
                            : 'text-slate-500 hover:bg-slate-800/40'
                    }`}
                  >
                    <span className="leading-none">{dayNumber}</span>
                    <span className="flex h-1.5 items-center gap-0.5" aria-hidden="true">
                      {summary && (
                        <>
                          <span
                            className={`size-1.5 rounded-full ${isSelected ? 'bg-slate-950' : DOT_CLASS[summary.status]}`}
                          />
                          {summary.count > 1 && (
                            <span
                              className={`text-[9px] leading-none font-bold ${isSelected ? 'text-slate-950' : 'text-slate-300'}`}
                            >
                              {summary.count}
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  </motion.button>
                </span>
              )
            })}
          </div>
        ))}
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
