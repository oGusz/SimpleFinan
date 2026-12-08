import Link from 'next/link'
import { LEGAL } from '@/lib/legal'
import { cn } from '@/lib/utils'

const LINK = 'inline-flex min-h-11 items-center text-emerald-400 underline underline-offset-2'

/**
 * Rodapé com os documentos e quem responde pelo app: nome, CNPJ, endereço e contato
 * (Decreto 7.962/2013, art. 2º) e o encarregado de dados (LGPD art. 41, § 1º).
 * Campos ainda vazios ficam de fora; scripts/check-release.mjs barra a publicação sem eles.
 */
export function LegalFooter({ className }: { className?: string }) {
  const company = [LEGAL.companyName, LEGAL.documentId].filter(Boolean).join(' · ')

  return (
    <footer className={cn('space-y-1 border-t border-slate-800 pt-3 text-xs leading-relaxed text-slate-400', className)}>
      <nav aria-label="Documentos" className="flex flex-wrap gap-x-4">
        <Link href="/termos" className={LINK}>Termos de Uso</Link>
        <Link href="/privacidade" className={LINK}>Política de Privacidade</Link>
        <Link href="/suporte" className={LINK}>Suporte</Link>
        <Link href="/excluir-conta" className={LINK}>Excluir conta</Link>
      </nav>
      {company && <p>{company}</p>}
      {LEGAL.address && <p>{LEGAL.address}</p>}
      {LEGAL.supportEmail && (
        <p>
          Contato:{' '}
          <a href={`mailto:${LEGAL.supportEmail}`} className="break-words underline underline-offset-2">
            {LEGAL.supportEmail}
          </a>
        </p>
      )}
      {LEGAL.privacyEmail && (
        <p>
          Encarregado de dados{LEGAL.dpoName ? ` (${LEGAL.dpoName})` : ''}:{' '}
          <a href={`mailto:${LEGAL.privacyEmail}`} className="break-words underline underline-offset-2">
            {LEGAL.privacyEmail}
          </a>
        </p>
      )}
    </footer>
  )
}
