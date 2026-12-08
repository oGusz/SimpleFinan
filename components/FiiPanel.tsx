'use client'

import { useMemo, useState, type ReactNode } from 'react'
import useSWR from 'swr'
import { Building2, CircleAlert } from 'lucide-react'
import { InvestmentDisclaimer } from '@/components/investment-disclaimer'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { Term } from '@/components/ui/term'
import { usePortfolio, type Asset } from '@/context/PortfolioContext'
import { benchmarks12mKey, type BenchmarksResponse } from '@/lib/benchmarks'
import { categoryOf } from '@/lib/contribution-plan'
import { buildFiiInsights, segmentConcentration, sortFiiInsights, type FiiFundsResponse, type FiiSort } from '@/lib/fii'
import { formatDate, formatMonthYear, formatPercent } from '@/lib/format'
import { isExchangeTicker } from '@/lib/tickers'
import { cn } from '@/lib/utils'

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

const SORTS: { id: FiiSort; label: string; explain: string }[] = [
  { id: 'below-target', label: 'Alvo', explain: 'Primeiro os fundos que estão mais abaixo do peso que você planejou para eles.' },
  { id: 'dividend-yield', label: 'DY', explain: 'Primeiro os fundos que mais pagaram proventos nos últimos 12 meses, em relação ao preço da cota.' },
  { id: 'pvp', label: 'P/VP', explain: 'Primeiro os fundos com a cota mais barata em relação ao valor dos bens do fundo.' },
  { id: 'weight', label: 'Peso', explain: 'Primeiro os fundos que ocupam a menor parte do que você tem em FIIs.' },
]

const SORT_TERMS: Record<FiiSort, 'target' | 'dy' | 'pvp' | 'weight'> = {
  'below-target': 'target',
  'dividend-yield': 'dy',
  pvp: 'pvp',
  weight: 'weight',
}

