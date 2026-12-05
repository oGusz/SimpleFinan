import 'server-only'

import { unzipSync } from 'fflate'
import type { SupabaseClient } from '@supabase/supabase-js'

import { decodeLatin1 } from '@/lib/cvm'
import { buildFiiRows, FII_MONTHLY_URL } from '@/lib/fii'

const TIMEOUT_MS = 30_000
const UPSERT_CHUNK = 500
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01'])

async function downloadYear(year: number): Promise<{ geral: string; complemento: string } | null> {
  const response = await fetch(FII_MONTHLY_URL(year), { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
  // 404 é esperado no início de um ano novo, antes de a CVM publicar o arquivo.
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`CVM respondeu HTTP ${response.status} para o informe mensal de FIIs de ${year}`)
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()))
  const find = (pattern: RegExp) => {
    const name = Object.keys(files).find((file) => pattern.test(file))
    return name ? decodeLatin1(files[name]) : ''
  }
  const geral = find(/inf_mensal_fii_geral_\d{4}\.csv$/i)
  const complemento = find(/inf_mensal_fii_complemento_\d{4}\.csv$/i)
  return geral || complemento ? { geral, complemento } : null
}

export interface FiiSyncResult {
  status: 'ok' | 'sem_tabela' | 'pulado'
  funds: number
}

/**
 * Atualiza P/VP, segmento e histórico de valor patrimonial dos FIIs. A CVM publica o informe uma
 * vez por mês e reprocessa os arquivos por semana, então basta rodar às segundas (ou com a tabela
 * vazia). Usa o ano atual e o anterior para ter 12 meses de histórico.
 */
export async function syncFiiMonthly(admin: SupabaseClient, today: string): Promise<FiiSyncResult> {
  const { count, error: countError } = await admin.from('market_fii').select('ticker', { count: 'exact', head: true })
  if (countError) {
    if (MISSING_TABLE_CODES.has(countError.code ?? '')) return { status: 'sem_tabela', funds: 0 }
    throw countError
  }
  const isMonday = new Date(`${today}T12:00:00Z`).getUTCDay() === 1
  if (!isMonday && (count ?? 0) > 0) return { status: 'pulado', funds: count ?? 0 }

  const year = Number(today.slice(0, 4))
  const files = (await Promise.all([downloadYear(year - 1), downloadYear(year)])).filter((file) => file !== null)
  const rows = buildFiiRows(files)

  const now = new Date().toISOString()
  for (let start = 0; start < rows.length; start += UPSERT_CHUNK) {
    const chunk = rows.slice(start, start + UPSERT_CHUNK).map((row) => ({ ...row, updated_at: now }))
    const { error } = await admin.from('market_fii').upsert(chunk, { onConflict: 'ticker' })
    if (error) throw error
  }
  return { status: 'ok', funds: rows.length }
}
