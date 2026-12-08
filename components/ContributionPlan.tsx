'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import useSWR from 'swr'
import { ArrowRight, Compass, Wallet } from 'lucide-react'
import { getGoals } from '@/app/actions/finance'
import { InvestmentDisclaimer } from '@/components/investment-disclaimer'
import { EmptyState } from '@/components/ui/empty-state'
import { Field, fieldControlClass } from '@/components/ui/field'
import { MoneyInput } from '@/components/ui/money-input'
import { Term } from '@/components/ui/term'
import { useToast } from '@/components/ui/toast'
import { UNAVAILABLE_ERROR, usePortfolio, type Asset } from '@/context/PortfolioContext'
import { ASSET_CATEGORIES, CATEGORY_COLORS, type AssetCategory } from '@/lib/asset-classification'
import { benchmarks12mKey, buildCompositionSeries, type BenchmarkId, type BenchmarksResponse } from '@/lib/benchmarks'
import {
  annualize,
  buildScenarios,
  categoryOf,
  currentAllocation,
  isBoughtInShares,
  monthlyIncome,
  monthsUntilIncome,
  planContribution,
  projectWealth,
  resolveClassTargets,
  type ClassTargets,
  type Scenario,
} from '@/lib/contribution-plan'
import { formatBRL, formatBRLCompact, formatPercent, plural } from '@/lib/format'
import { isIncomeGoal } from '@/lib/goal-categories'
import { parseDecimalInput } from '@/lib/parse-number'
import { safeGet, safeSet } from '@/lib/safe-storage'
import { isExchangeTicker } from '@/lib/tickers'
import { cn } from '@/lib/utils'

const MONTHLY_KEY = '@simplefinan:plan-monthly'
const INCOME_KEY = '@simplefinan:plan-target-income'
const TARGETS_KEY = '@simplefinan:plan-class-targets'

const YEAR_OPTIONS = [5, 10, 20, 30]
const EXTRA_CONTRIBUTION = 200
const CARD = 'surface flex w-full flex-col gap-4 p-4'
const BASIC_CLASSES: AssetCategory[] = ['Ações', 'Fundos imobiliários', 'Renda fixa', 'ETFs']

const SCENARIO_COLORS: Record<Scenario['id'], string> = {
  ipca: '#94a3b8',
  cdi: '#22d3ee',
  portfolio: '#10b981',
}

// ---------------------------------------------------------------------------------------------
// Estado guardado no aparelho

function readNumber(key: string) {
  const value = Number(safeGet(key))
  return Number.isFinite(value) && value > 0 ? value : null
}

function readTargets(): ClassTargets | null {
  try {
    const parsed = JSON.parse(safeGet(TARGETS_KEY) ?? 'null')
    if (!parsed || typeof parsed !== 'object') return null
    const entries = Object.entries(parsed).filter(
      ([key, value]) => (ASSET_CATEGORIES as readonly string[]).includes(key) && typeof value === 'number' && value > 0,
    )
    return entries.length ? (Object.fromEntries(entries) as ClassTargets) : null
  } catch {
    return null
  }
}

/** Lido depois de montar: no servidor não há localStorage, e ler na renderização quebraria a hidratação. */
function useStoredNumber(key: string) {
  const [value, setValue] = useState<number | null>(null)
  useEffect(() => setValue(readNumber(key)), [key])
  const update = (next: number | null) => {
    setValue(next)
    safeSet(key, next === null ? '' : String(next))
  }
  return [value, update] as const
}

// ---------------------------------------------------------------------------------------------
// Índices dos últimos 12 meses

