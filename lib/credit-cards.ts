// Cartões de crédito: em qual fatura cai cada compra (e cada parcela), quanto a pessoa ainda pode
// gastar e qual é o limite ideal para não faltar dinheiro no fim do mês. Cálculo puro, sem banco e sem rede.

/** Chave do SWR da tela Cartões. */
export const CARDS_KEY = 'credit-cards'

/** No plano gratuito, um cartão. Mais de um é Premium. */
export const FREE_CARD_LIMIT = 1
export const MAX_CARDS = 10
export const MAX_INSTALLMENTS = 24
/** Folga para imprevistos: o limite ideal deixa esta fatia da renda livre. */
export const SAFETY_RATIO = 0.1
/** A partir daqui do teto, o cartão fica em alerta. */
export const WARNING_RATIO = 0.8
/** Quantas faturas à frente a tela mostra. */
export const UPCOMING_BILLS = 6

export interface CreditCard {
  id: string
  name: string
  bank_limit: number | null
  closing_day: number
  due_day: number
  ceiling: number | null
}

export interface CardPurchase {
  id: string
  card_id: string
  description: string
  amount: number
  installments: number
  purchase_date: string
}

/** Mês no formato 'AAAA-MM'. */
export type MonthKey = string

export interface Installment {
  purchaseId: string
  cardId: string
  description: string
  /** Fatura em que a parcela cai, pelo mês de vencimento. */
  billKey: MonthKey
  number: number
  of: number
  amount: number
  purchaseDate: string
}

const pad = (value: number) => String(value).padStart(2, '0')

