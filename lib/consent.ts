// Regras do aceite dos documentos legais, compartilhadas entre o cadastro, a tela /aceite e o middleware.
// Sem dependência do servidor: o middleware roda no Edge e o formulário roda no navegador.
import { PRIVACY_VERSION, TERMS_VERSION } from '@/lib/legal'

/** Nomes dos campos nos formulários de cadastro e de /aceite. */
export const CONSENT_FIELDS = {
  terms: 'accept_terms',
  adult: 'confirm_adult',
  marketing: 'accept_marketing',
} as const

export type ConsentSource = 'signup' | 'gate' | 'profile' | 'email'

export interface ConsentChoice {
  /** Termos de Uso e Política de Privacidade, aceitos juntos. */
  terms: boolean
  /** Declaração de ter 18 anos ou mais. */
  adult: boolean
  /** Novidades e ofertas por e-mail: opcional e desmarcado por padrão (LGPD art. 8º, § 4º). */
  marketing: boolean
}

/** Caixa marcada chega como 'on'; desmarcada não chega. */
export function readConsentForm(formData: FormData): ConsentChoice {
  const checked = (name: string) => formData.get(name) === 'on'
  return {
    terms: checked(CONSENT_FIELDS.terms),
    adult: checked(CONSENT_FIELDS.adult),
    marketing: checked(CONSENT_FIELDS.marketing),
  }
}

export const ADULT_ONLY_MESSAGE = 'O SimpleFinan é só para maiores de 18 anos.'

export function consentError(choice: ConsentChoice): string | null {
  if (!choice.terms) return 'Para continuar, aceite os Termos de Uso e a Política de Privacidade.'
  if (!choice.adult) return ADULT_ONLY_MESSAGE
  return null
}

/** Marca guardada em app_metadata, que só o servidor grava e que chega ao middleware dentro do token. */
export interface LegalConsentMetadata {
  terms_version?: unknown
  privacy_version?: unknown
  marketing_opt_in?: unknown
}

/** Verdadeiro quando a conta ainda não aceitou a versão atual dos Termos e da Política. */
export function needsLegalConsent(appMetadata: LegalConsentMetadata | null | undefined) {
  return appMetadata?.terms_version !== TERMS_VERSION || appMetadata?.privacy_version !== PRIVACY_VERSION
}

export interface ConsentRecord {
  user_id: string
  kind: 'terms' | 'privacy' | 'adult' | 'marketing'
  granted: boolean
  version: string | null
  source: ConsentSource
}

/** Uma linha por item aceito: a data e a hora são gravadas pelo banco, não por quem envia. */
export function consentRecords(userId: string, choice: ConsentChoice, source: ConsentSource): ConsentRecord[] {
  return [
    { user_id: userId, kind: 'terms', granted: choice.terms, version: TERMS_VERSION, source },
    { user_id: userId, kind: 'privacy', granted: choice.terms, version: PRIVACY_VERSION, source },
    { user_id: userId, kind: 'adult', granted: choice.adult, version: null, source },
    { user_id: userId, kind: 'marketing', granted: choice.marketing, version: null, source },
  ]
}

/** Caminhos que abrem sem o aceite: a própria tela, os documentos e o que não é página. */
export function isConsentExempt(pathname: string) {
  return ['/aceite', '/api', '/auth', '/privacidade', '/termos', '/sobre', '/suporte', '/excluir-conta', '/login'].some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  )
}
