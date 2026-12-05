import { describe, expect, it } from 'vitest'
import {
  buildSalaryPlan,
  buildStrategies,
  classifyBill,
  daysUntilPayday,
  recommendStrategy,
  suggestPayFirstPercent,
  summarizeSpending,
  type PlanBill,
} from '@/lib/salary-plan'
import { decryptAmount, encryptAmount } from '@/lib/salary-crypto'

const bill = (overrides: Partial<PlanBill>): PlanBill => ({
  title: 'Conta',
  amount: 100,
  due_date: '2026-12-10',
  category: 'Outros',
  is_recurring: false,
  status: 'pending',
  ...overrides,
})

describe('classifyBill', () => {
  it('usa o título antes da categoria', () => {
    expect(classifyBill(bill({ title: 'Netflix', category: 'Serviços' })).kind).toBe('lifestyle')
    expect(classifyBill(bill({ title: 'Conta de luz', category: 'Outros' })).kind).toBe('essential')
  })

  it('não casa pedaço de palavra', () => {
    expect(classifyBill(bill({ title: 'Barbearia', category: 'Outros' })).uncertain).toBe(true)
  })

  it('marca como incerto o que é Cartão ou Outros sem pista no título', () => {
    const result = classifyBill(bill({ title: 'Fatura Nubank', category: 'Cartão de Crédito' }))
    expect(result.kind).toBe('lifestyle')
    expect(result.uncertain).toBe(true)
  })

  it('a escolha da pessoa vale para o título normalizado', () => {
    const result = classifyBill(bill({ title: '  Fatura   Nubank ', category: 'Cartão de Crédito' }), {
      'fatura nubank': 'essential',
    })
    expect(result).toMatchObject({ kind: 'essential', chosen: true, uncertain: false })
  })

  it('reconhece assinatura só quando é recorrente', () => {
    expect(classifyBill(bill({ title: 'Spotify', is_recurring: true })).subscription).toBe(true)
    expect(classifyBill(bill({ title: 'Spotify', is_recurring: false })).subscription).toBe(false)
  })
})

describe('estratégias', () => {
  const bills = [
    bill({ title: 'Aluguel', amount: 1500, category: 'Moradia', is_recurring: true }),
    bill({ title: 'Mercado', amount: 800, category: 'Alimentação' }),
    bill({ title: 'Faculdade', amount: 400, category: 'Educação', is_recurring: true }),
    bill({ title: 'iFood', amount: 600, category: 'Outros' }),
    bill({ title: 'Netflix', amount: 50, category: 'Serviços', is_recurring: true }),
  ].map((item) => classifyBill(item))
  const spending = summarizeSpending(bills)

  it('soma por tipo de gasto', () => {
    expect(spending).toMatchObject({ total: 3350, essential: 2700, lifestyle: 650, education: 400, fixed: 1950 })
    expect(spending.subscriptions).toEqual({ total: 50, titles: ['Netflix'] })
  })

  it('aponta a faixa que passou do limite na 50/30/20', () => {
    const [fiftyThirty] = buildStrategies(5000, spending, { payFirstPercent: 15, goalsMonthly: 0 })
    expect(fiftyThirty.buckets[0]).toMatchObject({ label: 'Essenciais', target: 2500, actual: 2700, over: 200 })
    expect(fiftyThirty.fits).toBe(false)
  })

  it('6 potes separa educação das necessidades', () => {
    const potes = buildStrategies(5000, spending, { payFirstPercent: 15, goalsMonthly: 0 }).find((item) => item.id === 'seis-potes')!
    expect(potes.buckets.find((item) => item.label === 'Necessidades')?.actual).toBe(2300)
    expect(potes.buckets.find((item) => item.label === 'Educação')?.actual).toBe(400)
  })

  it('sugere a que mais guarda entre as que cabem', () => {
    const strategies = buildStrategies(5000, spending, { payFirstPercent: 15, goalsMonthly: 0 })
    // 70/20/10 cabe (3350 <= 3500) e guarda 30%; pague-se primeiro cabe e guarda 15%.
    expect(recommendStrategy(strategies)).toBe('70-20-10')
  })

  it('sem nenhuma que caiba, sugere a que passa menos', () => {
    const strategies = buildStrategies(3000, spending, { payFirstPercent: 15, goalsMonthly: 0 })
    expect(strategies.filter((item) => item.id !== 'base-zero').every((item) => !item.fits)).toBe(true)
    expect(recommendStrategy(strategies)).toBe('pague-se-primeiro')
  })

  it('base zero mostra o que fica sem destino depois das metas', () => {
    const baseZero = buildStrategies(5000, spending, { payFirstPercent: 15, goalsMonthly: 1000 }).find((item) => item.id === 'base-zero')!
    expect(baseZero.buckets.at(-1)).toMatchObject({ label: 'Sem destino', target: 650 })
    expect(baseZero.fits).toBe(true)
  })
})

