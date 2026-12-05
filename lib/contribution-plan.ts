// Contas do Plano de aporte. Funções puras: a tela só lê e mostra.
//
// O app não escolhe ativo nenhum. A divisão segue os percentuais que o próprio usuário definiu por
// classe (e, dentro da classe, por ativo); os cenários usam índices públicos e o histórico da carteira.

import { ASSET_CATEGORIES, normalizeCategory, type AssetCategory } from '@/lib/asset-classification'
import { isExchangeTicker, isManualValueTicker } from '@/lib/tickers'

export interface PlanAsset {
  ticker: string
  name: string
  quantity: number
  price: number
  category?: string
  /** Peso do ativo definido pelo usuário. Dentro de uma classe vale só a proporção entre eles. */
  targetPercent?: number | null
  /** Soma dos proventos por cota nos últimos 12 meses. */
  dividendTotal12m?: number
}

export type ClassTargets = Partial<Record<AssetCategory, number>>

const TARGET_SUM_TOLERANCE = 0.01
const NO_SHARES_CATEGORIES = new Set<AssetCategory>(['Renda fixa', 'Previdência'])

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

export const valueOf = (asset: PlanAsset) => (isPositive(asset.quantity) && isPositive(asset.price) ? asset.quantity * asset.price : 0)

export const categoryOf = (asset: PlanAsset): AssetCategory => normalizeCategory(asset.category, asset.ticker)

/** Só o que é comprado em cotas: um CDB com quantity=1 não pode virar 'compre 1 cota'. */
export function isBoughtInShares(asset: PlanAsset) {
  return (
    isPositive(asset.price) &&
    !isManualValueTicker(asset.ticker) &&
    isExchangeTicker(asset.ticker) &&
    !NO_SHARES_CATEGORIES.has(categoryOf(asset))
  )
}

// ---------------------------------------------------------------------------------------------
// Bloco 1: onde estou

export interface ClassSlice {
  category: AssetCategory
  value: number
  percent: number
}

