import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

import { parseTreasuryCsv, TREASURY_CSV_URL } from '@/lib/treasury'

// O arquivo traz o histórico inteiro desde 2002 e passa de 10 MB.
const TIMEOUT_MS = 40_000
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01'])

export interface TreasurySyncResult {
  status: 'ok' | 'sem_tabela' | 'sem_dados'
  titles: number
  baseDate: string | null
}

/** Troca as taxas guardadas pelas do dia mais recente do arquivo do Tesouro Transparente. */
export async function syncTreasuryRates(admin: SupabaseClient): Promise<TreasurySyncResult> {
  const { error: probeError } = await admin.from('market_treasury').select('kind', { head: true, count: 'exact' })
  if (probeError) {
    if (MISSING_TABLE_CODES.has(probeError.code ?? '')) return { status: 'sem_tabela', titles: 0, baseDate: null }
    throw probeError
  }

  const response = await fetch(TREASURY_CSV_URL, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
  if (!response.ok) throw new Error(`Tesouro Transparente respondeu HTTP ${response.status}`)
  // O arquivo vem em ISO-8859-1, como os da CVM.
  const text = new TextDecoder('latin1').decode(new Uint8Array(await response.arrayBuffer()))
  const titles = parseTreasuryCsv(text)
  // Arquivo vazio ou com layout novo: mantém as taxas antigas em vez de apagar tudo.
  if (titles.length === 0) return { status: 'sem_dados', titles: 0, baseDate: null }

  const now = new Date().toISOString()
  const { error } = await admin.from('market_treasury').upsert(
    titles.map((title) => ({ ...title, updated_at: now })),
    { onConflict: 'kind,maturity' },
  )
  if (error) throw error
  const baseDate = titles[0].base_date
  // Título que saiu da prateleira não pode continuar aparecendo com taxa velha.
  const { error: pruneError } = await admin.from('market_treasury').delete().lt('base_date', baseDate)
  if (pruneError) console.error('[Tesouro] Falha ao apagar taxas antigas:', pruneError.code)

  return { status: 'ok', titles: titles.length, baseDate }
}
