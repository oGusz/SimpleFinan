import { describe, expect, it } from 'vitest'
import {
  annualize,
  buildScenarios,
  currentAllocation,
  monthlyIncome,
  monthsUntilIncome,
  planContribution,
  PORTFOLIO_RATE_CAP,
  projectWealth,
  resolveClassTargets,
  type PlanAsset,
} from '@/lib/contribution-plan'

const fii = (ticker: string, quantity: number, price: number, extra: Partial<PlanAsset> = {}): PlanAsset => ({
  ticker,
  name: ticker,
  quantity,
  price,
  category: 'Fundos imobiliários',
  ...extra,
})
const stock = (ticker: string, quantity: number, price: number): PlanAsset => ({ ticker, name: ticker, quantity, price, category: 'Ações' })
const fixed = (value: number): PlanAsset => ({ ticker: '_RF-CDB', name: 'CDB', quantity: 1, price: value, category: 'Renda fixa' })

describe('onde estou', () => {
  it('agrupa por classe, do maior para o menor, e aponta o maior ativo da bolsa', () => {
    const result = currentAllocation([fii('HGLG11', 10, 100), stock('ITSA4', 100, 10), fixed(3000)])
    expect(result.total).toBe(5000)
    expect(result.classes.map((slice) => [slice.category, slice.percent])).toEqual([
      ['Renda fixa', 60],
      ['Fundos imobiliários', 20],
      ['Ações', 20],
    ])
    expect(result.topAsset).toEqual({ ticker: 'HGLG11', percent: 20 })
  })

  it('renda mensal usa a soma de 12 meses dividida por 12', () => {
    expect(monthlyIncome([fii('HGLG11', 10, 100, { dividendTotal12m: 12 }), stock('ITSA4', 1, 10)])).toBeCloseTo(10)
  })
})

describe('onde chego', () => {
  it('anualiza um acumulado parcial e mantém o de 12 meses', () => {
    expect(annualize(10, 12)).toBeCloseTo(10)
    expect(annualize(4.88, 6)).toBeCloseTo(10, 0)
    expect(annualize(-100, 12)).toBeNull()
  })

  it('ordena os cenários e limita a taxa da carteira', () => {
    const scenarios = buildScenarios({ ipca: 4.5, cdi: 14, portfolio: 60 })
    expect(scenarios.map((item) => item.id)).toEqual(['ipca', 'cdi', 'portfolio'])
    expect(scenarios[2].annualRatePct).toBe(PORTFOLIO_RATE_CAP)
    expect(buildScenarios({ ipca: null, cdi: 12, portfolio: null })).toHaveLength(1)
  })

  it('projeta com aporte no fim do mês', () => {
    expect(projectWealth(1000, 100, 0, 3)).toEqual([1000, 1100, 1200, 1300])
    const year = projectWealth(1000, 0, 12, 12)
    expect(year[12]).toBeCloseTo(1120)
  })

  it('conta os meses até a renda desejada', () => {
    // Renda de 1% ao mês sobre o patrimônio: R$ 100 de renda pede R$ 10 mil.
    expect(monthsUntilIncome({ startValue: 5000, monthlyContribution: 500, annualRatePct: 0, incomeRatio: 0.01, targetIncome: 100 })).toBe(10)
    expect(monthsUntilIncome({ startValue: 20000, monthlyContribution: 0, annualRatePct: 0, incomeRatio: 0.01, targetIncome: 100 })).toBe(0)
    expect(monthsUntilIncome({ startValue: 0, monthlyContribution: 0, annualRatePct: 0, incomeRatio: 0.01, targetIncome: 100 })).toBeNull()
    expect(monthsUntilIncome({ startValue: 1000, monthlyContribution: 10, annualRatePct: 10, incomeRatio: 0, targetIncome: 100 })).toBeNull()
  })
})

describe('alvos por classe', () => {
  const assets = [fii('HGLG11', 10, 100), stock('ITSA4', 100, 10)]

  it('sem alvo, usa a divisão atual', () => {
    const status = resolveClassTargets(null, assets)
    expect(status.mode).toBe('current')
    expect(status.targets).toEqual({ 'Fundos imobiliários': 50, Ações: 50 })
  })

  it('alvo que não soma 100% é marcado como inválido', () => {
    expect(resolveClassTargets({ Ações: 30, 'Renda fixa': 30 }, assets)).toMatchObject({ mode: 'invalid', sum: 60 })
    expect(resolveClassTargets({ Ações: 40, 'Renda fixa': 60 }, assets).mode).toBe('custom')
  })
})

describe('aporte deste mês', () => {
  it('manda o aporte para a classe abaixo do alvo', () => {
    const assets = [fii('HGLG11', 10, 100), stock('ITSA4', 200, 10)] // R$ 1.000 em FII, R$ 2.000 em ações
    const plan = planContribution(assets, 1000, { 'Fundos imobiliários': 50, Ações: 50 })
    const fiis = plan.classes.find((item) => item.category === 'Fundos imobiliários')!
    expect(fiis.amount).toBeCloseTo(1000)
    expect(fiis.items[0]).toMatchObject({ ticker: 'HGLG11', shares: 10, invested: 1000 })
    expect(fiis.afterPercent).toBeCloseTo(50)
    expect(plan.leftover).toBeCloseTo(0)
  })

  it('classe sem ativo em cotas recebe valor em reais', () => {
    const plan = planContribution([stock('ITSA4', 100, 10)], 1000, { Ações: 50, 'Renda fixa': 50 })
    const fixedIncome = plan.classes.find((item) => item.category === 'Renda fixa')!
    expect(fixedIncome.kind).toBe('value')
    expect(fixedIncome.amount).toBeCloseTo(1000)
    expect(plan.invested).toBeCloseTo(1000)
  })

  it('usa cotas inteiras e reaproveita a sobra no ativo mais longe do alvo', () => {
    const assets = [fii('AAAA11', 0, 90), fii('BBBB11', 0, 100)]
    const plan = planContribution(
      assets.map((asset) => ({ ...asset, quantity: 1 })),
      300,
      { 'Fundos imobiliários': 100 },
    )
    const items = plan.classes[0].items
    const spent = items.reduce((sum, item) => sum + item.invested, 0)
    expect(items.every((item) => Number.isInteger(item.shares))).toBe(true)
    expect(spent).toBeLessThanOrEqual(300)
    expect(300 - spent).toBeLessThan(90)
  })

  it('respeita o peso por ativo dentro da classe', () => {
    const assets = [fii('AAAA11', 0, 10, { targetPercent: 30 }), fii('BBBB11', 0, 10, { targetPercent: 10 })]
    const plan = planContribution(assets, 400, { 'Fundos imobiliários': 100 })
    const shares = Object.fromEntries(plan.classes[0].items.map((item) => [item.ticker, item.shares]))
    expect(shares).toEqual({ AAAA11: 30, BBBB11: 10 })
  })

  it('não gasta mais do que o aporte', () => {
    const assets = [fii('HGLG11', 3, 160), stock('ITSA4', 50, 11), fixed(500)]
    const plan = planContribution(assets, 777, { 'Fundos imobiliários': 40, Ações: 30, 'Renda fixa': 30 })
    expect(plan.invested + plan.leftover).toBeCloseTo(777)
    expect(plan.invested).toBeLessThanOrEqual(777 + 1e-6)
  })
})
