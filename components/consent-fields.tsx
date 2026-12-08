'use client'

import Link from 'next/link'
import { CONSENT_FIELDS, type ConsentChoice } from '@/lib/consent'

const LINK = 'text-emerald-400 underline underline-offset-2'

function Checkbox({ name, checked, onChange, required, children }: {
  name: string
  checked: boolean
  onChange: (checked: boolean) => void
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-sm leading-snug text-slate-300">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        required={required}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-emerald-600"
      />
      <span>{children}</span>
    </label>
  )
}

/**
 * As três escolhas do cadastro: os documentos e a maioridade são obrigatórios; as novidades por e-mail
 * são opcionais e começam desmarcadas (LGPD art. 8º, § 4º: autorização genérica não vale).
 */
export function ConsentFields({ value, onChange }: { value: ConsentChoice; onChange: (value: ConsentChoice) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">Aceites</legend>
      <Checkbox name={CONSENT_FIELDS.terms} required checked={value.terms} onChange={(terms) => onChange({ ...value, terms })}>
        Li e aceito os{' '}
        <Link href="/termos" target="_blank" className={LINK}>Termos de Uso</Link> e a{' '}
        <Link href="/privacidade" target="_blank" className={LINK}>Política de Privacidade</Link>.
      </Checkbox>
      <Checkbox name={CONSENT_FIELDS.adult} required checked={value.adult} onChange={(adult) => onChange({ ...value, adult })}>
        Tenho 18 anos ou mais.
      </Checkbox>
      <Checkbox name={CONSENT_FIELDS.marketing} checked={value.marketing} onChange={(marketing) => onChange({ ...value, marketing })}>
        Quero receber novidades e ofertas do SimpleFinan por e-mail (opcional; dá para desligar em Perfil).
      </Checkbox>
    </fieldset>
  )
}

export const EMPTY_CONSENT: ConsentChoice = { terms: false, adult: false, marketing: false }
