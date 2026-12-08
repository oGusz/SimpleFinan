import 'server-only'

import { consentRecords, type ConsentChoice, type ConsentSource } from '@/lib/consent'
import { isMissingTableError } from '@/lib/finance-insights'
import { PRIVACY_VERSION, TERMS_VERSION } from '@/lib/legal'
import { createAdminClient } from '@/lib/supabase/admin'

type Admin = ReturnType<typeof createAdminClient>

/** O histórico é a prova detalhada; sem a tabela (migração ainda não rodada), fica só o último aceite na conta. */
async function appendRecords(admin: Admin, rows: ReturnType<typeof consentRecords>) {
  const { error } = await admin.from('consent_records').insert(rows)
  if (!error) return
  if (isMissingTableError(error)) {
    console.warn('[Aceite] Tabela consent_records ausente: rode lib/supabase/migration_consents.sql.')
    return
  }
  throw error
}

/**
 * Grava o aceite dos Termos, da Política e da maioridade, e a escolha sobre e-mails de novidades.
 * app_metadata só pode ser alterado pelo servidor, por isso a marca ali não pode ser forjada pela pessoa.
 */
export async function recordLegalConsent(userId: string, choice: ConsentChoice, source: ConsentSource) {
  const admin = createAdminClient()
  const acceptedAt = new Date().toISOString()

  await appendRecords(admin, consentRecords(userId, choice, source))

  const { data, error: readError } = await admin.auth.admin.getUserById(userId)
  if (readError || !data.user) throw readError ?? new Error('Conta não encontrada.')

  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: {
      ...data.user.app_metadata,
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      terms_accepted_at: acceptedAt,
      adult_confirmed_at: acceptedAt,
      marketing_opt_in: choice.marketing,
      marketing_updated_at: acceptedAt,
    },
  })
  if (error) throw error
}

/** Liga ou desliga os e-mails de novidades. Desligar vale na hora e é tão fácil quanto ligar. */
export async function recordMarketingChoice(userId: string, enabled: boolean, source: ConsentSource) {
  const admin = createAdminClient()

  await appendRecords(admin, [{ user_id: userId, kind: 'marketing', granted: enabled, version: null, source }])

  const { data, error: readError } = await admin.auth.admin.getUserById(userId)
  if (readError || !data.user) throw readError ?? new Error('Conta não encontrada.')

  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...data.user.app_metadata, marketing_opt_in: enabled, marketing_updated_at: new Date().toISOString() },
  })
  if (error) throw error
}
