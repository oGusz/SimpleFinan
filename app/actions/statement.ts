'use server'

import * as Sentry from '@sentry/nextjs'
import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { userHasPremium } from '@/lib/pluggy/server'
import { consumeRateLimit, rateLimitKey } from '@/lib/rate-limit'
import {
  FILE_IMPORT_PREFIX,
  MAX_STATEMENT_CHARS,
  parseStatement,
  StatementError,
  toImportedRows,
} from '@/lib/statement-import'

const CHUNK_SIZE = 500

export type ImportStatementResult =
  | {
      success: true
      batchId: string
      imported: number
      duplicates: number
      skippedRows: number
      income: number
      expense: number
      firstDate: string
      lastDate: string
    }
  | { success?: false; error: string }

export interface ImportedStatus {
  count: number
  error?: string
}

async function getUser() {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  return { supabase, user: error ? null : user }
}

/**
 * Importa um extrato OFX ou CSV para o Extrato do Premium. O conteúdo chega como texto: o cliente
 * já decodificou o arquivo (UTF-8 ou Windows-1252, comum nos OFX dos bancos).
 */
export async function importStatement(content: string): Promise<ImportStatementResult> {
  try {
    const { user } = await getUser()
    if (!user) return { error: 'Usuário não autenticado' }
    if (typeof content !== 'string' || content.length > MAX_STATEMENT_CHARS) {
      return { error: 'Arquivo grande demais. Exporte um período menor.' }
    }
    if (!(await userHasPremium(user.id))) return { error: 'A importação de extrato faz parte do plano Premium.' }
    if (!(await consumeRateLimit(rateLimitKey('statement-import', user.id), 30, 3600))) {
      return { error: 'Muitas importações em pouco tempo. Aguarde um pouco e tente novamente.' }
    }

    const parsed = parseStatement(content)
    const batchId = randomUUID()
    const rows = toImportedRows(parsed.entries, user.id, batchId)

    // A escrita em synced_transactions é só do servidor (RLS de leitura).
    const admin = createAdminClient()
    let imported = 0
    for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
      const { data, error } = await admin
        .from('synced_transactions')
        .upsert(rows.slice(start, start + CHUNK_SIZE), {
          onConflict: 'user_id,pluggy_transaction_id',
          ignoreDuplicates: true,
        })
        .select('id')
      if (error) throw error
      imported += data?.length ?? 0
    }

    const dates = parsed.entries.map((entry) => entry.date).sort()
    const round = (value: number) => Math.round(value * 100) / 100
    revalidatePath('/extrato')
    return {
      success: true,
      batchId,
      imported,
      duplicates: rows.length - imported,
      skippedRows: parsed.skippedRows,
      income: round(parsed.entries.filter((entry) => entry.amount > 0).reduce((sum, entry) => sum + entry.amount, 0)),
      expense: round(parsed.entries.filter((entry) => entry.amount < 0).reduce((sum, entry) => sum - entry.amount, 0)),
      firstDate: dates[0],
      lastDate: dates[dates.length - 1],
    }
  } catch (error) {
    if (error instanceof StatementError) return { error: error.message }
    console.error('[Extrato] Falha ao importar arquivo:', error)
    Sentry.captureException(error)
    return { error: 'Não foi possível importar o extrato. Tente novamente.' }
  }
}

/** Quantos lançamentos vieram de arquivos: decide se o botão de apagar aparece. */
export async function getImportedStatus(): Promise<ImportedStatus> {
  const { supabase, user } = await getUser()
  if (!user) return { count: 0, error: 'Usuário não autenticado' }

  const { count, error } = await supabase
    .from('synced_transactions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .like('item_id', `${FILE_IMPORT_PREFIX}%`)
  if (error) {
    console.error('[Extrato] Falha ao contar importações:', error)
    return { count: 0, error: 'Não foi possível consultar as importações.' }
  }
  return { count: count ?? 0 }
}

/**
 * Apaga o que veio de arquivos: uma importação (batchId, para desfazer) ou todas.
 * Disponível sem Premium: os dados continuam sendo da pessoa.
 */
export async function deleteImportedStatements(batchId?: string): Promise<{ success?: boolean; error?: string }> {
  try {
    const { user } = await getUser()
    if (!user) return { error: 'Usuário não autenticado' }
    if (batchId !== undefined && !/^[0-9a-f-]{36}$/.test(batchId)) return { error: 'Importação inválida.' }

    let query = createAdminClient().from('synced_transactions').delete().eq('user_id', user.id)
    query = batchId
      ? query.eq('item_id', `${FILE_IMPORT_PREFIX}${batchId}`)
      : query.like('item_id', `${FILE_IMPORT_PREFIX}%`)
    const { error } = await query
    if (error) throw error

    revalidatePath('/extrato')
    return { success: true }
  } catch (error) {
    console.error('[Extrato] Falha ao apagar importações:', error)
    Sentry.captureException(error)
    return { error: 'Não foi possível apagar os extratos importados.' }
  }
}
