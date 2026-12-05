'use client'

import { useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { Check, FileUp, Loader2, Zap } from 'lucide-react'

import { getBankWaitlistStatus, setBankWaitlist } from '@/app/actions/waitlist'

/** Conexão automática com bancos desligada: mede a demanda e aponta para a importação por arquivo. */
export function BankWaitlist({ canImport }: { canImport: boolean }) {
  const { data, mutate } = useSWR(['bank-waitlist'], () => getBankWaitlistStatus())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const joined = data?.joined === true

  const toggle = async () => {
    setBusy(true)
    setError(null)
    const result = await setBankWaitlist(!joined)
    setBusy(false)
    if (result.error) setError(result.error)
    else mutate(result, { revalidate: false })
  }

  return (
    <section className="space-y-4 rounded-2xl border border-emerald-500/30 bg-emerald-950/30 p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10">
          <Zap className="h-5 w-5 text-emerald-400" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-white">Conexão automática com bancos</h2>
          <p className="text-xs text-slate-400">Em breve no SimpleFinan</p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-300">
        Estamos preparando a conexão via Open Finance, para o extrato chegar sozinho. Entre na lista e avisamos
        quando estiver disponível.
      </p>

      {joined ? (
        <div className="space-y-2">
          <p role="status" className="flex items-center gap-2 text-sm font-medium text-emerald-300">
            <Check className="h-4 w-4" aria-hidden="true" />
            Você está na lista de espera.
          </p>
          <button
            type="button"
            onClick={toggle}
            disabled={busy}
            className="min-h-11 cursor-pointer text-xs text-slate-400 underline disabled:opacity-50"
          >
            Sair da lista
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={toggle}
          disabled={busy || !data}
          className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Quero conectar meus bancos
        </button>
      )}

      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}

      <Link
        href={canImport ? '/extrato' : '/planos'}
        className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-700 text-sm font-medium text-slate-200"
      >
        <FileUp className="h-4 w-4" aria-hidden="true" />
        {canImport ? 'Enquanto isso, importe o extrato do seu banco' : 'Ver o que o Premium já faz'}
      </Link>
    </section>
  )
}
