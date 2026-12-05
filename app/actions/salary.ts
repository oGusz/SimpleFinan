'use server'

import { revalidatePath } from 'next/cache'
import { actionError, actionOk, type ActionResult } from '@/lib/action-result'
import { getBillsByMonth, getGoals } from '@/app/actions/finance'
import { fetchAllPages, isMissingTableError, todayInBrazil } from '@/lib/finance-insights'
import { normalizeBillTitle } from '@/lib/recurring-bills'
import { decryptAmount, encryptAmount, hasSalaryKey, SalaryKeyMissingError } from '@/lib/salary-crypto'
import {
  buildSalaryPlan,
  classifyBill,
  DEFAULT_PAY_FIRST_PERCENT,
  isStrategyId,
  MAX_PAY_FIRST_PERCENT,
  MIN_PAY_FIRST_PERCENT,
  type ClassifiedBill,
  type PlanBill,
  type SalaryPlan,
  type SpendKind,
  type StrategyId,
} from '@/lib/salary-plan'
import { createClient } from '@/lib/supabase/server'
import { isValidAmount } from '@/lib/validation'

export interface SalaryProfile {
  salary: number
  extraIncome: number
  payday: number | null
  strategy: StrategyId | null
  payFirstPercent: number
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
  pay_first_percent: number | null
  bill_kinds: Record<string, unknown> | null
}

const HISTORY_MONTHS = 3
const MAX_SALARY = 10_000_000
const SAVE_FAILED = 'Não foi possível salvar. Verifique a conexão e tente de novo.'

async function getUser() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  return { supabase, user: error ? null : data.user }
}

function readKinds(raw: Record<string, unknown> | null): Record<string, SpendKind> {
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

export async function getSalaryPlan(): Promise<SalaryPlanData> {
  const { supabase, user } = await getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  const { data: row, error } = await supabase
    .from('salary_profiles')
    .select('salary_encrypted, extra_income_encrypted, payday, strategy, pay_first_percent, bill_kinds')
    .eq('user_id', user.id)
    .maybeSingle<ProfileRow>()
  if (error) {
    if (isMissingTableError(error)) return { status: 'setup-db' }
    console.error('Erro ao ler planejamento de salário:', error)
    throw new Error('Não foi possível carregar seu planejamento.')
  }
  if (!hasSalaryKey()) return { status: 'setup-key' }
  if (!row) return { status: 'empty', unreadable: false }

  const salary = decryptAmount(row.salary_encrypted, user.id)
  if (salary === null) return { status: 'empty', unreadable: true }
  const extraIncome = decryptAmount(row.extra_income_encrypted, user.id) ?? 0

  const profile: SalaryProfile = {
    salary,
    extraIncome,
    payday: row.payday,
    strategy: isStrategyId(row.strategy) ? row.strategy : null,
    payFirstPercent: row.pay_first_percent ?? DEFAULT_PAY_FIRST_PERCENT,
  }
  const kinds = readKinds(row.bill_kinds)

  const today = todayInBrazil()
  const [year, month] = today.split('-').map(Number)
  const historyStart = monthBounds(year, month - HISTORY_MONTHS).first
  const historyEnd = monthBounds(year, month - 1).last

  // getBillsByMonth também cria as recorrentes do mês, como o painel faz.
  const [currentBills, pastBills, goals] = await Promise.all([
    getBillsByMonth(month, year),
    fetchAllPages<PlanBill & { id: string }>((from, to) =>
      supabase
        .from('bills')
        .select('id, title, amount, due_date, category, is_recurring, status')
        .eq('user_id', user.id)
        .gte('due_date', historyStart)
        .lte('due_date', historyEnd)
        .order('due_date', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to),
    ),
    getGoals().catch((goalsError) => {
      // Sem metas, a base zero só deixa de contar as contribuições: não vale derrubar a tela.
      console.error('Erro ao ler metas para o salário:', goalsError)
      return []
    }),
  ])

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

export async function saveSalaryProfile(input: {
  salary: number
  extraIncome: number
  payday: number | null
  payFirstPercent: number
}): Promise<ActionResult> {
  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')

    const { salary, extraIncome, payday, payFirstPercent } = input
    if (!isValidAmount(salary) || salary <= 0 || salary > MAX_SALARY) {
      return actionError('Informe um salário válido.')
    }
    if (!isValidAmount(extraIncome) || extraIncome < 0 || extraIncome > MAX_SALARY) {
      return actionError('Informe uma renda extra válida, ou deixe em branco.')
    }
    if (payday !== null && (!Number.isInteger(payday) || payday < 1 || payday > 31)) {
      return actionError('O dia do pagamento vai de 1 a 31.')
    }
    if (!Number.isInteger(payFirstPercent) || payFirstPercent < MIN_PAY_FIRST_PERCENT || payFirstPercent > MAX_PAY_FIRST_PERCENT) {
      return actionError(`O percentual para investir vai de ${MIN_PAY_FIRST_PERCENT}% a ${MAX_PAY_FIRST_PERCENT}%.`)
    }

    const { error } = await supabase.from('salary_profiles').upsert(
      {
        user_id: user.id,
        salary_encrypted: encryptAmount(salary, user.id),
        extra_income_encrypted: extraIncome > 0 ? encryptAmount(extraIncome, user.id) : null,
        payday,
        pay_first_percent: payFirstPercent,
      },
      { onConflict: 'user_id' },
    )
    if (error) throw error

    revalidatePath('/salario')
    return actionOk()
  } catch (error) {
    if (error instanceof SalaryKeyMissingError) {
      return actionError('O servidor ainda não tem a chave de proteção do salário configurada.')
    }
    console.error('Erro ao salvar salário:', error)
    return actionError(SAVE_FAILED)
  }
}

export async function setSalaryStrategy(strategy: StrategyId | null): Promise<ActionResult> {
  if (strategy !== null && !isStrategyId(strategy)) return actionError('Estratégia inválida.')
  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')
    const { error } = await supabase.from('salary_profiles').update({ strategy }).eq('user_id', user.id)
    if (error) throw error
    return actionOk()
  } catch (error) {
    console.error('Erro ao salvar estratégia:', error)
    return actionError(SAVE_FAILED)
  }
}

