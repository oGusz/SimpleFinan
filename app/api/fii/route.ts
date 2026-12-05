import { NextResponse } from 'next/server'
import type { FiiFundsResponse } from '@/lib/fii'
import { consumeRateLimit, rateLimitKey } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'
import { parseExchangeTickers } from '@/lib/tickers'

const MAX_TICKERS = 50
const MAX_REQUESTS_PER_HOUR = 60
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01'])

export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const { tickers } = parseExchangeTickers(searchParams.get('tickers'), MAX_TICKERS)
  if (tickers.length === 0) return NextResponse.json({ status: 'ok', funds: [] } satisfies FiiFundsResponse)

  const allowed = await consumeRateLimit(rateLimitKey('fii', userId), MAX_REQUESTS_PER_HOUR, 3600)
  if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })

  const { data, error } = await supabase
    .from('market_fii')
    .select('ticker, name, segment, reference_month, vp_per_share, vp_history')
    .in('ticker', tickers)
  if (error) {
    if (MISSING_TABLE_CODES.has(error.code ?? '')) return NextResponse.json({ status: 'unavailable', funds: [] } satisfies FiiFundsResponse)
    console.error('[FII] Falha ao ler dados:', error.code)
    return NextResponse.json({ error: 'Falha ao carregar' }, { status: 502 })
  }

  const funds = (data ?? []).map((row) => ({
    ticker: row.ticker,
    name: row.name,
    segment: row.segment,
    reference_month: row.reference_month,
    vp_per_share: row.vp_per_share === null ? null : Number(row.vp_per_share),
    vp_history: (row.vp_history ?? {}) as Record<string, number>,
  }))
  return NextResponse.json({ status: 'ok', funds } satisfies FiiFundsResponse)
}
