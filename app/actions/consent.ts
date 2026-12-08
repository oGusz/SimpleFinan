'use server'

import { consentError, readConsentForm } from '@/lib/consent'
import { recordLegalConsent, recordMarketingChoice } from '@/lib/consent-server'
import { createClient } from '@/lib/supabase/server'

const SAVE_FAILED = 'Não foi possível salvar agora. Verifique a conexão e tente de novo.'

/** Tela /aceite: quem entrou pelo Google ou Facebook, ou quem aceitou uma versão anterior dos documentos. */
export async function acceptLegalTerms(formData: FormData) {
  const choice = readConsentForm(formData)
  const invalid = consentError(choice)
  if (invalid) return { error: invalid }

  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return { error: 'Sua sessão expirou. Entre de novo para continuar.' }

  try {
    await recordLegalConsent(user.id, choice, 'gate')
  } catch (error) {
    console.error('[Aceite] Falha ao gravar o aceite:', error)
    return { error: SAVE_FAILED }
  }
  return { success: true }
}

export async function setMarketingConsent(enabled: boolean) {
  if (typeof enabled !== 'boolean') return { error: SAVE_FAILED }

  const supabase = await createClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return { error: 'Sua sessão expirou. Entre de novo para continuar.' }

  try {
    await recordMarketingChoice(user.id, enabled, 'profile')
  } catch (error) {
    console.error('[Aceite] Falha ao gravar a escolha de novidades:', error)
    return { error: SAVE_FAILED }
  }
  return { success: true }
}
