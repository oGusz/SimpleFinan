'use server'

import { createClient } from '@/lib/supabase/server'
import { isMissingTableError } from '@/lib/finance-insights'

const FEATURE = 'open_finance'
const UNAVAILABLE = 'A lista de espera não está disponível agora.'

export interface WaitlistStatus {
  joined: boolean
  error?: string
}

async function getUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  return { supabase, user: error ? null : user }
}

/** Se a pessoa já pediu a conexão automática com bancos. */
export async function getBankWaitlistStatus(): Promise<WaitlistStatus> {
  const { supabase, user } = await getUser()
  if (!user) return { joined: false, error: 'Usuário não autenticado' }

  const { data, error } = await supabase
    .from('feature_waitlist')
    .select('feature')
    .eq('user_id', user.id)
    .eq('feature', FEATURE)
    .maybeSingle()
  if (error) {
    if (!isMissingTableError(error)) console.error('[Lista de espera] Falha ao consultar:', error)
    return { joined: false, error: UNAVAILABLE }
  }
  return { joined: Boolean(data) }
}

export async function setBankWaitlist(join: boolean): Promise<WaitlistStatus> {
  const { supabase, user } = await getUser()
  if (!user) return { joined: !join, error: 'Usuário não autenticado' }

  const { error } = join
    ? await supabase
        .from('feature_waitlist')
        .upsert({ user_id: user.id, feature: FEATURE }, { onConflict: 'user_id,feature', ignoreDuplicates: true })
    : await supabase.from('feature_waitlist').delete().eq('user_id', user.id).eq('feature', FEATURE)
  if (error) {
    if (!isMissingTableError(error)) console.error('[Lista de espera] Falha ao gravar:', error)
    return { joined: !join, error: UNAVAILABLE }
  }
  return { joined: join }
}
