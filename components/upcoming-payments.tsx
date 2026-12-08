'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle, CalendarCheck, CalendarDays, Check, CircleHelp, Clock, List } from 'lucide-react'
import { toggleBillStatus, type Bill } from '@/app/actions/finance'
import { BillCalendar } from '@/components/bills/BillCalendar'
import { BillIcon } from '@/components/bills/BillIcon'
import { EditBillModal } from '@/components/bills/EditBillModal'
import { useQuickAdd } from '@/components/quick-add-provider'
import { EmptyState } from '@/components/ui/empty-state'
import { CelebrationBurst, tapFeedback } from '@/components/ui/motion'
import { useToast } from '@/components/ui/toast'
import { addDays, isOverdueCapable, isSettledBill, todayInBrazil } from '@/lib/finance-insights'
import { formatBRL, formatDate, plural } from '@/lib/format'
import { refreshGamification } from '@/components/gamification-data'
import { isoDay } from '@/lib/bill-calendar'
import { safeGet, safeSet } from '@/lib/safe-storage'

const TOGGLE_ERROR = 'Não foi possível atualizar. Tente de novo.'
const SKELETON_ROWS = [0, 1, 2]
const VIEW_KEY = 'simplefinan:bills-view'

type BillsView = 'list' | 'calendar'

interface UpcomingPaymentsProps {
  bills: Bill[]
  onStatusChange?: () => void
  /** Chamado antes de salvar, para o resumo mudar junto com a lista. */
  onOptimisticStatus?: (billId: string, paid: boolean) => void
  loading?: boolean
  limit?: number
  title?: string
  headerSlot?: ReactNode
  /** Mês mostrado (1 a 12). Com ele, dá para trocar a lista pelo calendário. */
  calendarMonth?: { year: number; month: number }
}

const billName = (bill: Bill) => bill.title || 'Conta'
const dueDateOf = (bill: Bill) => (bill.due_date ? bill.due_date.slice(0, 10) : '')

function getDueBadge(bill: Bill, today: string) {
  if (isSettledBill(bill.status) || bill.status === 'unconfirmed') return null
  const dueDate = dueDateOf(bill)
  if (!dueDate) return null

  if (dueDate < today) {
    if (!isOverdueCapable(bill)) return null
    return { label: 'Atrasado', className: 'bg-rose-500/10 text-rose-400 border-rose-500/20', icon: AlertCircle }
  }
  if (dueDate === today) {
    return { label: 'Vence hoje', className: 'bg-amber-500/10 text-amber-400 border-amber-500/20', icon: Clock }
  }
  if (dueDate === addDays(today, 1)) {
    return { label: 'Vence amanhã', className: 'bg-sky-500/10 text-sky-400 border-sky-500/20', icon: Clock }
  }
  return null
}

function headerBadge(bills: Bill[]) {
  if (bills.length === 0) return null
  const unconfirmed = bills.filter((bill) => bill.status === 'unconfirmed').length
  const open = bills.filter((bill) => !isSettledBill(bill.status)).length - unconfirmed
  if (open === 0 && unconfirmed === 0) return 'Tudo pago'
  const parts = []
  if (open > 0) parts.push(plural(open, 'pendente', 'pendentes'))
  if (unconfirmed > 0) parts.push(`${unconfirmed} a confirmar`)
  return parts.join(' · ')
}

function StatusLine({ bill }: { bill: Bill }) {
  if (bill.status === 'unconfirmed') {
    return (
      <span className="block text-xs text-amber-300">Venceu, pagamento não confirmado. Confira no banco</span>
    )
  }
  if (bill.status === 'partial' && bill.paid_amount != null) {
    return <span className="block text-xs text-amber-300">Pago parcialmente: {formatBRL(bill.paid_amount)}</span>
  }
  return null
}

/** Fatura vem do banco: o status só é mostrado, nunca alternado aqui. */
function ReadOnlyMark({ bill }: { bill: Bill }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center" aria-hidden="true">
      {isSettledBill(bill.status) ? (
        <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
          <Check className="size-3.5 stroke-[3]" />
        </span>
      ) : bill.status === 'unconfirmed' ? (
        <CircleHelp className="size-6 text-amber-300" />
      ) : (
        <span className="size-6 rounded-full border-2 border-slate-700" />
      )}
    </span>
  )
}