/** A escolha vale para o título: todas as cópias de uma conta recorrente seguem juntas. */
export async function setBillKind(title: string, kind: SpendKind | null): Promise<ActionResult> {
  const key = normalizeBillTitle(title)
  if (!key || key.length > 200) return actionError('Conta inválida.')
  if (kind !== null && kind !== 'essential' && kind !== 'lifestyle') return actionError('Classificação inválida.')

  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')

    const { data, error: readError } = await supabase
      .from('salary_profiles')
      .select('bill_kinds')
      .eq('user_id', user.id)
      .maybeSingle<{ bill_kinds: Record<string, unknown> | null }>()
    if (readError) throw readError
    if (!data) return actionError('Cadastre o salário antes de classificar as contas.')

    const kinds = readKinds(data.bill_kinds)
    if (kind) kinds[key] = kind
    else delete kinds[key]

    const { error } = await supabase.from('salary_profiles').update({ bill_kinds: kinds }).eq('user_id', user.id)
    if (error) throw error
    return actionOk()
  } catch (error) {
    console.error('Erro ao classificar conta:', error)
    return actionError(SAVE_FAILED)
  }
}

export async function deleteSalaryProfile(): Promise<ActionResult> {
  try {
    const { supabase, user } = await getUser()
    if (!user) return actionError('Usuário não autenticado.')
    const { error } = await supabase.from('salary_profiles').delete().eq('user_id', user.id)
    if (error) throw error
    revalidatePath('/salario')
    return actionOk()
  } catch (error) {
    console.error('Erro ao apagar salário:', error)
    return actionError(SAVE_FAILED)
  }
}
