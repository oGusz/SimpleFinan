// Contas do "Onde guardar" das metas. Funções puras.
//
// Compara classes de renda fixa (nunca um banco, emissor ou título específico) pelo valor líquido
// na data da meta. As regras que mudam por lei ficam aqui como constantes, para trocar em um lugar só.

import { nominalFromReal, pickTitle, type TreasuryTitle } from '@/lib/treasury'

/** Prazo mínimo de LCI e LCA sem correção por índice de preço (CMN, ago/2024). */
export const LCI_LCA_MIN_MONTHS = 9

/** Tabela regressiva de IR da renda fixa, por dias corridos de aplicação. */
export function incomeTaxRate(days: number) {
  if (days <= 180) return 0.225
  if (days <= 360) return 0.2
  if (days <= 720) return 0.175
  return 0.15
}

export type FixedIncomeId = 'tesouro-selic' | 'tesouro-prefixado' | 'tesouro-ipca' | 'cdb-daily' | 'cdb-term' | 'lci-lca'

/** Classes cuja taxa vem de um título do Tesouro, não de um % da Selic ou do CDI. */
export type FixedIncomeBase = 'selic' | 'cdi' | 'prefixado' | 'ipca'

export interface FixedIncomeClass {
  id: FixedIncomeId
  label: string
  /** Rende sobre a Selic, sobre o CDI, a uma taxa prefixada ou a IPCA mais uma taxa. */
  base: FixedIncomeBase
  /** % da base que a classe costuma pagar; o usuário pode trocar pelo que o banco dele oferece. Sem uso nos títulos prefixado e IPCA+. */
  defaultPercent: number
  taxFree: boolean
  minMonths: number
  liquidity: 'daily' | 'maturity'
  note: string
}

export const FIXED_INCOME_CLASSES: FixedIncomeClass[] = [
  {
    id: 'tesouro-selic',
    label: 'Tesouro Selic',
    base: 'selic',
    defaultPercent: 100,
    taxFree: false,
    minMonths: 0,
    liquidity: 'daily',
    note: 'Título público com resgate em qualquer dia útil.',
  },
  {
    id: 'tesouro-prefixado',
    label: 'Tesouro Prefixado',
    base: 'prefixado',
    defaultPercent: 100,
    taxFree: false,
    minMonths: 0,
    liquidity: 'maturity',
    note: 'Taxa travada na compra. Vender antes do vencimento segue o preço do dia e pode dar ganho ou perda.',
  },
  {
    id: 'tesouro-ipca',
    label: 'Tesouro IPCA+',
    base: 'ipca',
    defaultPercent: 100,
    taxFree: false,
    minMonths: 0,
    liquidity: 'maturity',
    note: 'Paga a inflação mais uma taxa travada na compra. Vender antes do vencimento segue o preço do dia e pode dar ganho ou perda.',
  },
  {
    id: 'cdb-daily',
    label: 'CDB com liquidez diária',
    base: 'cdi',
    defaultPercent: 100,
    taxFree: false,
    minMonths: 0,
    liquidity: 'daily',
    note: 'Resgate a qualquer momento. Coberto pelo FGC até o limite.',
  },
  {
    id: 'cdb-term',
    label: 'CDB com vencimento',
    base: 'cdi',
    defaultPercent: 110,
    taxFree: false,
    minMonths: 1,
    liquidity: 'maturity',
    note: 'Costuma pagar mais em troca de deixar o dinheiro até o vencimento. Coberto pelo FGC.',
  },
  {
    id: 'lci-lca',
    label: 'LCI / LCA',
    base: 'cdi',
    defaultPercent: 90,
    taxFree: true,
    minMonths: LCI_LCA_MIN_MONTHS,
    liquidity: 'maturity',
    note: `Isenta de IR para pessoa física. Prazo mínimo de ${LCI_LCA_MIN_MONTHS} meses. Coberta pelo FGC.`,
  },
]

const DAYS_PER_MONTH = 30.4

const monthlyRate = (annualPct: number) => Math.pow(1 + annualPct / 100, 1 / 12) - 1

export interface SimulationResult {
  contributed: number
  gross: number
  tax: number
  net: number
}

/**
 * O que já está guardado entra hoje e cada aporte entra no início de cada mês seguinte. O IR de cada
 * aporte segue o tempo que ele ficou aplicado, como acontece no resgate de verdade.
 */
export function simulateSavings(params: {
  current: number
  monthly: number
  months: number
  annualRatePct: number
  taxFree: boolean
}): SimulationResult {
  const { current, monthly, annualRatePct, taxFree } = params
  const months = Math.max(0, Math.round(params.months))
  const rate = monthlyRate(annualRatePct)
  const lots = [
    { amount: Math.max(0, current), held: months },
    ...Array.from({ length: Math.max(0, months - 1) }, (_, index) => ({
      amount: Math.max(0, monthly),
      held: months - 1 - index,
    })),
  ].filter((lot) => lot.amount > 0)

  let contributed = 0
  let gross = 0
  let tax = 0
  for (const lot of lots) {
    const value = lot.amount * Math.pow(1 + rate, lot.held)
    const gain = value - lot.amount
    contributed += lot.amount
    gross += value
    if (!taxFree && gain > 0) tax += gain * incomeTaxRate(Math.round(lot.held * DAYS_PER_MONTH))
  }
  return { contributed, gross, tax, net: gross - tax }
}

