import { billBrandDomain } from '@/lib/bill-brands'
import { billIconKey, type BillIconKey } from '@/lib/bill-icons'
import { isOverdueCapable, isSettledBill } from '@/lib/finance-insights'

export interface CalendarBill {
  due_date: string
  status: string
  read_only?: boolean
  title?: string | null
  category?: string | null
}

/** Cor da bolinha do dia: o pior caso do dia é o que aparece. */
export type DayStatus = 'overdue' | 'attention' | 'upcoming' | 'paid'

const STATUS_WEIGHT: Record<DayStatus, number> = { overdue: 3, attention: 2, upcoming: 1, paid: 0 }

const pad = (value: number) => String(value).padStart(2, '0')

/** 'YYYY-MM-DD' do dia, sem passar por fuso: o mês vai de 1 a 12. */
export const isoDay = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`

export const dueDayOf = (bill: { due_date?: string | null }) => (bill.due_date ? bill.due_date.slice(0, 10) : '')

/**
 * Semanas do mês, de domingo a sábado. Dias de fora do mês ficam como null,
 * para a grade manter as colunas alinhadas.
 */
export function buildMonthGrid(year: number, month: number): (string | null)[][] {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()

  const cells: (string | null)[] = Array.from({ length: firstWeekday }, () => null)
  for (let day = 1; day <= daysInMonth; day++) cells.push(isoDay(year, month, day))
  while (cells.length % 7 !== 0) cells.push(null)

  const weeks: (string | null)[][] = []
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
  return weeks
}

export function billDayStatus(bill: CalendarBill, today: string): DayStatus {
  if (isSettledBill(bill.status)) return 'paid'
  const dueDay = dueDayOf(bill)
  if (dueDay < today && isOverdueCapable(bill) && bill.status !== 'unconfirmed') return 'overdue'
  if (dueDay === today || bill.status === 'unconfirmed' || bill.status === 'partial') return 'attention'
  return 'upcoming'
}

export interface CalendarDay {
  count: number
  status: DayStatus
  /** Ícone da conta que dá a cor ao dia. */
  icon: BillIconKey
  /** Domínio da empresa dessa conta, para mostrar o logo; null quando não é empresa conhecida. */
  brand: string | null
}

/** Agrupa as contas por dia de vencimento, com a contagem, a cor e o ícone de cada dia. */
export function summarizeByDay(bills: CalendarBill[], today: string): Map<string, CalendarDay> {
  const days = new Map<string, CalendarDay>()
  for (const bill of bills) {
    const dueDay = dueDayOf(bill)
    if (!dueDay) continue
    const status = billDayStatus(bill, today)
    const current = days.get(dueDay)
    if (!current) {
      days.set(dueDay, { count: 1, status, icon: billIconKey(bill), brand: billBrandDomain(bill.title) })
    } else {
      current.count += 1
      const brand = billBrandDomain(bill.title)
      const worse = STATUS_WEIGHT[status] > STATUS_WEIGHT[current.status]
      // Com a mesma situação, o logo de uma empresa diz mais que um ícone genérico.
      const sameButBranded = STATUS_WEIGHT[status] === STATUS_WEIGHT[current.status] && brand && !current.brand
      if (worse || sameButBranded) {
        current.status = status
        current.icon = billIconKey(bill)
        current.brand = brand
      }
    }
  }
  return days
}
