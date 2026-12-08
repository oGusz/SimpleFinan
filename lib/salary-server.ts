import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { fetchAllPages, isMissingTableError, todayInBrazil } from '@/lib/finance-insights'
import { decryptAmount, hasSalaryKey } from '@/lib/salary-crypto'
import {
  buildSalaryPlan,
  classifyBill,
  isStrategyId,
  type ClassifiedBill,
  type PlanBill,
  type SalaryPlan,
  type SpendKind,
  type StrategyId,
} from '@/lib/salary-plan'

export interface SalaryProfile {
  salary: number
  extraIncome: number
  payday: number | null
  strategy: StrategyId | null
}

export type SalaryPlanData =
  /** Falta rodar migration_salary.sql. */
  | { status: 'setup-db' }
  /** Falta configurar SALARY_ENCRYPTION_KEY no servidor. */
  | { status: 'setup-key' }
  /** Ainda sem salário, ou salvo com outra chave e por isso ilegível. */
  | { status: 'empty'; unreadable: boolean }
  | { status: 'ready'; profile: SalaryProfile; bills: ClassifiedBill[]; plan: SalaryPlan }

interface ProfileRow {
  salary_encrypted: string
  extra_income_encrypted: string | null
  payday: number | null
  strategy: string | null
  bill_kinds: Record<string, unknown> | null
}

const HISTORY_MONTHS = 3

export function readKinds(raw: Record<string, unknown> | null): Record<string, SpendKind> {
  const kinds: Record<string, SpendKind> = {}
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === 'essential' || value === 'lifestyle') kinds[key] = value
  }
  return kinds
}

function monthBounds(year: number, month: number) {
  const first = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10)
  const last = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  return { first, last }
}

/**
 * Monta o planejamento do salário. Quem chama passa como carregar as contas do mês atual e as metas:
 * o início já tem as duas e evita ler de novo; sem perfil salvo, elas nem chegam a ser lidas.
 */
export async function loadSalaryPlan(
  supabase: SupabaseClient,
  userId: string,
  loadCurrent: () => Promise<{ bills: PlanBill[]; goals: { monthly_contribution?: number | null }[] }>,
): Promise<SalaryPlanData> {
  const { data: row, error } = await supabase
    .from('salary_profiles')
    .select('salary_encrypted, extra_income_encrypted, payday, strategy, bill_kinds')
    .eq('user_id', userId)
    .maybeSingle<ProfileRow>()
  if (error) {
    if (isMissingTableError(error)) return { status: 'setup-db' }
    console.error('Erro ao ler planejamento de salário:', error)
    throw new Error('Não foi possível carregar seu planejamento.')
  }
  if (!hasSalaryKey()) return { status: 'setup-key' }
  if (!row) return { status: 'empty', unreadable: false }

  const salary = decryptAmount(row.salary_encrypted, userId)
  if (salary === null) return { status: 'empty', unreadable: true }
  const extraIncome = decryptAmount(row.extra_income_encrypted, userId) ?? 0

  const profile: SalaryProfile = {
    salary,
    extraIncome,
    payday: row.payday,
    strategy: isStrategyId(row.strategy) ? row.strategy : null,
  }
  const kinds = readKinds(row.bill_kinds)

  const today = todayInBrazil()
  const [year, month] = today.split('-').map(Number)
  const historyStart = monthBounds(year, month - HISTORY_MONTHS).first
  const historyEnd = monthBounds(year, month - 1).last

  const [current, pastBills] = await Promise.all([
    loadCurrent(),
    fetchAllPages<PlanBill & { id: string }>((from, to) =>
      supabase
        .from('bills')
        .select('id, title, amount, due_date, category, is_recurring, status')
        .eq('user_id', userId)
        .gte('due_date', historyStart)
        .lte('due_date', historyEnd)
        .order('due_date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to),
    ),
  ])
  const currentBills = current.bills
  const goals = current.goals

  const bills = currentBills.map((bill) => classifyBill(bill, kinds)).sort((a, b) => b.amount - a.amount)
  const history = Array.from({ length: HISTORY_MONTHS }, (_, index) => {
    const { first, last } = monthBounds(year, month - HISTORY_MONTHS + index)
    return {
      bills: pastBills
        .filter((bill) => {
          const date = String(bill.due_date).slice(0, 10)
          return date >= first && date <= last
        })
        .map((bill) => classifyBill(bill, kinds)),
    }
  })

  const plan = buildSalaryPlan({
    ...profile,
    goalsMonthly: goals.reduce((sum, goal) => sum + (Number(goal.monthly_contribution) || 0), 0),
    bills,
    history,
    today,
  })

  return { status: 'ready', profile, bills, plan }
}
