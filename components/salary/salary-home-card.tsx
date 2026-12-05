'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { ChevronRight, Wallet } from 'lucide-react'

import { getSalaryPlan } from '@/app/actions/salary'
import { SALARY_PLAN_KEY } from '@/lib/salary-plan'

/**
 * Resumo do planejamento no início, sem nenhum valor na tela: só diz se o mês fecha.
 * `ready` espera o painel terminar, porque ler as contas do mês ao mesmo tempo criaria a recorrente em dobro.
 */
export function SalaryHomeCard({ ready }: { ready: boolean }) {
  const { data } = useSWR(ready ? SALARY_PLAN_KEY : null, () => getSalaryPlan(), { revalidateOnFocus: false })

  if (!data || data.status === 'setup-db' || data.status === 'setup-key') return null

  let title = 'Planeje o seu salário'
  let detail = 'Veja 5 estratégias aplicadas às suas contas e onde está gastando demais.'
  let tone = 'text-emerald-400'

  if (data.status === 'ready') {
    const { plan } = data
    const attention = plan.alerts.filter((alert) => alert.level !== 'info').length
    if (plan.projectedSurplus < 0) {
      title = 'Pelo ritmo atual, o salário não fecha o mês'
      tone = 'text-rose-400'
    } else if (attention > 0) {
      title = 'O mês fecha, mas com pontos de atenção'
      tone = 'text-amber-300'
    } else {
      title = 'O salário fecha o mês com sobra'
    }
    detail =
      attention > 0
        ? `${attention} ${attention === 1 ? 'ponto pede' : 'pontos pedem'} atenção. Toque para ver.`
        : 'Toque para ver a sua estratégia e as contas do mês.'
  }

  return (
    <Link href="/salario" className="flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
      <Wallet className={`size-6 shrink-0 ${tone}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{title}</span>
        <span className="block text-xs text-slate-400">{detail}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
    </Link>
  )
}
