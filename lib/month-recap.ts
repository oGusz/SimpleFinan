import { buildMonthGrid, summarizeByDay } from '@/lib/bill-calendar'
import { isSettledBill } from '@/lib/finance-insights'
import { goalStyleOf, TREE_STAGES, treeStageOf } from '@/lib/goal-style'

/** 'AAAA-MM' do mês do fechamento. */
export type RecapMonth = string

export const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
]

/** Por quantos dias do mês seguinte o fechamento do mês anterior continua em destaque no início. */
export const RECAP_DAYS_AFTER = 7

const pad = (value: number) => String(value).padStart(2, '0')

export function monthName(month: RecapMonth) {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? ''
}

export function previousMonth(month: RecapMonth): RecapMonth {
  const [year, value] = month.split('-').map(Number)
  return value === 1 ? `${year - 1}-12` : `${year}-${pad(value - 1)}`
}

export function isRecapMonth(value: unknown): value is RecapMonth {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

/**
 * Qual fechamento fica em destaque hoje: o do mês atual no último dia dele, o do mês anterior
 * nos primeiros dias do seguinte; null no resto do mês.
 */
export function featuredRecapMonth(today: string): RecapMonth | null {
  const [year, month, day] = today.split('-').map(Number)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const current = `${year}-${pad(month)}`
  if (day === lastDay) return current
  if (day <= RECAP_DAYS_AFTER) return previousMonth(current)
  return null
}

/** Sem destaque, a tela mostra o último mês já terminado (ou o atual, se hoje for o último dia). */
export function defaultRecapMonth(today: string): RecapMonth {
  return featuredRecapMonth(today) ?? previousMonth(today.slice(0, 7))
}

export interface RecapBill {
  title?: string | null
  amount: number | string
  due_date: string
  status: string
  category?: string | null
  read_only?: boolean
}

export interface RecapGoal {
  id: string
  title: string
  target_amount: number | string
  current_amount: number | string
  category?: string | null
  icon?: string | null
  color?: string | null
}

export interface RecapMovement {
  goal_id: string
  amount: number | string
  created_at: string
}

export interface MonthRecap {
  month: RecapMonth
  monthName: string
  bills: { total: number; count: number; paidCount: number; allPaid: boolean }
  biggest: { title: string; amount: number; share: number } | null
  /** Semana com mais dinheiro em contas, pelos dias do calendário. */
  heaviestWeek: { from: number; to: number; total: number } | null
  /** Renda menos as contas do mês; null sem renda cadastrada. */
  sobra: number | null
  goal: {
    title: string
    color: string
    icon: string
    percent: number
    stage: string
    /** Quanto entrou na meta no mês; null quando não há histórico e ela aparece por estar mais perto do alvo. */
    added: number | null
  } | null
  tone: 'good' | 'tight' | 'short' | 'neutral'
  headline: string
}

/** Mês no horário de Brasília (UTC−3, sem horário de verão desde 2019). */
function brazilMonthOf(timestamp: string) {
  const time = Date.parse(timestamp)
  if (!Number.isFinite(time)) return String(timestamp).slice(0, 7)
  return new Date(time - 3 * 3_600_000).toISOString().slice(0, 7)
}

const toNumber = (value: number | string | null | undefined) => {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

const round = (value: number) => Math.round(value * 100) / 100

function percentOf(goal: RecapGoal) {
  const target = toNumber(goal.target_amount)
  if (target <= 0) return 0
  return Math.min(100, Math.floor((toNumber(goal.current_amount) / target) * 1000) / 10)
}

export function buildMonthRecap(input: {
  month: RecapMonth
  bills: RecapBill[]
  goals: RecapGoal[]
  movements?: RecapMovement[]
  income?: number | null
}): MonthRecap {
  const { month } = input
  const bills = input.bills.filter((bill) => String(bill.due_date).slice(0, 7) === month)
  const total = round(bills.reduce((sum, bill) => sum + Math.max(0, toNumber(bill.amount)), 0))
  const paidCount = bills.filter((bill) => isSettledBill(bill.status)).length

  const biggestBill = bills.reduce<RecapBill | null>(
    (best, bill) => (!best || toNumber(bill.amount) > toNumber(best.amount) ? bill : best),
    null,
  )
  const biggest =
    biggestBill && toNumber(biggestBill.amount) > 0
      ? {
          title: biggestBill.title?.trim() || 'Conta',
          amount: round(toNumber(biggestBill.amount)),
          share: total > 0 ? toNumber(biggestBill.amount) / total : 0,
        }
      : null

  const [year, monthNumber] = month.split('-').map(Number)
  const days = summarizeByDay(bills, `${month}-01`)
  let heaviestWeek: MonthRecap['heaviestWeek'] = null
  for (const week of buildMonthGrid(year, monthNumber)) {
    const inMonth = week.filter((day): day is string => Boolean(day))
    const weekTotal = round(inMonth.reduce((sum, day) => sum + (days.get(day)?.total ?? 0), 0))
    if (weekTotal > 0 && (!heaviestWeek || weekTotal > heaviestWeek.total)) {
      heaviestWeek = { from: Number(inMonth[0].slice(8)), to: Number(inMonth[inMonth.length - 1].slice(8)), total: weekTotal }
    }
  }

  const income = input.income != null && input.income > 0 ? input.income : null
  const sobra = income === null ? null : round(income - total)

  // A meta que mais recebeu no mês; sem histórico, a mais perto de virar árvore.
  const added = new Map<string, number>()
  for (const movement of input.movements ?? []) {
    if (brazilMonthOf(movement.created_at) !== month) continue
    added.set(movement.goal_id, (added.get(movement.goal_id) ?? 0) + toNumber(movement.amount))
  }
  const byAdded = input.goals
    .filter((goal) => (added.get(goal.id) ?? 0) > 0)
    .sort((a, b) => (added.get(b.id) ?? 0) - (added.get(a.id) ?? 0))[0]
  const fallback = input.goals
    .filter((goal) => percentOf(goal) < 100)
    .sort((a, b) => percentOf(b) - percentOf(a))[0]
  const highlight = byAdded ?? fallback ?? null
  const goal = highlight
    ? (() => {
        const style = goalStyleOf(highlight)
        const percent = percentOf(highlight)
        return {
          title: highlight.title,
          color: style.hex,
          icon: style.icon,
          percent,
          stage: TREE_STAGES[treeStageOf(percent)].label,
          added: byAdded ? round(added.get(byAdded.id) ?? 0) : null,
        }
      })()
    : null

  let tone: MonthRecap['tone'] = 'neutral'
  if (sobra !== null && income !== null) tone = sobra < 0 ? 'short' : sobra < income * 0.1 ? 'tight' : 'good'

  const name = monthName(month)
  const allPaid = bills.length > 0 && paidCount === bills.length
  const headline =
    tone === 'good'
      ? `${capitalize(name)} fechou no azul 🌱`
      : tone === 'tight'
        ? `${capitalize(name)} foi apertado, mas fechou`
        : tone === 'short'
          ? `${capitalize(name)} pediu mais do que entrou`
          : allPaid
            ? `${capitalize(name)} com tudo pago 🎉`
            : `Seu ${name} em resumo`

  return {
    month,
    monthName: name,
    bills: { total, count: bills.length, paidCount, allPaid },
    biggest,
    heaviestWeek,
    sobra,
    goal,
    tone,
    headline,
  }
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
