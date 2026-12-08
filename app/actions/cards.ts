'use server'

import { actionError, actionOk, type ActionResult } from '@/lib/action-result'
import { getGoals } from '@/app/actions/finance'
import { getSalaryPlan } from '@/app/actions/salary'
import {
  buildCardsOverview,
  FREE_CARD_LIMIT,
  idealCardLimit,
  isCardBill,
  MAX_CARDS,
  MAX_INSTALLMENTS,
  type CardPurchase,
  type CardsOverview,
  type CreditCard,
  type IdealLimit,
} from '@/lib/credit-cards'
import { fetchAllPages, isMissingTableError, todayInBrazil } from '@/lib/finance-insights'
import { hasPremiumAccess } from '@/lib/plans'
import { createClient } from '@/lib/supabase/server'
import { isValidAmount, isValidDate } from '@/lib/validation'

export type CardsData =
  /** Falta rodar migration_cards.sql. */
  | { status: 'setup-db' }
  | {
      status: 'ready'
      overview: CardsOverview
      /** Sem salário cadastrado não há limite ideal, só os tetos escolhidos à mão. */
      hasSalary: boolean
      isPremium: boolean
      today: string
    }

const MAX_AMOUNT = 1_000_000
const SAVE_FAILED = 'Não foi possível salvar. Verifique a conexão e tente de novo.'
const CARD_COLUMNS = 'id, name, bank_limit, closing_day, due_day, ceiling'
/** Parcelas de até 24 meses: compras mais antigas que isso não pesam em fatura nenhuma. */
const HISTORY_MONTHS = MAX_INSTALLMENTS + 1

async function getUser() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  return { supabase, user: error ? null : data.user }
}

type Supabase = Awaited<ReturnType<typeof createClient>>

async function isPremiumUser(supabase: Supabase, userId: string) {
  const { data, error } = await supabase
    .from('subscriptions')
    .select('plan, status, current_period_end')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return hasPremiumAccess(data)
}

const toNumber = (value: unknown) => (value === null || value === undefined ? null : Number(value))

function toCard(row: Record<string, unknown>): CreditCard {
  return {
    id: String(row.id),
    name: String(row.name),
    bank_limit: toNumber(row.bank_limit),
    closing_day: Number(row.closing_day),
    due_day: Number(row.due_day),
    ceiling: toNumber(row.ceiling),
  }
}

async function getIdealLimit(): Promise<IdealLimit | null> {
  const [salary, goals] = await Promise.all([getSalaryPlan(), getGoals().catch(() => [])])
  if (salary.status !== 'ready') return null
  const outsideCards = salary.bills.filter((bill) => !isCardBill(bill)).reduce((total, bill) => total + bill.amount, 0)
  const goalsMonthly = goals.reduce((total, goal) => total + (Number(goal.monthly_contribution) || 0), 0)
  return idealCardLimit({ income: salary.plan.income, outsideCards, goals: goalsMonthly })
}

export async function getCardsOverview(): Promise<CardsData> {
  const { supabase, user } = await getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  const today = todayInBrazil()
  const [year, month] = today.split('-').map(Number)
  const since = new Date(Date.UTC(year, month - 1 - HISTORY_MONTHS, 1)).toISOString().slice(0, 10)

  const { data: cardRows, error } = await supabase
    .from('credit_cards')
    .select(CARD_COLUMNS)
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
  if (error) {
    if (isMissingTableError(error)) return { status: 'setup-db' }
    console.error('Erro ao ler cartões:', error)
    throw new Error('Não foi possível carregar seus cartões.')
  }

  const [purchases, ideal, isPremium] = await Promise.all([
    fetchAllPages<CardPurchase>((from, to) =>
      supabase
        .from('card_purchases')
        .select('id, card_id, description, amount, installments, purchase_date')
        .eq('user_id', user.id)
        .gte('purchase_date', since)
        .order('purchase_date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    getIdealLimit().catch((idealError) => {
      // Sem o salário, a tela ainda mostra faturas e tetos escolhidos.
      console.error('Erro ao calcular limite ideal:', idealError)
      return null
    }),
    isPremiumUser(supabase, user.id).catch(() => false),
  ])

  const overview = buildCardsOverview({
    cards: (cardRows ?? []).map(toCard),
    purchases: purchases.map((row) => ({ ...row, amount: Number(row.amount), installments: Number(row.installments) })),
    today,
    ideal,
  })
  return { status: 'ready', overview, hasSalary: ideal !== null, isPremium, today }
}

