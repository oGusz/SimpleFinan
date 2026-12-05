import { NextResponse } from 'next/server'
import { annualFromDaily, type RatesResponse } from '@/lib/fixed-income'
import { fetchSgsDaily } from '@/lib/market-data'
import { consumeRateLimit, rateLimitKey } from '@/lib/rate-limit'
import { createClient } from '@/lib/supabase/server'

const MAX_REQUESTS_PER_HOUR = 60
// Séries do BCB: 12 = CDI (% ao dia), 432 = meta Selic definida pelo Copom (% ao ano).
const CDI_DAILY = 12
const SELIC_TARGET = 432


function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
}

export async function GET() {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  const userId = auth?.claims.sub
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const allowed = await consumeRateLimit(rateLimitKey('rates', userId), MAX_REQUESTS_PER_HOUR, 3600)
  if (!allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })

  // Duas semanas cobrem feriados e fins de semana sem novo valor.
  const range = { de: isoDaysAgo(15), ate: isoDaysAgo(0) }
  const [cdi, selic] = await Promise.all([fetchSgsDaily(CDI_DAILY, range), fetchSgsDaily(SELIC_TARGET, range)])
  const lastCdi = cdi.status === 'ok' ? cdi.data.at(-1) : undefined
  const lastSelic = selic.status === 'ok' ? selic.data.at(-1) : undefined

  const body: RatesResponse = {
    status: lastCdi || lastSelic ? 'ok' : 'unavailable',
    cdi: lastCdi ? Math.round(annualFromDaily(lastCdi.rate) * 100) / 100 : null,
    selic: lastSelic ? lastSelic.rate : null,
    cdiDate: lastCdi?.date ?? null,
    selicDate: lastSelic?.date ?? null,
  }
  return NextResponse.json(body)
}