export function UpcomingPayments({
  bills,
  onStatusChange,
  onOptimisticStatus,
  loading = false,
  limit,
  title = 'Contas do mês',
  headerSlot,
  calendarMonth,
}: UpcomingPaymentsProps) {
  const { toast } = useToast()
  const { open: openQuickAdd } = useQuickAdd()

  const [overrides, setOverrides] = useState<Record<string, Bill['status']>>({})
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState<{ bill: Bill; open: boolean; key: number } | null>(null)
  const inFlight = useRef(new Set<string>())
  const [view, setView] = useState<BillsView>('list')
  // Dia tocado no calendário, ou 'other' para as atrasadas de outros meses.
  const [selection, setSelection] = useState<string | null>(null)
  // Conta recém-paga: dispara o confete pequeno em volta do círculo dela.
  const [celebration, setCelebration] = useState<{ billId: string; key: number } | null>(null)

  // Lido depois da montagem: no servidor não há armazenamento e a tela sairia diferente.
  const canShowCalendar = Boolean(calendarMonth)
  useEffect(() => {
    if (canShowCalendar && safeGet(VIEW_KEY) === 'calendar') setView('calendar')
  }, [canShowCalendar])

  const changeView = (next: BillsView) => {
    setView(next)
    setSelection(null)
    safeSet(VIEW_KEY, next)
  }

  // O status otimista só sai quando a lista confirma: antes disso, a linha voltaria ao valor antigo.
  useEffect(() => {
    setOverrides((current) => {
      const next: Record<string, Bill['status']> = {}
      let changed = false
      for (const [id, status] of Object.entries(current)) {
        const bill = bills.find((item) => item.id === id)
        if (bill && bill.status !== status) next[id] = status
        else changed = true
      }
      return changed ? next : current
    })
  }, [bills])

  const displayed = useMemo(() => {
    const withOverrides = bills.map((bill) => (overrides[bill.id] ? { ...bill, status: overrides[bill.id] } : bill))
    return withOverrides.sort((a, b) => {
      const settledOrder = Number(isSettledBill(a.status)) - Number(isSettledBill(b.status))
      return settledOrder || dueDateOf(a).localeCompare(dueDateOf(b))
    })
  }, [bills, overrides])

  const clearOverride = (id: string) => {
    setOverrides((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  const setPaid = async (bill: Bill, paid: boolean) => {
    if (inFlight.current.has(bill.id)) return
    inFlight.current.add(bill.id)
    setOverrides((current) => ({ ...current, [bill.id]: paid ? 'paid' : 'pending' }))
    onOptimisticStatus?.(bill.id, paid)
    // Conta se esta era a última em aberto do mês antes de mudar, para comemorar diferente.
    const wasLastOpen =
      paid &&
      displayed.filter((item) => item.id !== bill.id && !item.read_only && !isSettledBill(item.status)).length === 0
    if (paid) {
      tapFeedback()
      setCelebration((current) => ({ billId: bill.id, key: (current?.key ?? 0) + 1 }))
    }

    let saved = false
    try {
      saved = (await toggleBillStatus(bill.id, paid)).success
    } catch {
      saved = false
    }
    inFlight.current.delete(bill.id)

    if (!saved) {
      clearOverride(bill.id)
      toast({ message: TOGGLE_ERROR, kind: 'error' })
      // O resumo já mudou de forma otimista: volta na hora, mesmo que a nova leitura também falhe.
      onOptimisticStatus?.(bill.id, !paid)
      onStatusChange?.()
      return
    }

    toast(
      paid
        ? {
            message: wasLastOpen ? 'Tudo pago por aqui! 🎉' : 'Paga! Uma a menos no mês 🌱',
            kind: 'success',
            action: { label: 'Desfazer', onClick: () => void setPaid(bill, false) },
          }
        : { message: 'Marcada como pendente', kind: 'info' },
    )
    if (paid) refreshGamification()
    onStatusChange?.()
  }

  const openEdit = (bill: Bill) => {
    // A chave nova recria o formulário com os dados atuais da conta.
    setEditing((current) => ({ bill, open: true, key: (current?.key ?? 0) + 1 }))
  }

  const badge = loading ? null : headerBadge(displayed)
  const today = todayInBrazil()

  const showCalendar = Boolean(calendarMonth) && view === 'calendar'
  const monthPrefix = calendarMonth ? isoDay(calendarMonth.year, calendarMonth.month, 1).slice(0, 8) : ''
  const monthBills = showCalendar ? displayed.filter((bill) => dueDateOf(bill).startsWith(monthPrefix)) : displayed
  const otherMonthsOpen = showCalendar
    ? displayed.filter((bill) => !dueDateOf(bill).startsWith(monthPrefix) && !isSettledBill(bill.status))
    : []
  // Ao trocar de mês, o dia tocado no mês anterior deixa de valer.
  const activeSelection =
    selection === 'other' ? (otherMonthsOpen.length > 0 ? 'other' : null) : selection?.startsWith(monthPrefix) ? selection : null

  let rows = displayed
  let listCaption: string | null = null
  if (showCalendar) {
    if (activeSelection === 'other') {
      rows = otherMonthsOpen
      listCaption = 'Atrasadas de outros meses'
    } else if (activeSelection) {
      rows = monthBills.filter((bill) => dueDateOf(bill) === activeSelection)
      listCaption = `Dia ${formatDate(activeSelection)}`
    } else {
      rows = monthBills.filter((bill) => !isSettledBill(bill.status))
      listCaption = rows.length > 0 ? 'Próximas a pagar' : null
    }
  }
  // Um dia escolhido mostra tudo daquele dia; o resto segue o limite da lista.
  const useLimit = Boolean(limit) && !(showCalendar && activeSelection)
  const visible = useLimit && !expanded ? rows.slice(0, limit) : rows
  const hasMore = useLimit && rows.length > (limit as number)
  const emptyCaption = !showCalendar
    ? null
    : activeSelection
      ? 'Dia livre de contas 🌿'
      : monthBills.length > 0
        ? 'Tudo pago neste mês 🎉'
        : 'Mês sem contas por aqui.'

  return (
    <>
      <div className="flex w-full flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarCheck className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <h3 className="truncate text-sm font-bold tracking-tight text-white">{title}</h3>
          </div>
          {badge && (
            <span className="shrink-0 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-slate-300">
              {badge}
            </span>
          )}
        </div>

        {headerSlot}

        {calendarMonth && !loading && displayed.length > 0 && (
          <div
            role="group"
            aria-label="Modo de exibição"
            className="grid grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950/40 p-1"
          >
            {(
              [
                { value: 'list', label: 'Lista', icon: List },
                { value: 'calendar', label: 'Calendário', icon: CalendarDays },
              ] as const
            ).map((option) => {
              const active = view === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => changeView(option.value)}
                  aria-pressed={active}
                  className={`relative flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="bills-view-pill"
                      className="absolute inset-0 rounded-lg bg-slate-800"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
                  <option.icon className="relative size-4" aria-hidden="true" />
                  <span className="relative">{option.label}</span>
                </button>
              )
            })}
          </div>
        )}

        {loading ? (
          <div role="status" aria-label="Carregando contas" className="flex flex-col gap-2">
            {SKELETON_ROWS.map((row) => (
              <div key={row} className="flex h-14 animate-pulse items-center gap-3">
                <div className="ml-2.5 size-6 shrink-0 rounded-full bg-slate-800" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className="h-3 w-2/5 rounded bg-slate-800" />
                  <div className="h-3 w-1/4 rounded bg-slate-800/70" />
                </div>
                <div className="h-3 w-16 rounded bg-slate-800" />
              </div>
            ))}
          </div>
        ) : displayed.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title="Tudo em dia por aqui 🌱"
            description="Cadastre suas contas e o app avisa antes de cada vencimento."
            actionLabel="Cadastrar conta"
            onAction={() => openQuickAdd('bill')}
          />
        ) : (
          <>
            {showCalendar && calendarMonth && (
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
                {otherMonthsOpen.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelection(activeSelection === 'other' ? null : 'other')}
                    aria-pressed={activeSelection === 'other'}
                    className={`mb-2 flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition-colors ${
                      activeSelection === 'other'
                        ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15'
                    }`}
                  >
                    <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                    {plural(otherMonthsOpen.length, 'atrasada', 'atrasadas')} de outros meses
                  </button>
                )}
                <BillCalendar
                  year={calendarMonth.year}
                  month={calendarMonth.month}
                  bills={monthBills}
                  today={today}
                  selectedDay={activeSelection === 'other' ? null : activeSelection}
                  onSelectDay={setSelection}
                />
              </motion.div>
            )}
            {listCaption && (
              <p className="-mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{listCaption}</p>
            )}
            {visible.length === 0 && emptyCaption && <p className="py-2 text-center text-sm text-slate-400">{emptyCaption}</p>}
            <ul className="flex flex-col divide-y divide-slate-800/70">
              <AnimatePresence initial={false}>
                {visible.map((bill) => {
                  const isPaid = isSettledBill(bill.status)
                  const dueBadge = getDueBadge(bill, today)
                  const name = billName(bill)

                  const details = (
                    <>
                      <span
                        className={`flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full ${
                          isPaid ? 'bg-slate-800/40 text-slate-400' : 'bg-slate-800/80 text-slate-200'
                        }`}
                      >
                        <BillIcon
                          bill={bill}
                          className="size-4.5"
                          logoClassName={`size-10 rounded-full ${isPaid ? 'opacity-50 grayscale' : ''}`}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            className={`min-w-0 truncate text-sm font-semibold ${
                              isPaid ? 'text-slate-400 line-through' : 'text-white'
                            }`}
                          >
                            {name}
                          </span>
                          {dueBadge && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${dueBadge.className}`}
                            >
                              <dueBadge.icon className="size-3" aria-hidden="true" />
                              {dueBadge.label}
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-slate-400">
                          {bill.read_only ? 'Fatura do banco · ' : ''}Vencimento: {formatDate(dueDateOf(bill))}
                          {isPaid && <span className="sr-only"> Paga.</span>}
                        </span>
                        <StatusLine bill={bill} />
                      </span>
                      <span
                        className={`shrink-0 text-sm font-bold tabular-nums ${
                          isPaid ? 'text-slate-400 line-through' : 'text-slate-200'
                        }`}
                      >
                        {formatBRL(Number(bill.amount) || 0)}
                      </span>
                    </>
                  )

                  return (
                    <motion.li
                      key={bill.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-1 py-1.5"
                    >
                      {bill.read_only ? (
                        <>
                          <ReadOnlyMark bill={bill} />
                          <div className="flex min-h-11 min-w-0 flex-1 items-center gap-3 pr-1">{details}</div>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void setPaid(bill, !isPaid)}
                            aria-label={isPaid ? `Marcar ${name} como pendente` : `Marcar ${name} como paga`}
                            className="group relative flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
                          >
                            {celebration?.billId === bill.id && isPaid && (
                              <CelebrationBurst trigger={celebration.key} scale={0.6} />
                            )}
                            <motion.span
                              animate={{ scale: isPaid ? [0.6, 1.18, 1] : 1 }}
                              transition={{ duration: 0.35, ease: 'easeOut' }}
                              className={`flex size-6 items-center justify-center rounded-full transition-colors group-active:scale-90 ${
                                isPaid
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'border-2 border-slate-600 group-hover:border-emerald-500'
                              }`}
                            >
                              {isPaid && <Check className="size-3.5 stroke-[3]" aria-hidden="true" />}
                            </motion.span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(bill)}
                            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg pr-1 text-left transition-colors hover:bg-slate-800/40"
                          >
                            <span className="sr-only">Editar </span>
                            {details}
                          </button>
                        </>
                      )}
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </>
        )}

        {!loading && hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            className="h-11 cursor-pointer rounded-lg text-sm font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/10"
          >
            {expanded ? 'Ver menos' : `Ver todas (${rows.length})`}
          </button>
        )}
      </div>

      {editing && (
        <EditBillModal
          key={editing.key}
          bill={editing.bill}
          open={editing.open}
          onOpenChange={(next) => setEditing((current) => (current ? { ...current, open: next } : current))}
          onSuccess={onStatusChange}
        />
      )}
    </>
  )
}