/** Menor aporte mensal que leva o valor líquido ao alvo na data. 0 quando o guardado já basta. */
export function requiredMonthly(params: { target: number; current: number; months: number; annualRatePct: number; taxFree: boolean }) {
  const { target, current, months, annualRatePct, taxFree } = params
  const netWith = (monthly: number) => simulateSavings({ current, monthly, months, annualRatePct, taxFree }).net
  if (netWith(0) >= target) return 0
  if (months <= 1) return null
  let low = 0
  let high = Math.max(target, 1)
  for (let step = 0; step < 60; step++) {
    const middle = (low + high) / 2
    if (netWith(middle) >= target) high = middle
    else low = middle
  }
  return high
}

export interface ClassComparison {
  option: FixedIncomeClass
  annualRatePct: number
  fits: boolean
  /** Por que a classe não serve para esta meta. */
  reason?: string
  result: SimulationResult
  monthlyNeeded: number | null
  /** Taxa anual que um CDB precisaria pagar para empatar, depois do IR. Só para classes isentas. */
  equivalentTaxedRatePct?: number
  /** Título do Tesouro usado na conta, no Prefixado e no IPCA+. */
  title?: TreasuryTitle
}

/** Títulos do Tesouro à venda e a inflação suposta para o IPCA+. */
export interface TreasuryInput {
  titles: TreasuryTitle[]
  /** Data da meta (ou do horizonte escolhido), YYYY-MM-DD. */
  goalDate: string
  /** IPCA anual suposto até a data, em %. Sem ele, o IPCA+ fica de fora. */
  inflationPct: number | null
}

/**
 * Compara as classes para uma meta. Reserva de emergência pede liquidez diária, e uma meta mais curta
 * que o prazo mínimo da classe a descarta. As que servem vêm primeiro, da maior para a menor no líquido.
 */
export function compareClasses(params: {
  current: number
  target: number
  monthly: number
  months: number
  selicPct: number
  cdiPct: number
  needsDailyLiquidity: boolean
  percents?: Partial<Record<FixedIncomeId, number>>
  /** Sem ele, ficam de fora o Tesouro Prefixado e o IPCA+. */
  treasury?: TreasuryInput
}): ClassComparison[] {
  const { current, target, monthly, months, selicPct, cdiPct, needsDailyLiquidity, percents, treasury } = params
  const options = FIXED_INCOME_CLASSES.filter(
    (option) => (option.base !== 'prefixado' && option.base !== 'ipca') || (treasury && treasury.titles.some((title) => title.kind === option.base)),
  )
  const rows = options.map((option) => {
    let annualRatePct: number
    let title: TreasuryTitle | undefined
    let treasuryReason: string | undefined
    if (option.base === 'prefixado' || option.base === 'ipca') {
      title = pickTitle(treasury!.titles, option.base, treasury!.goalDate) ?? undefined
      if (!title) treasuryReason = 'Nenhum título à venda vence depois da data da meta.'
      else if (option.base === 'ipca' && treasury!.inflationPct === null) treasuryReason = 'Sem o IPCA recente não dá para estimar este título agora.'
      annualRatePct = !title ? 0 : option.base === 'prefixado' ? title.rate : nominalFromReal(title.rate, treasury!.inflationPct ?? 0)
    } else {
      const percent = percents?.[option.id] ?? option.defaultPercent
      annualRatePct = ((option.base === 'selic' ? selicPct : cdiPct) * percent) / 100
    }
    const reason =
      needsDailyLiquidity && option.liquidity !== 'daily'
        ? 'Reserva de emergência precisa de resgate a qualquer momento.'
        : months < option.minMonths
          ? `A meta acaba antes do prazo mínimo de ${option.minMonths} meses.`
          : treasuryReason
    const input = { current, months, annualRatePct, taxFree: option.taxFree }
    const result = simulateSavings({ ...input, monthly })
    const equivalentTaxedRatePct = option.taxFree ? annualRatePct / (1 - incomeTaxRate(Math.round(months * DAYS_PER_MONTH))) : undefined
    return {
      option,
      annualRatePct,
      fits: reason === undefined,
      reason,
      result,
      monthlyNeeded: requiredMonthly({ ...input, target }),
      equivalentTaxedRatePct,
      title,
    }
  })
  return rows.sort((a, b) => Number(b.fits) - Number(a.fits) || b.result.net - a.result.net)
}

/** Meses inteiros entre hoje e a data da meta, no mínimo 1. */
export function monthsUntil(deadline: string, today: string) {
  const [y1, m1, d1] = today.split('-').map(Number)
  const [y2, m2, d2] = deadline.slice(0, 10).split('-').map(Number)
  const days = (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000
  return Math.max(1, Math.round(days / DAYS_PER_MONTH))
}

/** Taxa anual a partir da taxa diária do BCB (série 12, % ao dia), em 252 dias úteis. */
export function annualFromDaily(dailyPct: number) {
  return (Math.pow(1 + dailyPct / 100, 252) - 1) * 100
}

/** Resposta de /api/rates. */
export interface RatesResponse {
  status: 'ok' | 'unavailable'
  /** % ao ano. */
  cdi: number | null
  selic: number | null
  cdiDate: string | null
  selicDate: string | null
  /** Títulos sem cupom à venda; vazio sem a migração do Tesouro ou antes da primeira sincronização. */
  treasury: TreasuryTitle[]
  /** IPCA acumulado em 12 meses, em %, usado como suposição para o IPCA+. */
  ipca12m: number | null
  ipcaMonth: string | null
}