const ratio = (value: number | null) => (value === null ? '—' : value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

function Stat({ label, value, note }: { label: ReactNode; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-400">{label}</dt>
      <dd className="text-sm font-semibold text-white">{value}</dd>
      {note && <dd className="text-[11px] text-slate-400">{note}</dd>}
    </div>
  )
}

export function FiiPanel({ assets }: { assets: Asset[] }) {
  const { isLoaded, isSynced, loadError } = usePortfolio()
  const fiis = useMemo(
    () => assets.filter((asset) => isExchangeTicker(asset.ticker) && categoryOf(asset) === 'Fundos imobiliários' && asset.quantity > 0),
    [assets],
  )
  const settled = isLoaded && (isSynced || loadError)
  const fiiTickers = useMemo(() => [...new Set(fiis.map((asset) => asset.ticker))].sort().join(','), [fiis])
  const closesKey = useMemo(() => benchmarks12mKey(assets.filter((asset) => isExchangeTicker(asset.ticker)).map((asset) => asset.ticker)), [assets])

  const { data: funds, error: fundsError } = useSWR(settled && fiiTickers ? `/api/fii?tickers=${fiiTickers}` : null, fetchJson<FiiFundsResponse>, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  const { data: benchmarks, error: benchmarksError } = useSWR(settled && fiiTickers ? closesKey : null, fetchJson<BenchmarksResponse>, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })

  const [sort, setSort] = useState<FiiSort>('below-target')
  const [showUnchanged, setShowUnchanged] = useState(false)

  const insights = useMemo(() => {
    const byTicker = new Map((funds?.funds ?? []).map((fund) => [fund.ticker, fund]))
    return buildFiiInsights(fiis, byTicker, benchmarks?.tickerCloses ?? {})
  }, [fiis, funds, benchmarks])

  if (fiis.length === 0) return null

  const hasTargets = insights.some((item) => item.target !== null)
  const options = SORTS.filter((option) =>
    option.id === 'below-target' ? hasTargets : option.id === 'pvp' ? insights.some((item) => item.pvp !== null) : true,
  )
  const activeSort = options.some((option) => option.id === sort) ? sort : 'weight'
  const changed = insights.filter((item) => item.alerts.length > 0)
  const unchangedCount = insights.length - changed.length
  const sorted = sortFiiInsights(showUnchanged ? insights : changed, activeSort)
  const hasPvp = insights.some((item) => item.pvp !== null)
  const calmParts = [
    'os proventos estão dentro da média',
    hasPvp ? 'o P/VP está perto do habitual' : null,
    hasTargets ? 'os pesos estão perto do alvo' : null,
  ].filter(Boolean) as string[]
  const calmSummary = calmParts.length > 1 ? `${calmParts.slice(0, -1).join(', ')} e ${calmParts.at(-1)}` : calmParts[0]
  const loadingData = (!funds && !fundsError) || (!benchmarks && !benchmarksError)
  const concentration = segmentConcentration(insights)
  const referenceMonth = funds?.funds
    .map((fund) => fund.reference_month)
    .sort()
    .at(-1)

  return (
    <section aria-labelledby="painel-fiis" className="surface flex w-full flex-col gap-4 p-4">
      <div className="flex flex-col gap-1">
        <h2 id="painel-fiis" className="flex items-center gap-2 text-lg font-bold text-white">
          <Building2 className="size-5 text-emerald-400" aria-hidden="true" />
          Seus FIIs
        </h2>
        <p className="text-sm text-slate-400">Mostra só os fundos em que algo mudou. A decisão de onde investir é sua.</p>
      </div>

      {loadingData && changed.length === 0 ? (
        <div role="status" aria-label="Carregando dados dos FIIs" className="h-20 skeleton" />
      ) : changed.length === 0 && !showUnchanged ? (
        <p className="rounded-xl bg-slate-950/60 px-3 py-3 text-sm text-slate-300">
          Nada mudou nos seus {insights.length === 1 ? 'FII' : `${insights.length} FIIs`}: {calmSummary}.
        </p>
      ) : null}

      {sorted.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-slate-400">Ordenar por</p>
          <SegmentedControl label="Ordenar FIIs" options={options} value={activeSort} onChange={setSort} />
          <p className="text-xs text-slate-300">
            {SORTS.find((option) => option.id === activeSort)?.explain}{' '}
            <Term id={SORT_TERMS[activeSort]}>
              <span className="text-slate-400">O que é {SORTS.find((option) => option.id === activeSort)?.label}?</span>
            </Term>
          </p>
        </div>
      )}

      {concentration && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {formatPercent(concentration.percent, { digits: 0 })} dos seus FIIs são de {concentration.segment.toLowerCase()}.
        </p>
      )}

      {sorted.length > 0 && (
        <ul className="flex flex-col gap-2">
          {sorted.map((item) => (
            <li key={item.ticker} className="animate-in fade-in flex flex-col gap-2.5 rounded-xl bg-slate-950/60 p-3 duration-300">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">{item.ticker}</p>
                  {item.segment && <p className="truncate text-xs text-slate-400">{item.segment}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold text-white">{formatPercent(item.weight)}</p>
                  <p className="text-[11px] text-slate-400">
                    <Term id={item.target === null ? 'weight' : 'target'} align="end">
                      {item.target === null ? 'dos seus FIIs' : `alvo ${formatPercent(item.target)}`}
                    </Term>
                  </p>
                </div>
              </div>

              {item.target !== null && (
                <div aria-hidden="true" className="relative h-1.5 w-full rounded-full bg-slate-900">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-700"
                    style={{ width: `${Math.min(100, item.weight)}%` }}
                  />
                  <div className="absolute top-[-3px] h-3 w-0.5 rounded bg-slate-300" style={{ left: `${Math.min(100, item.target)}%` }} />
                </div>
              )}

              <dl className="grid grid-cols-3 gap-2">
                <Stat label={<Term id="dy">DY 12m</Term>} value={item.dividendYield === null ? '—' : formatPercent(item.dividendYield)} />
                <Stat
                  label={<Term id="pvp">P/VP</Term>}
                  value={ratio(item.pvp)}
                  note={item.pvpAverage !== null ? `costuma ficar em ${ratio(item.pvpAverage)}` : undefined}
                />
                <Stat
                  label={
                    <Term id="lastDividend" align="end">
                      Último provento
                    </Term>
                  }
                  value={item.lastDividendChange === null ? '—' : formatPercent(item.lastDividendChange, { signed: true, digits: 0 })}
                  note={item.lastDividendDate ? `vs. a média · pago ${formatDate(item.lastDividendDate)}` : undefined}
                />
              </dl>

              {item.alerts.length > 0 && (
                <ul className="flex flex-col gap-1 border-t border-slate-800 pt-2">
                  {item.alerts.map((alert) => (
                    <li key={alert} className="flex items-start gap-1.5 text-xs text-amber-200">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
                      {alert}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {unchangedCount > 0 && !(loadingData && changed.length === 0) && (
        <button
          type="button"
          onClick={() => setShowUnchanged((value) => !value)}
          aria-expanded={showUnchanged}
          className="min-h-11 cursor-pointer self-start text-sm font-medium text-emerald-400 hover:text-emerald-300"
        >
          {showUnchanged
            ? 'Mostrar só os que mudaram'
            : changed.length === 0
              ? `Ver os números de ${insights.length === 1 ? 'seu FII' : `todos os ${insights.length}`}`
              : `Ver também ${unchangedCount === 1 ? 'o fundo' : `os ${unchangedCount} fundos`} sem mudança`}
        </button>
      )}

      <div className="flex flex-col gap-1 border-t border-slate-800 pt-3">
        <p className="text-xs text-slate-400">
          {funds?.status === 'unavailable' || !referenceMonth
            ? 'P/VP e segmento aparecem quando sair o relatório mensal que os fundos enviam à CVM.'
            : `P/VP e segmento vêm do relatório mensal que os fundos enviam à CVM (${formatMonthYear(Number(referenceMonth.slice(0, 4)), Number(referenceMonth.slice(5, 7)))}). DY e proventos são dos últimos 12 meses.`}
        </p>
        <InvestmentDisclaimer />
      </div>
    </section>
  )
}
