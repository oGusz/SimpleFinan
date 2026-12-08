import { describe, expect, it } from 'vitest'
import {
  billClosingDate,
  billKeyOf,
  buildCardsOverview,
  idealCardLimit,
  installmentsOf,
  isCardBill,
  previewPurchase,
  splitCeilings,
  splitInstallments,
  type CardPurchase,
  type CreditCard,
} from '@/lib/credit-cards'

const nubank: CreditCard = { id: 'nu', name: 'Nubank', bank_limit: 6000, closing_day: 3, due_day: 10, ceiling: null }
const c6: CreditCard = { id: 'c6', name: 'C6', bank_limit: 1500, closing_day: 20, due_day: 27, ceiling: null }
const lateClose: CreditCard = { id: 'x', name: 'X', bank_limit: null, closing_day: 28, due_day: 5, ceiling: null }

const purchase = (overrides: Partial<CardPurchase>): CardPurchase => ({
  id: 'p', card_id: 'nu', description: 'Compra', amount: 100, installments: 1, purchase_date: '2026-12-08', ...overrides,
})

describe('billKeyOf', () => {
  it('compra depois do fechamento vai para a fatura do mês seguinte', () => {
    expect(billKeyOf(nubank, '2026-12-08')).toBe('2027-01')
    expect(billKeyOf(nubank, '2026-12-02')).toBe('2026-12')
  })

  it('no dia do fechamento já vai para a próxima', () => {
    expect(billKeyOf(nubank, '2026-12-03')).toBe('2027-01')
  })

  it('vencimento antes do fechamento cai no mês seguinte ao fechamento', () => {
    expect(billKeyOf(lateClose, '2026-12-10')).toBe('2027-01')
    expect(billKeyOf(lateClose, '2026-12-29')).toBe('2027-02')
  })

  it('fechamento no dia 31 usa o último dia de fevereiro', () => {
    const card = { closing_day: 31, due_day: 8 }
    expect(billKeyOf(card, '2027-02-28')).toBe('2027-04')
    expect(billKeyOf(card, '2027-02-27')).toBe('2027-03')
    expect(billClosingDate(card, '2027-03')).toBe('2027-02-28')
  })
})

describe('parcelas', () => {
  it('a soma das parcelas bate com o total', () => {
    expect(splitInstallments(100, 3)).toEqual([33.34, 33.33, 33.33])
  })

  it('cada parcela cai numa fatura seguida', () => {
    const items = installmentsOf(purchase({ amount: 600, installments: 3 }), nubank)
    expect(items.map((item) => [item.billKey, item.number, item.amount])).toEqual([
      ['2027-01', 1, 200],
      ['2027-02', 2, 200],
      ['2027-03', 3, 200],
    ])
  })
})

describe('limite ideal', () => {
  it('tira contas, metas e 10% de folga da renda', () => {
    expect(idealCardLimit({ income: 4500, outsideCards: 1900, goals: 400 }).value).toBe(1750)
  })

  it('nunca fica negativo', () => {
    expect(idealCardLimit({ income: 1000, outsideCards: 2000, goals: 0 }).value).toBe(0)
  })

  it('divide pelo limite do banco e respeita o teto escolhido', () => {
    const auto = splitCeilings([nubank, c6], 1750)
    expect(auto.get('nu')?.value).toBe(1400)
    expect(auto.get('c6')?.value).toBe(350)
    const chosen = splitCeilings([{ ...nubank, ceiling: 1250 }, c6], 1750)
    expect(chosen.get('nu')).toEqual({ value: 1250, auto: false })
    expect(chosen.get('c6')).toEqual({ value: 500, auto: true })
  })
})

describe('buildCardsOverview', () => {
  const purchases = [
    purchase({ id: 'a', amount: 2380 }),
    purchase({ id: 'b', amount: 600, installments: 3, purchase_date: '2026-11-20' }),
    purchase({ id: 'c', card_id: 'c6', amount: 310, purchase_date: '2026-12-01' }),
  ]
  const overview = buildCardsOverview({
    cards: [{ ...nubank, ceiling: 1250 }, c6],
    purchases,
    today: '2026-12-08',
    ideal: idealCardLimit({ income: 4500, outsideCards: 1900, goals: 400 }),
  })

  it('soma a fatura aberta e mostra o que passa do teto', () => {
    const nu = overview.cards[0]
    expect(nu.openBillKey).toBe('2027-01')
    // A compra de 20/11 tem a 1ª parcela em dezembro e a 2ª na fatura aberta.
    expect(nu.openBill).toBe(2580)
    expect(nu.tone).toBe('over')
    expect(nu.futureCommitted).toBe(200)
    expect(overview.cards[1].openBill).toBe(310)
    expect(overview.cards[1].daysToClosing).toBe(12)
    expect(overview.overIdeal).toBe(2890 - 1750)
  })

  it('lista as compras por mês de vencimento, de todos os cartões', () => {
    const december = overview.bills[0]
    expect(december.billKey).toBe('2026-12')
    expect(december.cards.map((entry) => [entry.name, entry.total])).toEqual([['Nubank', 200], ['C6', 310]])
    const january = overview.bills[1]
    expect(january.total).toBe(2580)
    expect(january.cards[0].items.map((item) => `${item.number}/${item.of}`)).toEqual(['1/1', '2/3'])
  })

  it('prevê a compra antes de salvar', () => {
    const preview = previewPurchase({ card: { ...nubank, ceiling: 1250 }, summary: overview.cards[0], amount: 300, installments: 3, date: '2026-12-08' })
    expect(preview.schedule).toHaveLength(3)
    expect(preview.openAfter).toBe(2680)
    expect(preview.overCeiling).toBe(1430)
  })
})

it('reconhece fatura lançada como conta', () => {
  expect(isCardBill({ title: 'Fatura Nubank', category: 'Outros' })).toBe(true)
  expect(isCardBill({ title: 'Nubank', category: 'Cartão de Crédito' })).toBe(true)
  expect(isCardBill({ title: 'Aluguel', category: 'Moradia' })).toBe(false)
})

describe('closedUnderCeiling', () => {
  const build = (today: string, amount: number) =>
    buildCardsOverview({
      cards: [{ ...nubank, ceiling: 1000 }],
      purchases: [purchase({ amount, purchase_date: '2026-11-20' })],
      today,
      ideal: null,
    }).cards[0].closedUnderCeiling

  it('comemora a fatura que acabou de fechar dentro do teto', () => {
    // Nubank fecha dia 3: a compra de 20/11 está na fatura de dezembro, fechada em 3/12.
    expect(build('2026-12-08', 800)).toEqual({ billKey: '2026-12', total: 800 })
  })

  it('não comemora acima do teto nem muito depois do fechamento', () => {
    expect(build('2026-12-08', 1200)).toBeNull()
    expect(build('2026-12-20', 800)).toBeNull()
  })
})
