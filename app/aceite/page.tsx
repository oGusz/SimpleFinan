'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, Loader2 } from 'lucide-react'
import { acceptLegalTerms } from '@/app/actions/consent'
import { logout } from '@/app/actions/auth'
import { ConsentFields, EMPTY_CONSENT } from '@/components/consent-fields'
import { LegalFooter } from '@/components/legal-footer'
import { createClient } from '@/lib/supabase/client'

/** Só caminhos do próprio app: "//site" ou "https://" levariam a pessoa para fora depois do aceite. */
function safeNext(raw: string | null) {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/aceite') ? raw : '/'
}

export default function AceitePage() {
  const [consent, setConsent] = useState(EMPTY_CONSENT)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // Quem já aceitou uma versão anterior vê que os documentos mudaram; quem chega do Google, um boas-vindas.
  const [isUpdate, setIsUpdate] = useState(false)

  useEffect(() => {
    createClient()
      .auth.getSession()
      .then(({ data }) => setIsUpdate(Boolean(data.session?.user.app_metadata?.terms_version)))
      .catch(() => {})
  }, [])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const result = await acceptLegalTerms(new FormData(event.currentTarget))
      if (result.error) {
        setError(result.error)
        setSaving(false)
        return
      }
      // O middleware lê o aceite de dentro do token: sem renovar a sessão, ele mandaria a pessoa de volta para cá.
      await createClient().auth.refreshSession()
      window.location.replace(safeNext(new URLSearchParams(window.location.search).get('next')))
    } catch {
      setError('Não foi possível salvar agora. Verifique a conexão e tente de novo.')
      setSaving(false)
    }
  }

  const handleLeave = async () => {
    setLeaving(true)
    try {
      await logout()
    } catch {
      // logout termina com redirect, que chega aqui como exceção: a navegação continua.
      window.location.assign('/login')
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-5 px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-sm text-slate-300">
      <div className="space-y-2 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logo.svg" alt="" className="mx-auto h-12 w-12" />
        <h1 className="text-xl font-bold text-white">
          {isUpdate ? 'Atualizamos os Termos e a Política' : 'Antes de começar'}
        </h1>
        <p className="leading-relaxed">
          {isUpdate
            ? 'Leia os documentos atualizados e confirme para continuar usando o SimpleFinan.'
            : 'Confirme os itens abaixo para usar o SimpleFinan.'}
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-rose-400">
          <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <ConsentFields value={consent} onChange={setConsent} />
        <button
          type="submit"
          disabled={saving || leaving || !consent.terms || !consent.adult}
          aria-busy={saving}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-semibold text-white transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {saving && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}
          {saving ? 'Salvando...' : 'Continuar'}
        </button>
      </form>

      <div className="space-y-1 text-center text-xs leading-relaxed text-slate-400">
        <p>Se não concordar, você pode sair ou excluir sua conta e seus dados.</p>
        <div className="flex justify-center gap-4">
          <button type="button" onClick={handleLeave} disabled={leaving} className="min-h-11 underline disabled:opacity-50">
            {leaving ? 'Saindo...' : 'Sair'}
          </button>
          <Link href="/excluir-conta" className="inline-flex min-h-11 items-center underline">Como excluir a conta</Link>
        </div>
      </div>

      <LegalFooter />
    </main>
  )
}