export interface CardInput {
  name: string
  bankLimit: number | null
  closingDay: number
  dueDay: number
  ceiling: number | null
}

function validateCard(input: CardInput) {
  const name = input.name.trim()
  if (!name || name.length > 40) return { error: 'Dê um nome ao cartão, com até 40 letras.' }
  const isDay = (day: number) => Number.isInteger(day) && day >= 1 && day <= 31
  if (!isDay(input.closingDay)) return { error: 'O dia do fechamento vai de 1 a 31.' }
  if (!isDay(input.dueDay)) return { error: 'O dia do vencimento vai de 1 a 31.' }
  if (input.closingDay === input.dueDay) return { error: 'O fechamento e o vencimento não podem ser no mesmo dia.' }
  if (input.bankLimit !== null && (!isValidAmount(input.bankLimit) || input.bankLimit <= 0 || input.bankLimit > MAX_AMOUNT)) {
    return { error: 'Informe um limite do banco válido, ou deixe em branco.' }
  }
  if (input.ceiling !== null && (!isValidAmount(input.ceiling) || input.ceiling < 0 || input.ceiling > MAX_AMOUNT)) {
    return { error: 'Informe um teto válido, ou deixe em branco para o app calcular.' }
  }
  return {
    row: { name, bank_limit: input.bankLimit, closing_day: input.closingDay, due_day: input.dueDay, ceiling: input.ceiling },
  }
}

export async function saveCard(input: CardInput & { id?: string }): Promise<ActionResult> {
  const checked = validateCard(input)
  if ('error' in checked) return actionError(checked.error as string)
  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')

    if (input.id) {
      const { error } = await supabase.from('credit_cards').update(checked.row).eq('id', input.id).eq('user_id', user.id)
      if (error) throw error
      return actionOk()
    }

    const { count, error: countError } = await supabase
      .from('credit_cards')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
    if (countError) throw countError
    if ((count ?? 0) >= MAX_CARDS) return actionError(`Dá para cadastrar até ${MAX_CARDS} cartões.`)
    if ((count ?? 0) >= FREE_CARD_LIMIT && !(await isPremiumUser(supabase, user.id))) {
      return actionError('No plano gratuito, dá para acompanhar 1 cartão. Mais cartões fazem parte do Premium.')
    }

    const { error } = await supabase.from('credit_cards').insert({ ...checked.row, user_id: user.id })
    if (error) throw error
    return actionOk()
  } catch (error) {
    console.error('Erro ao salvar cartão:', error)
    return actionError(SAVE_FAILED)
  }
}

export async function deleteCard(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')
    // As compras do cartão saem junto (ON DELETE CASCADE).
    const { error } = await supabase.from('credit_cards').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    return actionOk()
  } catch (error) {
    console.error('Erro ao apagar cartão:', error)
    return actionError('Não foi possível apagar o cartão. Tente de novo.')
  }
}

export interface PurchaseInput {
  cardId: string
  description: string
  amount: number
  installments: number
  purchaseDate: string
}

export async function addPurchase(input: PurchaseInput): Promise<ActionResult> {
  const description = input.description.trim()
  if (!description || description.length > 80) return actionError('Descreva a compra em até 80 letras.')
  if (!isValidAmount(input.amount) || input.amount <= 0 || input.amount > MAX_AMOUNT) {
    return actionError('Informe o valor da compra.')
  }
  if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > MAX_INSTALLMENTS) {
    return actionError(`As parcelas vão de 1 a ${MAX_INSTALLMENTS}.`)
  }
  if (!isValidDate(input.purchaseDate)) return actionError('Informe a data da compra.')

  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')
    // A política do banco também confere que o cartão é da pessoa.
    const { error } = await supabase.from('card_purchases').insert({
      user_id: user.id,
      card_id: input.cardId,
      description,
      amount: input.amount,
      installments: input.installments,
      purchase_date: input.purchaseDate,
    })
    if (error) throw error
    return actionOk()
  } catch (error) {
    console.error('Erro ao lançar compra:', error)
    return actionError(SAVE_FAILED)
  }
}

export async function deletePurchase(id: string): Promise<ActionResult> {
  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')
    const { error } = await supabase.from('card_purchases').delete().eq('id', id).eq('user_id', user.id)
    if (error) throw error
    return actionOk()
  } catch (error) {
    console.error('Erro ao apagar compra:', error)
    return actionError('Não foi possível apagar a compra. Tente de novo.')
  }
}
