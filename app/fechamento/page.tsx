'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import useSWR from 'swr'
import { BackButton } from '@/components/back-button'
import { MonthRecapView } from '@/components/recap/MonthRecapView'
import { Button } from '@/components/ui/button'
import { getMonthRecap } from '@/app/actions/recap'
import { todayInBrazil } from '@/lib/finance-insights'
import { defaultRecapMonth, isRecapMonth, monthName } from '@/lib/month-recap'

function nextOf(month: string) {
  const [year, value] = month.split('-').map(Number)
  return value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, '0')}`
}

function RecapPage() {
  const params = useSearchParams()
  const today = todayInBrazil()
  const requested = params.get('mes')
  const month = isRecapMonth(requested) ? requested : defaultRecapMonth(today)
  const { data, error, isValidating, mutate } = useSWR(['month-recap', month], () => getMonthRecap(month))
  // Só oferece o mês seguinte se ele já tiver fechamento.
  const next = nextOf(month)
  const nextMonth = next <= defaultRecapMonth(today) ? next : null

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-28">
      <header className="flex items-center gap-1">
        <BackButton fallbackHref="/" />
        <h1 className="text-lg font-bold tracking-tight text-white">Fechamento do mês</h1>
      </header>

      {error && !data ? (
        <section role="alert" className="surface flex flex-col gap-3 p-5">
          <p className="text-sm text-slate-200">Não foi possível montar o fechamento de {monthName(month)}.</p>
          <Button onClick={() => void mutate()} disabled={isValidating}>
            {isValidating ? 'Tentando...' : 'Tentar novamente'}
          </Button>
        </section>
      ) : !data ? (
        <div className="flex flex-col gap-3" role="status" aria-label="Montando o fechamento">
          <div className="skeleton h-72 rounded-[2rem]" />
          <div className="skeleton h-28" />
          <div className="skeleton h-28" />
        </div>
      ) : data.status === 'future' ? (
        <section className="surface p-5 text-sm text-slate-300">
          {monthName(month)} ainda não terminou. O fechamento fica pronto no último dia do mês 🌱
        </section>
      ) : (
        <MonthRecapView recap={data.recap} nextMonth={nextMonth} />
      )}
    </main>
  )
}

export default function FechamentoPage() {
  return (
    <Suspense>
      <RecapPage />
    </Suspense>
  )
}