async function fetchBenchmarks(url: string): Promise<BenchmarksResponse> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Falha ao consultar índices: ${response.status}`)
  return response.json()
}

function seriesRate(data: BenchmarksResponse | undefined, id: BenchmarkId) {
  const series = data?.series.find((item) => item.id === id)
  const last = series?.status === 'ok' ? series.points.at(-1) : undefined
  return last && series ? annualize(last.accumulatedPct, series.points.length) : null
}

function useMarketRates(assets: Asset[], total: number, income: number) {
  const { isLoaded, isSynced, loadError } = usePortfolio()
  const holdings = useMemo(
    () => assets.filter((asset) => isExchangeTicker(asset.ticker)).map((asset) => ({ ticker: asset.ticker, quantity: asset.quantity })),
    [assets],
  )
  const key = useMemo(() => benchmarks12mKey(holdings.map((holding) => holding.ticker)), [holdings])
  // Mesma chave do Painel de FIIs: o SWR reaproveita a resposta e não gasta outra consulta do limite.
  const settled = isLoaded && (isSynced || loadError)
  const { data, error, isLoading } = useSWR(settled ? key : null, fetchBenchmarks, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })

  return useMemo(() => {
    const composition = data ? buildCompositionSeries(data.tickerCloses, holdings, data.months) : null
    const lastComposition = composition?.points.at(-1)
    const priceReturn = lastComposition && composition ? annualize(lastComposition.accumulatedPct, composition.points.length) : null
    const incomeYield = total > 0 ? ((income * 12) / total) * 100 : 0
    return {
      loading: isLoading,
      failed: Boolean(error),
      cdi: seriesRate(data, 'cdi'),
      ipca: seriesRate(data, 'ipca'),
      ifix: seriesRate(data, 'ifix'),
      /** Só preço, ativos da bolsa: é o que aparece no comparativo. */
      portfolioPrice: priceReturn,
      /** Preço + proventos: é a base do cenário 'como sua carteira'. */
      portfolioTotal: priceReturn === null ? null : priceReturn + incomeYield,
    }
  }, [data, error, isLoading, holdings, total, income])
}

// ---------------------------------------------------------------------------------------------
// Pedaços de tela

function Metric({ label, value, note, tone }: { label: ReactNode; value: string; note?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className={cn('text-base font-bold break-words text-white', tone)}>{value}</dd>
      {note && <dd className="text-xs text-slate-400">{note}</dd>}
    </div>
  )
}

function StepTitle({ step, title, subtitle }: { step: number; title: string; subtitle: string }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-bold text-emerald-300">
        {step}
      </span>
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-white">{title}</h3>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  )
}

function durationLabel(months: number) {
  if (months === 0) return 'já chegou'
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts = [years > 0 ? plural(years, 'ano', 'anos') : null, rest > 0 ? plural(rest, 'mês', 'meses') : null].filter(Boolean)
  return parts.join(' e ')
}

function yearOf(monthsFromNow: number) {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth() + monthsFromNow, 1).getFullYear()
}

function ProjectionChart({ scenarios, series, contributed, years }: { scenarios: Scenario[]; series: number[][]; contributed: number[]; years: number }) {
  const width = 320
  const height = 140
  const max = Math.max(1, ...series.flat(), ...contributed)
  const months = years * 12
  const x = (month: number) => (month / months) * width
  const y = (value: number) => height - (value / max) * height
  const path = (values: number[]) => values.map((value, month) => `${x(month).toFixed(1)},${y(value).toFixed(1)}`).join(' ')

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-36 w-full overflow-visible" role="img" aria-label={`Patrimônio projetado em ${years} anos em cada cenário`}>
        <line x1={0} x2={width} y1={height} y2={height} stroke="#334155" />
        <polyline points={path(contributed)} fill="none" stroke="#475569" strokeWidth={1.5} strokeDasharray="4 4" />
        {scenarios.map((scenario, index) => (
          <polyline
            key={scenario.id}
            points={path(series[index])}
            fill="none"
            stroke={SCENARIO_COLORS[scenario.id]}
            strokeWidth={2.5}
            strokeLinecap="round"
            className="animate-in fade-in duration-700"
          />
        ))}
        <text x={width} y={-4} textAnchor="end" className="fill-slate-400 text-[10px]">
          {formatBRLCompact(max)}
        </text>
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
        {scenarios.map((scenario) => (
          <span key={scenario.id} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: SCENARIO_COLORS[scenario.id] }} aria-hidden="true" />
            {scenario.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 bg-slate-500" aria-hidden="true" />
          Só o que você colocou
        </span>
      </figcaption>
    </figure>
  )
}

const displayPercent = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(Math.round(value * 10) / 10).replace('.', ','))

function AssetWeightInput({ asset, onUnavailable }: { asset: Asset; onUnavailable: () => void }) {
  const { updateTargetPercent } = usePortfolio()
  const { toast } = useToast()
  const saved = asset.targetPercent ?? null
  const [text, setText] = useState(displayPercent(saved))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setText(displayPercent(saved))
  }, [saved])

  const handleBlur = async () => {
    focused.current = false
    const value = text.trim() === '' ? null : parseDecimalInput(text)
    if (text.trim() !== '' && (value === null || value < 0 || value > 100)) {
      setText(displayPercent(saved))
      toast({ message: 'Informe um peso entre 0 e 100.', kind: 'error' })
      return
    }
    if (value === saved) return
    const result = await updateTargetPercent(asset.ticker, value)
    if (result.ok) return
    setText(displayPercent(saved))
    // É como o contexto avisa que a coluna target_percent ainda não existe no banco.
    if (result.error === UNAVAILABLE_ERROR) {
      toast({ message: 'Pesos por ativo ainda indisponíveis', kind: 'info' })
      onUnavailable()
    } else {
      toast({ message: result.error ?? 'Não foi possível salvar o peso. Tente de novo.', kind: 'error' })
    }
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={`Peso de ${asset.ticker} dentro da classe`}
      placeholder="—"
      value={text}
      onFocus={() => {
        focused.current = true
      }}
      onChange={(event) => {
        if (/^[0-9.,]*$/.test(event.target.value)) setText(event.target.value)
      }}
      onBlur={handleBlur}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
      className={cn(fieldControlClass, 'w-20 text-right')}
    />
  )
}

function ClassTargetsEditor({
  assets,
  targets,
  onChange,
}: {
  assets: Asset[]
  targets: ClassTargets | null
  onChange: (next: ClassTargets | null) => void
}) {
  const [weightsUnavailable, setWeightsUnavailable] = useState(false)
  const present = new Set(assets.map(categoryOf))
  const categories = ASSET_CATEGORIES.filter(
    (category) => present.has(category) || BASIC_CLASSES.includes(category) || (targets?.[category] ?? 0) > 0,
  )
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(categories.map((category) => [category, displayPercent(targets?.[category])])),
  )

  useEffect(() => {
    setTexts(Object.fromEntries(categories.map((category) => [category, displayPercent(targets?.[category])])))
    // Só quando os alvos salvos mudam de fora (carregados do aparelho ou limpos).
  }, [targets])

  const commit = () => {
    const next: ClassTargets = {}
    for (const [category, text] of Object.entries(texts)) {
      const value = parseDecimalInput(text)
      if (value !== null && value > 0 && value <= 100) next[category as AssetCategory] = value
    }
    onChange(Object.keys(next).length ? next : null)
  }

  const sum = Object.values(texts).reduce((acc, text) => acc + (parseDecimalInput(text) ?? 0), 0)
  const byClass = (category: AssetCategory) => assets.filter((asset) => categoryOf(asset) === category && isBoughtInShares(asset))

  return (
    <details className="rounded-lg border border-slate-800">
      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-slate-200">Definir minha divisão</summary>
      <div className="flex flex-col gap-3 px-3 pb-3">
        <p className="text-xs text-slate-400">Quanto você quer em cada tipo de investimento, somando 100%. Fica salvo neste aparelho.</p>
        <ul className="flex flex-col divide-y divide-slate-800">
          {categories.map((category) => {
            const shares = byClass(category)
            return (
              <li key={category} className="flex flex-col gap-2 py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm text-white">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[category] }} aria-hidden="true" />
                    {category}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={`Alvo de ${category} em porcentagem`}
                      placeholder="0"
                      value={texts[category] ?? ''}
                      onChange={(event) => {
                        if (/^[0-9.,]*$/.test(event.target.value)) setTexts((current) => ({ ...current, [category]: event.target.value }))
                      }}
                      onBlur={commit}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur()
                      }}
                      className={cn(fieldControlClass, 'w-20 text-right')}
                    />
                    <span aria-hidden="true" className="text-sm text-slate-400">
                      %
                    </span>
                  </span>
                </div>
                {!weightsUnavailable && shares.length > 1 && (
                  <details className="ml-4">
                    <summary className="cursor-pointer text-xs text-slate-400">Peso de cada ativo nesta classe</summary>
                    <ul className="mt-1 flex flex-col gap-1">
                      {shares.map((asset) => (
                        <li key={asset.ticker} className="flex items-center justify-between gap-3">
                          <span className="text-xs font-semibold text-slate-200">{asset.ticker}</span>
                          <AssetWeightInput asset={asset} onUnavailable={() => setWeightsUnavailable(true)} />
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs text-slate-400">Preencha todos os ativos para valer. Se deixar vazio, o valor é dividido por igual.</p>
                  </details>
                )}
              </li>
            )
          })}
        </ul>
        <p role="status" className={cn('text-xs', Math.abs(sum - 100) <= 0.01 || sum === 0 ? 'text-slate-400' : 'text-amber-300')}>
          Soma: {formatPercent(sum)}
        </p>
        {targets && (
          <button
            type="button"
            onClick={() => {
              onChange(null)
              setTexts({})
            }}
            className="self-start text-xs font-medium text-slate-400 underline underline-offset-2 hover:text-white"
          >
            Limpar e usar a divisão atual
          </button>
        )}
      </div>
    </details>
  )
}

// ---------------------------------------------------------------------------------------------

export function ContributionPlan({ assets }: { assets: Asset[] }) {
  const [monthly, setMonthly] = useStoredNumber(MONTHLY_KEY)
  const [storedIncome, setTargetIncome] = useStoredNumber(INCOME_KEY)
  // Mesma chave da tela de Metas: a meta de renda passiva preenche o campo quando ele está vazio.
  const { data: goals } = useSWR('goals', () => getGoals(), { revalidateOnFocus: false })
  const incomeGoal = goals?.find((goal) => isIncomeGoal(goal.category) && Number(goal.target_amount) > 0)
  const targetIncome = storedIncome ?? (incomeGoal ? Number(incomeGoal.target_amount) : null)
  const [savedTargets, setSavedTargets] = useState<ClassTargets | null>(null)
  const [years, setYears] = useState(10)
  const [amountOverride, setAmountOverride] = useState<number | null>(null)

  useEffect(() => setSavedTargets(readTargets()), [])
  const saveTargets = (next: ClassTargets | null) => {
    setSavedTargets(next)
    safeSet(TARGETS_KEY, next ? JSON.stringify(next) : '')
  }

  const allocation = useMemo(() => currentAllocation(assets), [assets])
  const income = useMemo(() => monthlyIncome(assets), [assets])
  const rates = useMarketRates(assets, allocation.total, income)

  const scenarios = useMemo(
    () => buildScenarios({ ipca: rates.ipca, cdi: rates.cdi, portfolio: rates.portfolioTotal }),
    [rates.ipca, rates.cdi, rates.portfolioTotal],
  )
  const contribution = monthly ?? 0
  const months = years * 12
  const series = useMemo(
    () => scenarios.map((scenario) => projectWealth(allocation.total, contribution, scenario.annualRatePct, months)),
    [scenarios, allocation.total, contribution, months],
  )
  const contributed = useMemo(() => projectWealth(allocation.total, contribution, 0, months), [allocation.total, contribution, months])

  const incomeRatio = allocation.total > 0 ? income / allocation.total : 0
  const incomeFor = (scenario: Scenario, extra = 0) =>
    monthsUntilIncome({
      startValue: allocation.total,
      monthlyContribution: contribution + extra,
      annualRatePct: scenario.annualRatePct,
      incomeRatio,
      targetIncome: targetIncome ?? 0,
    })
  // O cenário do meio é a referência da frase de sensibilidade.
  const middle = scenarios[Math.floor((scenarios.length - 1) / 2)]

  const targetsStatus = useMemo(() => resolveClassTargets(savedTargets, assets), [savedTargets, assets])
  const amount = amountOverride ?? monthly
  const plan = useMemo(
    () => (amount && targetsStatus.mode !== 'invalid' ? planContribution(assets, amount, targetsStatus.targets) : null),
    [amount, targetsStatus, assets],
  )

  if (allocation.total <= 0) {
    return (
      <section className={CARD}>
        <EmptyState icon={Compass} title="Adicione investimentos para montar seu plano" description="O plano usa o que você já tem para mostrar onde chega e como dividir o próximo aporte." />
      </section>
    )
  }

  const topClass = allocation.classes[0]

  return (
    <section aria-labelledby="plano-aporte" className={CARD}>
      <div className="flex flex-col gap-1">
        <h2 id="plano-aporte" className="flex items-center gap-2 text-lg font-bold text-white">
          <Compass className="size-5 text-emerald-400" aria-hidden="true" />
          Plano de aporte
        </h2>
        <p className="text-sm text-slate-400">Em três passos: o que você tem hoje, quanto pode ter no futuro e como dividir o dinheiro novo deste mês.</p>
      </div>

      {/* 1. Onde estou */}
      <div className="flex flex-col gap-3">
        <StepTitle step={1} title="Onde estou" subtitle="O que você tem hoje e quanto rendeu em 12 meses" />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Metric label={<Term id="equity">Patrimônio</Term>} value={formatBRL(allocation.total)} />
          <Metric
            label={
              <Term id="passiveIncome" align="end">
                Renda passiva por mês
              </Term>
            }
            value={income > 0 ? formatBRL(income) : 'Sem proventos'} note={income > 0 ? 'média dos últimos 12 meses' : undefined}
          />
        </dl>

        <div aria-hidden="true" className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-950">
          {allocation.classes.map((slice) => (
            <div key={slice.category} style={{ width: `${slice.percent}%`, backgroundColor: CATEGORY_COLORS[slice.category] }} className="transition-all duration-700" />
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-300">
          {allocation.classes.map((slice) => (
            <li key={slice.category} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[slice.category] }} aria-hidden="true" />
              {slice.category} {formatPercent(slice.percent, { digits: 0 })}
            </li>
          ))}
        </ul>

        {rates.loading ? (
          <div role="status" aria-label="Carregando índices" className="h-12 skeleton" />
        ) : (
          (rates.cdi !== null || rates.portfolioPrice !== null) && (
            <dl className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-4">
              {[
                { label: 'Sua carteira', value: rates.portfolioPrice, note: 'só a variação do preço' },
                { label: 'CDI', value: rates.cdi, term: 'cdi' as const },
                { label: 'IPCA', value: rates.ipca, term: 'ipca' as const },
                { label: 'IFIX', value: rates.ifix, term: 'ifix' as const },
              ]
                .filter((item) => item.value !== null)
                .map((item) => (
                  <div key={item.label} className="rounded-lg bg-slate-950/60 px-3 py-2">
                    <dt className="text-xs text-slate-400">
                      {'term' in item && item.term ? (
                        <Term id={item.term} align={item.term === 'ifix' ? 'end' : 'start'}>
                          {item.label} 12m
                        </Term>
                      ) : (
                        `${item.label} 12m`
                      )}
                    </dt>
                    <dd className={cn('text-sm font-bold', (item.value ?? 0) < 0 ? 'text-rose-400' : 'text-white')}>
                      {formatPercent(item.value, { signed: true })}
                    </dd>
                    {item.note && <dd className="text-[11px] text-slate-400">{item.note}</dd>}
                  </div>
                ))}
            </dl>
          )
        )}

        {(topClass?.percent ?? 0) >= 60 || (allocation.topAsset?.percent ?? 0) >= 25 ? (
          <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {allocation.topAsset && allocation.topAsset.percent >= 25
              ? `${allocation.topAsset.ticker} é ${formatPercent(allocation.topAsset.percent, { digits: 0 })} da carteira.`
              : `${topClass.category} é ${formatPercent(topClass.percent, { digits: 0 })} da carteira.`}{' '}
            Muito dinheiro em um lugar só aumenta o risco; vale conferir se é o que você quer.
          </p>
        ) : null}
      </div>

      {/* 2. Onde chego */}
      <div className="flex flex-col gap-3 border-t border-slate-800 pt-4">
        <StepTitle step={2} title="Onde chego" subtitle="Quanto você pode ter se o dinheiro render como rendeu no último ano" />
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Field label="Aporte por mês" hint="Dinheiro novo que você coloca todo mês.">
            {({ id, describedBy }) => <MoneyInput id={id} aria-describedby={describedBy} value={monthly} onValueChange={setMonthly} />}
          </Field>
          <Field label="Renda passiva que quero" hint={storedIncome === null && incomeGoal ? `Da sua meta ${incomeGoal.title}.` : undefined}>
            {({ id, describedBy }) => <MoneyInput id={id} aria-describedby={describedBy} value={targetIncome} onValueChange={setTargetIncome} />}
          </Field>
        </div>

        <div role="group" aria-label="Prazo da projeção" className="grid grid-cols-4 gap-1">
          {YEAR_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={years === option}
              onClick={() => setYears(option)}
              className={cn(
                'h-10 cursor-pointer rounded-lg border text-xs font-semibold transition-colors',
                years === option ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800',
              )}
            >
              {option} anos
            </button>
          ))}
        </div>

        {scenarios.length === 0 ? (
          <p className="text-sm text-slate-400">
            {rates.loading ? 'Buscando CDI e IPCA…' : 'Não foi possível buscar os índices agora. Tente de novo mais tarde.'}
          </p>
        ) : (
          <>
            <ProjectionChart scenarios={scenarios} series={series} contributed={contributed} years={years} />

            <ul className="flex flex-col divide-y divide-slate-800">
              {scenarios.map((scenario, index) => {
                const reach = targetIncome ? incomeFor(scenario) : null
                return (
                  <li key={scenario.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-200">
                        <span className="size-2 rounded-full" style={{ backgroundColor: SCENARIO_COLORS[scenario.id] }} aria-hidden="true" />
                        {scenario.label}
                        <span className="text-xs font-normal text-slate-400">{formatPercent(scenario.annualRatePct)} a.a.</span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-white">{formatBRL(series[index][months])}</span>
                    </div>
                    {targetIncome && incomeRatio > 0 && (
                      <p className="text-xs text-slate-400">
                        {reach === null
                          ? `Renda de ${formatBRL(targetIncome)} por mês: mais de 50 anos neste ritmo.`
                          : reach === 0
                            ? `Sua renda já passa de ${formatBRL(targetIncome)} por mês.`
                            : `Renda de ${formatBRL(targetIncome)} por mês em ${yearOf(reach)} (${durationLabel(reach)}).`}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>

            {targetIncome && incomeRatio === 0 && (
              <p className="text-xs text-slate-400">Sua carteira ainda não tem proventos, então não dá para estimar quando a renda chega.</p>
            )}

            {(() => {
              if (!targetIncome || !middle || incomeRatio === 0) return null
              const now = incomeFor(middle)
              const faster = incomeFor(middle, EXTRA_CONTRIBUTION)
              if (now === null || faster === null || now - faster <= 0) return null
              return (
                <p className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
                  <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                  Com +{formatBRL(EXTRA_CONTRIBUTION)} por mês, você chega {durationLabel(now - faster)} antes.
                </p>
              )
            })()}

            <p className="text-xs text-slate-400">
              Cada linha supõe que o dinheiro rende, todo ano, o mesmo que a inflação (IPCA), o CDI ou a sua carteira renderam nos últimos 12
              meses. A da sua carteira soma preço e proventos e fica entre -10% e 25% ao ano. Considera que os proventos são reinvestidos e não
              desconta impostos nem inflação. É uma estimativa, não uma promessa.
            </p>
          </>
        )}
      </div>

      {/* 3. O aporte deste mês */}
      <div className="flex flex-col gap-3 border-t border-slate-800 pt-4">
        <StepTitle step={3} title="O aporte deste mês" subtitle="Quanto colocar em cada tipo de investimento para chegar na divisão que você quer" />
        <Field label="Quanto vai aportar agora?" hint={amountOverride === null && monthly ? 'Usando o aporte por mês acima.' : undefined}>
          {({ id, describedBy }) => (
            <MoneyInput id={id} aria-describedby={describedBy} value={amount ?? null} onValueChange={setAmountOverride} />
          )}
        </Field>

        <p role="status" className="text-sm text-slate-300">
          {targetsStatus.mode === 'custom' ? (
            'Usando a divisão que você definiu.'
          ) : targetsStatus.mode === 'invalid' ? (
            <span className="text-amber-300">Sua divisão soma {formatPercent(targetsStatus.sum)}. Ajuste para 100% para ver o cálculo.</span>
          ) : (
            'Por enquanto, mantém a divisão que sua carteira já tem. Em "Definir minha divisão" você escolhe outra.'
          )}
        </p>

        <ClassTargetsEditor assets={assets} targets={savedTargets} onChange={saveTargets} />

        {!amount ? (
          <p className="text-sm text-slate-400">Informe um valor para ver a divisão.</p>
        ) : plan ? (
          <>
            <ul className="flex flex-col gap-2">
              {plan.classes
                .filter((item) => item.amount >= 0.01)
                .map((item) => (
                  <li key={item.category} className="animate-in fade-in slide-in-from-bottom-1 flex flex-col gap-2 rounded-xl bg-slate-950/60 p-3 duration-300">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-semibold text-white">
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[item.category] }} aria-hidden="true" />
                        {item.category}
                      </span>
                      <span className="shrink-0 text-sm font-bold text-emerald-300">{formatBRL(item.kind === 'value' ? item.amount : item.amount - item.leftover)}</span>
                    </div>
                    <p className="flex items-center gap-1 text-xs text-slate-400">
                      {formatPercent(item.currentPercent)}
                      <ArrowRight className="size-3 text-emerald-400" aria-hidden="true" />
                      <span className="sr-only">depois,</span>
                      <span className="font-semibold text-emerald-300">{formatPercent(item.afterPercent)}</span>
                      <span>· alvo {formatPercent(item.targetPercent)}</span>
                    </p>
                    {item.kind === 'value' ? (
                      <p className="text-xs text-slate-400">
                        {item.category === 'Renda fixa' || item.category === 'Previdência'
                          ? 'Valor em reais para você aplicar onde preferir.'
                          : 'Você ainda não tem investimentos deste tipo: escolha onde aplicar.'}
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {item.items
                          .filter((row) => row.shares > 0)
                          .map((row) => (
                            <li key={row.ticker} className="flex items-center justify-between gap-3 text-sm">
                              <span className="font-medium text-slate-200">{row.ticker}</span>
                              <span className="text-slate-300">
                                {plural(row.shares, 'cota', 'cotas')} · {formatBRL(row.invested)}
                              </span>
                            </li>
                          ))}
                        {item.items.every((row) => row.shares === 0) && <li className="text-xs text-slate-400">O valor não fecha uma cota inteira.</li>}
                      </ul>
                    )}
                  </li>
                ))}
            </ul>
            <dl className="grid grid-cols-2 gap-x-4 border-t border-slate-800 pt-3">
              <Metric label="Total aplicado" value={formatBRL(plan.invested)} tone="text-emerald-400" />
              <Metric label="Sobra" value={formatBRL(plan.leftover)} note={plan.leftover > 0 ? 'não fecha uma cota inteira' : undefined} />
            </dl>
          </>
        ) : null}
      </div>

      <div className="flex items-start gap-2 border-t border-slate-800 pt-3">
        <Wallet className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden="true" />
        <InvestmentDisclaimer />
      </div>
    </section>
  )
}