export function currentAllocation(assets: PlanAsset[]) {
  const byClass = new Map<AssetCategory, number>()
  for (const asset of assets) {
    const value = valueOf(asset)
    if (value <= 0) continue
    const category = categoryOf(asset)
    byClass.set(category, (byClass.get(category) ?? 0) + value)
  }
  const total = [...byClass.values()].reduce((sum, value) => sum + value, 0)
  const classes: ClassSlice[] = [...byClass.entries()]
    .map(([category, value]) => ({ category, value, percent: total > 0 ? (value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value)

  // Só ativos da bolsa: um CDB grande é escolha de prazo, não concentração em um papel.
  const largest = assets
    .filter((asset) => isExchangeTicker(asset.ticker))
    .reduce<PlanAsset | null>((best, asset) => (valueOf(asset) > (best ? valueOf(best) : 0) ? asset : best), null)
  const topAsset = largest && total > 0 ? { ticker: largest.ticker, percent: (valueOf(largest) / total) * 100 } : null

  return { total, classes, topAsset }
}

/** Renda passiva média por mês nos últimos 12 meses, com as quantidades de hoje. */
export function monthlyIncome(assets: PlanAsset[]) {
  return assets.reduce(
    (sum, asset) => sum + (isPositive(asset.quantity) && isPositive(asset.dividendTotal12m) ? (asset.quantity * asset.dividendTotal12m) / 12 : 0),
    0,
  )
}

// ---------------------------------------------------------------------------------------------
// Bloco 2: onde chego

/** Transforma um acumulado de n meses em taxa anual. Com 12 meses, é o próprio acumulado. */
export function annualize(accumulatedPct: number, months: number): number | null {
  if (!Number.isFinite(accumulatedPct) || months <= 0) return null
  const factor = 1 + accumulatedPct / 100
  if (factor <= 0) return null
  return (Math.pow(factor, 12 / months) - 1) * 100
}

export type ScenarioId = 'ipca' | 'portfolio' | 'cdi'

export interface Scenario {
  id: ScenarioId
  label: string
  annualRatePct: number
}

// Um ano excepcional da carteira não pode virar promessa de 80% ao ano por décadas.
export const PORTFOLIO_RATE_FLOOR = -10
export const PORTFOLIO_RATE_CAP = 25

/**
 * Até três cenários, do menor para o maior: render como a inflação, como o CDI e repetir a
 * carteira (preço + proventos dos últimos 12 meses, com limite). Os que não têm dado ficam de fora.
 */
export function buildScenarios(rates: { ipca: number | null; cdi: number | null; portfolio: number | null }): Scenario[] {
  const scenarios: Scenario[] = []
  if (rates.ipca !== null && Number.isFinite(rates.ipca)) scenarios.push({ id: 'ipca', label: 'Como a inflação', annualRatePct: rates.ipca })
  if (rates.cdi !== null && Number.isFinite(rates.cdi)) scenarios.push({ id: 'cdi', label: 'Como o CDI', annualRatePct: rates.cdi })
  if (rates.portfolio !== null && Number.isFinite(rates.portfolio)) {
    const clamped = Math.min(PORTFOLIO_RATE_CAP, Math.max(PORTFOLIO_RATE_FLOOR, rates.portfolio))
    scenarios.push({ id: 'portfolio', label: 'Como sua carteira', annualRatePct: clamped })
  }
  return scenarios.sort((a, b) => a.annualRatePct - b.annualRatePct)
}

const monthlyRate = (annualRatePct: number) => Math.pow(1 + annualRatePct / 100, 1 / 12) - 1

/** Patrimônio no fim de cada mês, com o aporte no fim do mês. Índice 0 = hoje. */
export function projectWealth(startValue: number, monthlyContribution: number, annualRatePct: number, months: number): number[] {
  const rate = monthlyRate(annualRatePct)
  const values = [Math.max(0, startValue)]
  for (let month = 1; month <= months; month++) {
    values.push(values[month - 1] * (1 + rate) + Math.max(0, monthlyContribution))
  }
  return values
}

export const MAX_PROJECTION_MONTHS = 50 * 12

/**
 * Em quantos meses a renda passiva chega ao valor desejado, supondo que ela acompanha o patrimônio
 * na mesma proporção de hoje (renda mensal / patrimônio). null quando não chega em 50 anos ou
 * quando a carteira não tem renda para servir de base.
 */
export function monthsUntilIncome(params: {
  startValue: number
  monthlyContribution: number
  annualRatePct: number
  incomeRatio: number
  targetIncome: number
}): number | null {
  const { startValue, monthlyContribution, annualRatePct, incomeRatio, targetIncome } = params
  if (!isPositive(incomeRatio) || !isPositive(targetIncome)) return null
  const neededValue = targetIncome / incomeRatio
  const rate = monthlyRate(annualRatePct)
  let value = Math.max(0, startValue)
  if (value >= neededValue) return 0
  for (let month = 1; month <= MAX_PROJECTION_MONTHS; month++) {
    value = value * (1 + rate) + Math.max(0, monthlyContribution)
    if (value >= neededValue) return month
  }
  return null
}

// ---------------------------------------------------------------------------------------------
// Bloco 3: o aporte deste mês

export type TargetsStatus =
  | { mode: 'custom'; targets: ClassTargets }
  | { mode: 'current'; targets: ClassTargets }
  | { mode: 'invalid'; targets: ClassTargets; sum: number }

/**
 * Sem alvo definido, usa a divisão atual: o aporte mantém a carteira como está.
 * Alvo que não soma 100% não é usado, e a tela mostra a soma para o usuário corrigir.
 */
export function resolveClassTargets(saved: ClassTargets | null, assets: PlanAsset[]): TargetsStatus {
  const entries = Object.entries(saved ?? {}).filter(([, value]) => isPositive(value)) as [AssetCategory, number][]
  if (entries.length > 0) {
    const sum = entries.reduce((acc, [, value]) => acc + value, 0)
    const targets = Object.fromEntries(entries) as ClassTargets
    return Math.abs(sum - 100) <= TARGET_SUM_TOLERANCE ? { mode: 'custom', targets } : { mode: 'invalid', targets, sum }
  }
  const { classes } = currentAllocation(assets)
  return { mode: 'current', targets: Object.fromEntries(classes.map((slice) => [slice.category, slice.percent])) as ClassTargets }
}

export interface PlanItem {
  ticker: string
  name: string
  price: number
  shares: number
  invested: number
}

export interface PlanClass {
  category: AssetCategory
  targetPercent: number
  currentPercent: number
  afterPercent: number
  /** Quanto do aporte vai para a classe. */
  amount: number
  /** 'shares': cotas inteiras de ativos que o usuário já tem. 'value': valor em reais, ele escolhe onde. */
  kind: 'shares' | 'value'
  items: PlanItem[]
  /** Parte do valor da classe que não fecha uma cota inteira. */
  leftover: number
}

export interface ContributionPlan {
  classes: PlanClass[]
  invested: number
  leftover: number
}

/** Divide o dinheiro entre itens na proporção do quanto falta a cada um para o alvo. */
function shareOfDeficit<T>(items: T[], amount: number, target: (item: T) => number, current: (item: T) => number) {
  const deficits = items.map((item) => Math.max(0, target(item) - current(item)))
  const total = deficits.reduce((sum, value) => sum + value, 0)
  if (total <= 0) return items.map(() => 0)
  return deficits.map((deficit) => (amount * deficit) / total)
}

function buySharesInClass(assets: PlanAsset[], cash: number): { items: PlanItem[]; leftover: number } {
  const classValue = assets.reduce((sum, asset) => sum + valueOf(asset), 0)
  const after = classValue + cash
  const customWeights = assets.every((asset) => isPositive(asset.targetPercent))
  const weightSum = customWeights ? assets.reduce((sum, asset) => sum + Number(asset.targetPercent), 0) : assets.length
  const weightOf = (asset: PlanAsset) => (customWeights ? Number(asset.targetPercent) : 1) / weightSum

  const split = shareOfDeficit(assets, cash, (asset) => weightOf(asset) * after, valueOf)
  // Sem folga, 0,1 * 3000 / 300 pode dar 0,9999... e perder uma cota inteira.
  const shares = assets.map((asset, index) => Math.floor(split[index] / asset.price + 1e-9))
  let leftover = cash - assets.reduce((sum, asset, index) => sum + shares[index] * asset.price, 0)

  // O que sobrou do arredondamento compra mais cotas de quem ainda está mais longe do alvo.
  for (let guard = 0; guard < 10_000; guard++) {
    let best = -1
    let bestGap = -Infinity
    assets.forEach((asset, index) => {
      if (asset.price > leftover + 1e-9) return
      const gap = weightOf(asset) * after - (valueOf(asset) + shares[index] * asset.price)
      if (gap > bestGap) {
        bestGap = gap
        best = index
      }
    })
    if (best < 0 || bestGap <= 0) break
    shares[best] += 1
    leftover -= assets[best].price
  }

  const items = assets.map((asset, index) => ({
    ticker: asset.ticker,
    name: asset.name,
    price: asset.price,
    shares: shares[index],
    invested: shares[index] * asset.price,
  }))
  return { items, leftover: Math.max(0, leftover) }
}

export function planContribution(assets: PlanAsset[], amount: number, targets: ClassTargets): ContributionPlan {
  const { total, classes: current } = currentAllocation(assets)
  const currentValue = (category: AssetCategory) => current.find((slice) => slice.category === category)?.value ?? 0
  const nextTotal = total + Math.max(0, amount)

  const categories = ASSET_CATEGORIES.filter((category) => isPositive(targets[category]) || currentValue(category) > 0)
  const targetOf = (category: AssetCategory) => (isPositive(targets[category]) ? Number(targets[category]) : 0)
  const amounts = shareOfDeficit(categories, Math.max(0, amount), (category) => (targetOf(category) / 100) * nextTotal, currentValue)

  const classes: PlanClass[] = categories.map((category, index) => {
    const cash = amounts[index]
    const inShares = assets.filter((asset) => categoryOf(asset) === category && isBoughtInShares(asset))
    const base = {
      category,
      targetPercent: targetOf(category),
      currentPercent: total > 0 ? (currentValue(category) / total) * 100 : 0,
    }
    if (cash <= 0 || inShares.length === 0) {
      return { ...base, amount: cash, kind: 'value' as const, items: [], leftover: 0, afterPercent: 0 }
    }
    const { items, leftover } = buySharesInClass(inShares, cash)
    return { ...base, amount: cash, kind: 'shares' as const, items, leftover, afterPercent: 0 }
  })

  const investedIn = (item: PlanClass) => (item.kind === 'value' ? item.amount : item.amount - item.leftover)
  const invested = classes.reduce((sum, item) => sum + investedIn(item), 0)
  const totalAfter = total + invested
  for (const item of classes) {
    item.afterPercent = totalAfter > 0 ? ((currentValue(item.category) + investedIn(item)) / totalAfter) * 100 : 0
  }

  return {
    classes: classes.sort((a, b) => b.amount - a.amount || b.targetPercent - a.targetPercent),
    invested,
    leftover: Math.max(0, amount - invested),
  }
}
