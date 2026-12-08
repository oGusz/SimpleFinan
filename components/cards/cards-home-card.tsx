'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { ChevronRight, CreditCard } from 'lucide-react'

import { getCardsOverview } from '@/app/actions/cards'
import { CARDS_KEY } from '@/lib/credit-cards'
import { formatBRL } from '@/lib/format'

const money = (value: number) => formatBRL(value).replace(/,00$/, '')

/**
 * Atalho para a tela Cartões, com o estado da fatura aberta.
 * `ready` espera o painel terminar, porque o limite ideal lê as contas do mês e criaria a recorrente em dobro.
 */
export function CardsHomeCard({ ready }: { ready: boolean }) {
  const { data } = useSWR(ready ? CARDS_KEY : null, () => getCardsOverview(), { revalidateOnFocus: false })

  if (!data || data.status === 'setup-db') return null

  let title = 'Até quanto posso usar o cartão?'
  let detail = 'Cadastre seu cartão e veja o limite que deixa dinheiro no fim do mês.'
  let tone = 'text-emerald-400'

  const { overview } = data
  if (overview.cards.length > 0) {
    const over = overview.cards.filter((card) => card.tone === 'over')
    const warning = overview.cards.filter((card) => card.tone === 'warning')
    if (overview.overIdeal > 0 || over.length > 0) {
      title = over.length > 0 ? `${over.map((card) => card.card.name).join(' e ')} passou do teto` : 'As faturas passam do limite ideal'
      tone = 'text-rose-400'
    } else if (warning.length > 0) {
      title = `${warning.map((card) => card.card.name).join(' e ')} perto do teto`
      tone = 'text-amber-300'
    } else {
      title = 'Os cartões estão dentro do teto'
    }
    detail = `Faturas abertas: ${money(overview.openTotal)}${overview.ideal ? ` de ${money(overview.ideal.value)} ideais` : ''}.`
  }

  return (
    <Link href="/cartoes" className="flex items-center gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
      <CreditCard className={`size-6 shrink-0 ${tone}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{title}</span>
        <span className="block text-xs text-slate-400">{detail}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
    </Link>
  )
}
