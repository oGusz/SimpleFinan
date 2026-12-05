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

  const titles = [
    { kind: 'prefixado' as const, maturity: '2028-01-01', rate: 13.5, base_date: '2026-12-04' },
    { kind: 'prefixado' as const, maturity: '2032-01-01', rate: 13.9, base_date: '2026-12-04' },
    { kind: 'ipca' as const, maturity: '2029-05-15', rate: 7.6, base_date: '2026-12-04' },
  ]

  it('sem títulos do Tesouro, Prefixado e IPCA+ ficam de fora', () => {
    const rows = compareClasses({ ...base, months: 12, needsDailyLiquidity: false })
    expect(rows.some((row) => row.option.id === 'tesouro-prefixado' || row.option.id === 'tesouro-ipca')).toBe(false)
  })

  it('usa o título que vence logo depois da meta e soma o IPCA suposto', () => {
    const rows = compareClasses({
      ...base,
      months: 24,
      needsDailyLiquidity: false,
      treasury: { titles, goalDate: '2028-12-05', inflationPct: 4.5 },
    })
    const pre = rows.find((row) => row.option.id === 'tesouro-prefixado')!
    expect(pre.title?.maturity).toBe('2032-01-01')
    expect(pre.annualRatePct).toBe(13.9)
    const ipca = rows.find((row) => row.option.id === 'tesouro-ipca')!
    expect(ipca.title?.maturity).toBe('2029-05-15')
    expect(ipca.annualRatePct).toBeCloseTo((1.076 * 1.045 - 1) * 100)
    expect(ipca.fits).toBe(true)
  })

  it('descarta o título quando nenhum vence depois da meta ou falta o IPCA', () => {
    const rows = compareClasses({
      ...base,
      months: 72,
      needsDailyLiquidity: false,
      treasury: { titles, goalDate: '2030-01-01', inflationPct: null },
    })
    expect(rows.find((row) => row.option.id === 'tesouro-ipca')!.fits).toBe(false)
    expect(rows.find((row) => row.option.id === 'tesouro-prefixado')!.fits).toBe(true)
    const late = compareClasses({ ...base, months: 72, needsDailyLiquidity: false, treasury: { titles, goalDate: '2033-01-01', inflationPct: 4 } })
    expect(late.find((row) => row.option.id === 'tesouro-prefixado')!.reason).toMatch(/Nenhum título/)
  })

  it('reserva de emergência descarta Prefixado e IPCA+', () => {
    const rows = compareClasses({ ...base, months: 24, needsDailyLiquidity: true, treasury: { titles, goalDate: '2028-12-05', inflationPct: 4 } })
    expect(rows.filter((row) => row.fits).map((row) => row.option.id).sort()).toEqual(['cdb-daily', 'tesouro-selic'])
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
