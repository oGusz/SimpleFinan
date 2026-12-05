import { describe, expect, it } from 'vitest'
import {
  annualFromDaily,
  compareClasses,
  incomeTaxRate,
  LCI_LCA_MIN_MONTHS,
  monthsUntil,
  requiredMonthly,
  simulateSavings,
} from '@/lib/fixed-income'

describe('IR regressivo', () => {
  it('segue as quatro faixas', () => {
    expect(incomeTaxRate(180)).toBe(0.225)
    expect(incomeTaxRate(181)).toBe(0.2)
    expect(incomeTaxRate(360)).toBe(0.2)
    expect(incomeTaxRate(720)).toBe(0.175)
    expect(incomeTaxRate(721)).toBe(0.15)
  })
})

describe('simulação', () => {
  it('sem juros, devolve só o que entrou', () => {
    const result = simulateSavings({ current: 1000, monthly: 100, months: 12, annualRatePct: 0, taxFree: false })
    // Guardado hoje + 11 aportes: o 12º mês é a data da meta.
    expect(result.contributed).toBe(2100)
    expect(result.net).toBeCloseTo(2100)
  })

  it('desconta IR só do ganho, pelo tempo de cada aporte', () => {
    const result = simulateSavings({ current: 1000, monthly: 0, months: 12, annualRatePct: 10, taxFree: false })
    expect(result.gross).toBeCloseTo(1100)
    // 12 meses = 365 dias: faixa de 17,5%.
    expect(result.tax).toBeCloseTo(100 * 0.175)
    expect(result.net).toBeCloseTo(1082.5)
  })

  it('isenta não paga IR', () => {
    const result = simulateSavings({ current: 1000, monthly: 0, months: 12, annualRatePct: 10, taxFree: true })
    expect(result.tax).toBe(0)
    expect(result.net).toBeCloseTo(1100)
  })

  it('aporte necessário bate o alvo líquido', () => {
    const monthly = requiredMonthly({ target: 10000, current: 2000, months: 24, annualRatePct: 12, taxFree: false })!
    const net = simulateSavings({ current: 2000, monthly, months: 24, annualRatePct: 12, taxFree: false }).net
    expect(net).toBeGreaterThanOrEqual(10000)
    expect(net).toBeLessThan(10001)
    expect(requiredMonthly({ target: 500, current: 1000, months: 6, annualRatePct: 10, taxFree: false })).toBe(0)
  })
})

describe('comparação de classes', () => {
  const base = { current: 5000, target: 20000, monthly: 500, selicPct: 15, cdiPct: 14.9 }

  it('meta curta descarta LCI/LCA pelo prazo mínimo', () => {
    const rows = compareClasses({ ...base, months: LCI_LCA_MIN_MONTHS - 1, needsDailyLiquidity: false })
    const lci = rows.find((row) => row.option.id === 'lci-lca')!
    expect(lci.fits).toBe(false)
    expect(rows.at(-1)!.option.id).toBe('lci-lca')
  })

  it('reserva de emergência só aceita liquidez diária', () => {
    const rows = compareClasses({ ...base, months: 24, needsDailyLiquidity: true })
    expect(rows.filter((row) => row.fits).map((row) => row.option.id).sort()).toEqual(['cdb-daily', 'tesouro-selic'])
  })

  it('ordena as que servem pelo valor líquido e usa o % informado', () => {
    const rows = compareClasses({ ...base, months: 36, needsDailyLiquidity: false, percents: { 'lci-lca': 95 } })
    const nets = rows.filter((row) => row.fits).map((row) => row.result.net)
    expect(nets).toEqual([...nets].sort((a, b) => b - a))
    const lci = rows.find((row) => row.option.id === 'lci-lca')!
    expect(lci.annualRatePct).toBeCloseTo(14.9 * 0.95)
    // Acima de 2 anos o IR é 15%: a LCI equivale a um CDB que pague a taxa dela / 0,85.
    expect(lci.equivalentTaxedRatePct).toBeCloseTo((14.9 * 0.95) / 0.85)
  })
})

describe('datas e taxas', () => {
  it('conta meses até o prazo', () => {
    expect(monthsUntil('2027-12-05', '2026-12-05')).toBe(12)
    expect(monthsUntil('2026-12-10', '2026-12-05')).toBe(1)
  })

  it('anualiza a taxa diária do CDI', () => {
    expect(annualFromDaily(0.055131)).toBeCloseTo(14.9, 0)
  })
})