describe('buildSalaryPlan', () => {
  const current = [
    bill({ title: 'Aluguel', amount: 2000, category: 'Moradia', is_recurring: true }),
    bill({ title: 'Mercado', amount: 900, category: 'Alimentação' }),
  ].map((item) => classifyBill(item))
  const past = (amount: number) => ({
    bills: [
      bill({ title: 'Aluguel', amount: 2000, category: 'Moradia', is_recurring: true }),
      bill({ title: 'Mercado', amount, category: 'Alimentação' }),
    ].map((item) => classifyBill(item)),
  })

  const base = {
    salary: 3000,
    extraIncome: 0,
    payday: 5,
    strategy: null,
    goalsMonthly: 0,
    bills: current,
    today: '2026-12-10',
  }

  it('prevê falta usando a média do gasto variável', () => {
    const plan = buildSalaryPlan({ ...base, history: [past(1200), past(1200), past(1200)] })
    expect(plan.expectedVariable).toBe(1200)
    expect(plan.projectedSurplus).toBe(-200)
    expect(plan.alerts[0]).toMatchObject({ id: 'forecast-negative', level: 'danger' })
  })

  it('avisa quando as contas fixas passam de metade da renda', () => {
    const plan = buildSalaryPlan({ ...base, history: [] })
    expect(plan.fixedRatio).toBeCloseTo(2000 / 3000)
    expect(plan.alerts.some((alert) => alert.id === 'fixed-commitment')).toBe(true)
  })

  it('aponta categoria que subiu bem acima da média', () => {
    const plan = buildSalaryPlan({ ...base, salary: 10000, history: [past(500), past(500), past(500)] })
    expect(plan.alerts.some((alert) => alert.id === 'rising-Alimentação')).toBe(true)
  })

  it('calcula quanto dá para gastar por dia até o salário', () => {
    const plan = buildSalaryPlan({ ...base, salary: 5000, history: [] })
    // Do dia 10/12 ao dia 5/1 são 26 dias; sobram 5000 - 2900 = 2100.
    expect(plan.daysToPayday).toBe(26)
    expect(plan.dailyBudget).toBeCloseTo(2100 / 26)
  })
})

describe('suggestPayFirstPercent', () => {
  it('escolhe o maior múltiplo de 5% que ainda cobre os gastos, até 20%', () => {
    expect(suggestPayFirstPercent(5000, 4200)).toBe(15)
    expect(suggestPayFirstPercent(5000, 1000)).toBe(20)
  })

  it('nunca fica abaixo de 5%, mesmo com o mês apertado', () => {
    expect(suggestPayFirstPercent(3000, 3500)).toBe(5)
    expect(suggestPayFirstPercent(0, 100)).toBe(5)
  })

  it('o plano usa o percentual calculado, sem perguntar à pessoa', () => {
    const plan = buildSalaryPlan({
      salary: 5000,
      extraIncome: 0,
      payday: null,
      strategy: null,
      goalsMonthly: 0,
      bills: [classifyBill(bill({ title: 'Aluguel', amount: 4200, category: 'Moradia', is_recurring: true }))],
      history: [],
      today: '2026-12-10',
    })
    expect(plan.payFirstPercent).toBe(15)
    const payFirst = plan.strategies.find((item) => item.id === 'pague-se-primeiro')!
    expect(payFirst.buckets[0]).toMatchObject({ percent: 15, target: 750 })
    expect(payFirst.fits).toBe(true)
  })
})

describe('daysUntilPayday', () => {
  it('conta até o pagamento deste mês ou do próximo', () => {
    expect(daysUntilPayday('2026-12-01', 5)).toBe(4)
    expect(daysUntilPayday('2026-12-05', 5)).toBe(31)
  })

  it('usa o último dia quando o mês é mais curto', () => {
    expect(daysUntilPayday('2027-02-10', 31)).toBe(18)
  })
})

describe('salary-crypto', () => {
  const secret = 'uma-chave-de-teste-bem-longa'

  it('cifra e decifra o valor', () => {
    const payload = encryptAmount(4321.5, 'user-a', secret)
    expect(payload).not.toContain('4321')
    expect(decryptAmount(payload, 'user-a', secret)).toBe(4321.5)
  })

  it('não decifra com outra conta nem com outra chave', () => {
    const payload = encryptAmount(1000, 'user-a', secret)
    expect(decryptAmount(payload, 'user-b', secret)).toBeNull()
    expect(decryptAmount(payload, 'user-a', 'outra-chave-de-teste-longa')).toBeNull()
  })

  it('recusa chave curta', () => {
    expect(() => encryptAmount(1, 'user-a', 'curta')).toThrow()
  })
})