export const monthKey = (year: number, month: number): MonthKey => {
  const date = new Date(Date.UTC(year, month - 1, 1))
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`
}

export function addMonths(key: MonthKey, count: number): MonthKey {
  const [year, month] = key.split('-').map(Number)
  return monthKey(year, month + count)
}

const lastDayOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Dia 31 em fevereiro vira o último dia do mês, como os bancos fazem. */
export function dateInMonth(key: MonthKey, day: number) {
  const [year, month] = key.split('-').map(Number)
  return `${key}-${pad(Math.min(day, lastDayOf(year, month)))}`
}

/** Mês em que fecha a fatura de uma compra. No dia do fechamento, a compra já vai para a fatura seguinte. */
export function closingMonthOf(purchaseDate: string, closingDay: number): MonthKey {
  const key = purchaseDate.slice(0, 7)
  return purchaseDate.slice(0, 10) >= dateInMonth(key, closingDay) ? addMonths(key, 1) : key
}

/** Vencimento depois do fechamento cai no mesmo mês; antes ou no mesmo dia, no mês seguinte. */
export function dueMonthOf(closingMonth: MonthKey, closingDay: number, dueDay: number): MonthKey {
  return dueDay > closingDay ? closingMonth : addMonths(closingMonth, 1)
}

/** Fatura (mês de vencimento) em que entra uma compra feita nesta data. */
export function billKeyOf(card: Pick<CreditCard, 'closing_day' | 'due_day'>, date: string): MonthKey {
  return dueMonthOf(closingMonthOf(date, card.closing_day), card.closing_day, card.due_day)
}

export function billDueDate(card: Pick<CreditCard, 'due_day'>, billKey: MonthKey) {
  return dateInMonth(billKey, card.due_day)
}

export function billClosingDate(card: Pick<CreditCard, 'closing_day' | 'due_day'>, billKey: MonthKey) {
  const closingMonth = card.due_day > card.closing_day ? billKey : addMonths(billKey, -1)
  return dateInMonth(closingMonth, card.closing_day)
}

/** Parcelas em centavos: a primeira leva o resto, para a soma bater com o total. */
export function splitInstallments(amount: number, count: number) {
  const cents = Math.round(amount * 100)
  const base = Math.floor(cents / count)
  return Array.from({ length: count }, (_, index) => (index === 0 ? cents - base * (count - 1) : base) / 100)
}

export function installmentsOf(
  purchase: Pick<CardPurchase, 'id' | 'card_id' | 'description' | 'amount' | 'installments' | 'purchase_date'>,
  card: Pick<CreditCard, 'closing_day' | 'due_day'>,
): Installment[] {
  const count = Math.min(MAX_INSTALLMENTS, Math.max(1, Math.round(purchase.installments) || 1))
  const first = billKeyOf(card, purchase.purchase_date)
  return splitInstallments(Number(purchase.amount), count).map((amount, index) => ({
    purchaseId: purchase.id,
    cardId: purchase.card_id,
    description: purchase.description,
    billKey: addMonths(first, index),
    number: index + 1,
    of: count,
    amount,
    purchaseDate: purchase.purchase_date,
  }))
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100

export interface IdealLimit {
  income: number
  /** Contas do mês que não são fatura de cartão. */
  outsideCards: number
  goals: number
  safety: number
  /** Quanto as faturas podem somar sem faltar dinheiro. Nunca negativo. */
  value: number
}

export function idealCardLimit(input: { income: number; outsideCards: number; goals: number }): IdealLimit {
  const income = Math.max(0, input.income)
  const safety = Math.round(income * SAFETY_RATIO)
  const value = Math.max(0, Math.floor(income - input.outsideCards - input.goals - safety))
  return { income, outsideCards: input.outsideCards, goals: input.goals, safety, value }
}

/**
 * Divide o limite ideal entre os cartões sem teto escolhido. O que já foi escolhido sai primeiro;
 * o resto vai na proporção do limite do banco (ou em partes iguais, se faltar o limite), em dezenas.
 */
export function splitCeilings(cards: CreditCard[], ideal: number | null) {
  const result = new Map<string, { value: number | null; auto: boolean }>()
  const manual = cards.filter((card) => card.ceiling !== null)
  const auto = cards.filter((card) => card.ceiling === null)
  for (const card of manual) result.set(card.id, { value: Number(card.ceiling), auto: false })
  if (auto.length === 0) return result
  if (ideal === null) {
    for (const card of auto) result.set(card.id, { value: null, auto: true })
    return result
  }

  const pool = Math.max(0, ideal - sum(manual.map((card) => Number(card.ceiling))))
  const weights = auto.map((card) => (card.bank_limit && card.bank_limit > 0 ? Number(card.bank_limit) : 0))
  const totalWeight = weights.reduce((total, weight) => total + weight, 0)
  let given = 0
  auto.forEach((card, index) => {
    const share = totalWeight > 0 ? weights[index] / totalWeight : 1 / auto.length
    // O último leva o que sobrou do arredondamento.
    const value = index === auto.length - 1 ? pool - given : Math.floor((pool * share) / 10) * 10
    given += value
    result.set(card.id, { value: Math.max(0, value), auto: true })
  })
  return result
}

export type CardTone = 'ok' | 'warning' | 'over' | 'none'

export function toneOf(spent: number, ceiling: number | null): CardTone {
  if (ceiling === null) return 'none'
  if (spent > ceiling) return 'over'
  if (ceiling === 0 || spent >= ceiling * WARNING_RATIO) return 'warning'
  return 'ok'
}

export interface CardSummary {
  card: CreditCard
  /** Fatura aberta: a que recebe as compras feitas hoje. */
  openBillKey: MonthKey
  openBill: number
  openItems: Installment[]
  dueDate: string
  closingDate: string
  daysToClosing: number
  ceiling: number | null
  ceilingAuto: boolean
  remaining: number | null
  dailyRemaining: number | null
  tone: CardTone
  /** Parcelas já lançadas nas faturas depois da aberta. */
  futureCommitted: number
  /** Total por fatura, da aberta em diante. */
  upcoming: { billKey: MonthKey; total: number }[]
  /**
   * Fatura que fechou há pouco (até CLOSED_BILL_DAYS dias) e ficou dentro do teto: o app comemora.
   * null quando não houve gasto, não há teto, passou do teto ou o fechamento já vai longe.
   */
  closedUnderCeiling: { billKey: MonthKey; total: number } | null
}

/** Por quantos dias depois do fechamento a fatura dentro do teto ainda é comemorada. */
export const CLOSED_BILL_DAYS = 10

export interface UpcomingBill {
  billKey: MonthKey
  total: number
  cards: { cardId: string; name: string; dueDate: string; total: number; items: Installment[] }[]
}

export interface CardsOverview {
  ideal: IdealLimit | null
  cards: CardSummary[]
  openTotal: number
  /** Quanto as faturas abertas passam do limite ideal; zero se cabem. */
  overIdeal: number
  /** Faturas por mês de vencimento, do mês atual em diante, com todas as compras. */
  bills: UpcomingBill[]
}

export function buildCardsOverview(input: {
  cards: CreditCard[]
  purchases: CardPurchase[]
  today: string
  ideal: IdealLimit | null
}): CardsOverview {
  const { cards, today } = input
  const ceilings = splitCeilings(cards, input.ideal?.value ?? null)
  const cardById = new Map(cards.map((card) => [card.id, card]))
  const installments = input.purchases.flatMap((purchase) => {
    const card = cardById.get(purchase.card_id)
    return card ? installmentsOf(purchase, card) : []
  })

  const summaries = cards.map((card): CardSummary => {
    const openBillKey = billKeyOf(card, today)
    const mine = installments.filter((item) => item.cardId === card.id)
    const openItems = mine
      .filter((item) => item.billKey === openBillKey)
      .sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))
    const openBill = sum(openItems.map((item) => item.amount))
    const closingDate = billClosingDate(card, openBillKey)
    const daysToClosing = Math.max(1, daysBetween(today, closingDate))
    const { value: ceiling, auto } = ceilings.get(card.id) ?? { value: null, auto: true }
    const remaining = ceiling === null ? null : Math.round((ceiling - openBill) * 100) / 100
    const upcoming = Array.from({ length: UPCOMING_BILLS }, (_, index) => {
      const billKey = addMonths(openBillKey, index)
      return { billKey, total: sum(mine.filter((item) => item.billKey === billKey).map((item) => item.amount)) }
    })

    return {
      card,
      openBillKey,
      openBill,
      openItems,
      dueDate: billDueDate(card, openBillKey),
      closingDate,
      daysToClosing,
      ceiling,
      ceilingAuto: auto,
      remaining,
      dailyRemaining: remaining === null ? null : Math.max(0, remaining) / daysToClosing,
      tone: toneOf(openBill, ceiling),
      futureCommitted: sum(mine.filter((item) => item.billKey > openBillKey).map((item) => item.amount)),
      upcoming,
      closedUnderCeiling: closedUnderCeiling(card, mine, openBillKey, ceiling, today),
    }
  })

  const currentMonth = today.slice(0, 7)
  const bills: UpcomingBill[] = Array.from({ length: UPCOMING_BILLS }, (_, index) => {
    const billKey = addMonths(currentMonth, index)
    const perCard = cards
      .map((card) => {
        const items = installments
          .filter((item) => item.cardId === card.id && item.billKey === billKey)
          .sort((a, b) => b.amount - a.amount)
        return { cardId: card.id, name: card.name, dueDate: billDueDate(card, billKey), total: sum(items.map((item) => item.amount)), items }
      })
      .filter((entry) => entry.items.length > 0)
    return { billKey, total: sum(perCard.map((entry) => entry.total)), cards: perCard }
  })

  const openTotal = sum(summaries.map((item) => item.openBill))
  return {
    ideal: input.ideal,
    cards: summaries,
    openTotal,
    overIdeal: input.ideal ? Math.max(0, Math.round((openTotal - input.ideal.value) * 100) / 100) : 0,
    bills,
  }
}

function closedUnderCeiling(
  card: CreditCard,
  mine: Installment[],
  openBillKey: MonthKey,
  ceiling: number | null,
  today: string,
): CardSummary['closedUnderCeiling'] {
  if (ceiling === null || ceiling <= 0) return null
  const billKey = addMonths(openBillKey, -1)
  if (daysBetween(billClosingDate(card, billKey), today) > CLOSED_BILL_DAYS) return null
  const total = sum(mine.filter((item) => item.billKey === billKey).map((item) => item.amount))
  if (total <= 0 || total > ceiling) return null
  return { billKey, total }
}

/** Como uma compra nova pesaria nas faturas, antes de salvar. */
export function previewPurchase(input: {
  card: CreditCard
  summary: CardSummary | undefined
  amount: number
  installments: number
  date: string
}) {
  const schedule = installmentsOf(
    { id: 'preview', card_id: input.card.id, description: '', amount: input.amount, installments: input.installments, purchase_date: input.date },
    input.card,
  )
  const ceiling = input.summary?.ceiling ?? null
  const openKey = input.summary?.openBillKey
  const inOpen = sum(schedule.filter((item) => item.billKey === openKey).map((item) => item.amount))
  const openAfter = (input.summary?.openBill ?? 0) + inOpen
  return {
    schedule,
    openAfter,
    overCeiling: ceiling === null ? null : Math.max(0, Math.round((openAfter - ceiling) * 100) / 100),
  }
}

/** Fatura de cartão lançada como conta: fica fora das "contas fora do cartão". */
export function isCardBill(bill: { title?: string | null; category?: string | null }) {
  const plain = (text: string | null | undefined) =>
    (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return plain(bill.category).startsWith('cartao') || /(^|\s)fatura(\s|$)/.test(plain(bill.title))
}

const MONTH_NAMES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function monthLabel(key: MonthKey, withYear = false) {
  const [year, month] = key.split('-').map(Number)
  return withYear ? `${MONTH_NAMES[month - 1]}/${String(year).slice(2)}` : MONTH_NAMES[month - 1]
}
