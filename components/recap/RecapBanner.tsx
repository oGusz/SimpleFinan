'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Sparkles, X } from 'lucide-react'
import { featuredRecapMonth, monthName } from '@/lib/month-recap'
import { safeGet, safeSet } from '@/lib/safe-storage'

const DISMISS_KEY = (month: string) => `simplefinan:recap-dismissed:${month}`

/** No último dia do mês e na primeira semana do seguinte, o início chama para o fechamento. */
export function RecapBanner({ today }: { today: string }) {
  const month = featuredRecapMonth(today)
  // Lido depois da montagem: no servidor não há armazenamento e a tela sairia diferente.
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(Boolean(month) && !safeGet(DISMISS_KEY(month as string)))
  }, [month])

  if (!month || !visible) return null
  const name = monthName(month)

  return (
    <div className="relative flex items-center gap-1 overflow-hidden rounded-2xl border border-[#FFC857]/30 bg-gradient-to-r from-[#FFC857]/15 to-transparent">
      <Link href={`/fechamento?mes=${month}`} className="flex min-h-14 flex-1 items-center gap-3 px-4 py-3">
        <Sparkles className="size-5 shrink-0 text-amber-300" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-sm text-slate-200">
          <b className="font-semibold text-white">Seu fechamento de {name} está pronto.</b> Veja quanto sobrou e o que cresceu.
        </span>
        <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
      </Link>
      <button
        type="button"
        onClick={() => {
          safeSet(DISMISS_KEY(month), '1')
          setVisible(false)
        }}
        aria-label="Dispensar o aviso do fechamento"
        className="mr-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-400 hover:text-white"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
