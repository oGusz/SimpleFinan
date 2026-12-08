'use server'

import { getBillsByMonth, getGoals } from '@/app/actions/finance'
import { isMissingTableError, todayInBrazil } from '@/lib/finance-insights'
import { buildMonthRecap, defaultRecapMonth, isRecapMonth, type MonthRecap, type RecapMovement } from '@/lib/month-recap'
import { decryptAmount, hasSalaryKey } from '@/lib/salary-crypto'
import { createClient } from '@/lib/supabase/server'

export type MonthRecapData = { status: 'ready'; recap: MonthRecap } | { status: 'future' }

/** Renda do planejamento do salário, se houver. Sem ela, o fechamento só não mostra a sobra. */
async function readIncome(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  if (!hasSalaryKey()) return null
  const { data, error } = await supabase
    .from('salary_profiles')
    .select('salary_encrypted, extra_income_encrypted')
    .eq('user_id', userId)
    .maybeSingle<{ salary_encrypted: string; extra_income_encrypted: string | null }>()
  if (error || !data) return null
  const salary = decryptAmount(data.salary_encrypted, userId)
  if (salary === null) return null
  return salary + (decryptAmount(data.extra_income_encrypted, userId) ?? 0)
}

export async function getMonthRecap(month?: string): Promise<MonthRecapData> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  const user = error ? null : data.user
  if (!user) throw new Error('Usuário não autenticado.')

  const today = todayInBrazil()
  const target = isRecapMonth(month) ? month : defaultRecapMonth(today)
  // O mês atual só fecha no último dia; os seguintes ainda nem começaram.
  if (target > today.slice(0, 7) || (target === today.slice(0, 7) && defaultRecapMonth(today) !== target)) {
    return { status: 'future' }
  }

  const [year, monthNumber] = target.split('-').map(Number)
  const nextMonth = monthNumber === 12 ? `${year + 1}-01` : `${year}-${String(monthNumber + 1).padStart(2, '0')}`

  const [bills, goals, income, movements] = await Promise.all([
    getBillsByMonth(monthNumber, year),
    getGoals().catch(() => []),
    readIncome(supabase, user.id).catch(() => null),
    supabase
      .from('goal_movements')
      .select('goal_id, amount, created_at')
      .eq('user_id', user.id)
      .gte('created_at', `${target}-01T03:00:00Z`)
      .lt('created_at', `${nextMonth}-01T03:00:00Z`)
      .then(({ data: rows, error: movementsError }) => {
        if (movementsError && !isMissingTableError(movementsError)) console.error('Erro ao ler movimentações:', movementsError)
        return (rows ?? []) as RecapMovement[]
      }),
  ])

  return { status: 'ready', recap: buildMonthRecap({ month: target, bills, goals, movements, income }) }
}
