import { describe, expect, it } from 'vitest'
import { billDayStatus, buildMonthGrid, heatByDay, summarizeByDay } from '@/lib/bill-calendar'
import { billIconKey } from '@/lib/bill-icons'
import { BRAND_DOMAINS, billBrandDomain, brandMonogram } from '@/lib/bill-brands'

describe('buildMonthGrid', () => {
  it('começa no domingo e completa a última semana', () => {
    // Dezembro de 2026 começa numa terça e tem 31 dias.
    const weeks = buildMonthGrid(2026, 12)
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([null, null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(weeks[4]).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null])
  })

  it('conta fevereiro bissexto', () => {
    const days = buildMonthGrid(2028, 2).flat().filter(Boolean)
    expect(days).toHaveLength(29)
    expect(days.at(-1)).toBe('2028-02-29')
  })

  it('mês que cabe em quatro semanas', () => {
    // Fevereiro de 2026 começa num domingo e tem 28 dias.
    expect(buildMonthGrid(2026, 2)).toHaveLength(4)
  })
})

describe('billDayStatus', () => {
  const today = '2026-12-10'

  it('separa paga, atrasada, hoje e futura', () => {
    expect(billDayStatus({ due_date: '2026-12-01', status: 'paid' }, today)).toBe('paid')
    expect(billDayStatus({ due_date: '2026-12-01', status: 'pending' }, today)).toBe('overdue')
    expect(billDayStatus({ due_date: '2026-12-10', status: 'pending' }, today)).toBe('attention')
    expect(billDayStatus({ due_date: '2026-12-20', status: 'pending' }, today)).toBe('upcoming')
  })

  it('fatura do banco vencida não é acusada de atraso', () => {
    expect(billDayStatus({ due_date: '2026-12-01', status: 'pending', read_only: true }, today)).toBe('upcoming')
  })

  it('a confirmar e parcial pedem atenção', () => {
    expect(billDayStatus({ due_date: '2026-12-01', status: 'unconfirmed' }, today)).toBe('attention')
    expect(billDayStatus({ due_date: '2026-12-20', status: 'partial' }, today)).toBe('attention')
  })
})

describe('summarizeByDay', () => {
  it('conta as contas do dia e mostra o pior status', () => {
    const days = summarizeByDay(
      [
        { due_date: '2026-12-05T00:00:00', status: 'paid', title: 'Netflix' },
        { due_date: '2026-12-05', status: 'pending', title: 'Parcela do carro' },
        { due_date: '2026-12-15', status: 'paid', title: 'Conta de água' },
        { due_date: '', status: 'pending' },
      ],
      '2026-12-10',
    )
    expect(days.get('2026-12-05')).toEqual({ count: 2, status: 'overdue', icon: 'car', brand: null, total: 0 })
    expect(days.get('2026-12-15')).toEqual({ count: 1, status: 'paid', icon: 'water', brand: null, total: 0 })
    expect(days.size).toBe(2)
  })
})

describe('billIconKey', () => {
  const key = (title: string, category?: string) => billIconKey({ title, category })

  it('reconhece contas comuns pelo nome, sem acento e sem diferenciar maiúsculas', () => {
    expect(key('Netflix')).toBe('streaming')
    expect(key('Disney+')).toBe('streaming')
    expect(key('Spotify Família')).toBe('music')
    expect(key('YouTube Music')).toBe('music')
    expect(key('Parcela do carro')).toBe('car')
    expect(key('IPVA 2027')).toBe('car')
    expect(key('Conta de Água')).toBe('water')
    expect(key('Luz - Enel')).toBe('power')
    expect(key('Gás')).toBe('gas')
    expect(key('Internet Vivo Fibra')).toBe('internet')
    expect(key('Aluguel')).toBe('home')
    expect(key('Plano de saúde')).toBe('health')
    expect(key('Academia')).toBe('gym')
  })

  it('não confunde palavras parecidas', () => {
    expect(key('Gasolina')).toBe('fuel')
    expect(key('Netflix')).not.toBe('internet')
    expect(key('Seguro do carro')).toBe('car')
    expect(key('Seguro de vida')).toBe('insurance')
  })

  it('sem pista no nome, usa a categoria; sem nada, ícone genérico', () => {
    expect(key('Fatura', 'Cartão de Crédito')).toBe('card')
    expect(key('Dona Maria', 'Moradia')).toBe('home')
    expect(key('Dona Maria', 'Outros')).toBe('other')
    expect(billIconKey({})).toBe('other')
  })
})

describe('billBrandDomain', () => {
  it('acha a empresa pelo nome da conta', () => {
    expect(billBrandDomain('iFood')).toBe('ifood.com.br')
    expect(billBrandDomain('Netflix Premium')).toBe('netflix.com')
    expect(billBrandDomain('Corrida Uber')).toBe('uber.com')
    expect(billBrandDomain('Airbnb viagem')).toBe('airbnb.com')
    expect(billBrandDomain('Disney+')).toBe('disneyplus.com')
    expect(billBrandDomain('Fatura Nubank')).toBe('nubank.com.br')
    expect(billBrandDomain('Conta Sabesp')).toBe('sabesp.com.br')
    expect(billBrandDomain('Youse')).toBe('youse.com.br')
    expect(billBrandDomain('Vivo celular')).toBe('vivo.com.br')
  })

  it('prefere o nome mais completo e só aceita palavra inteira', () => {
    expect(billBrandDomain('Mercado Pago')).toBe('mercadopago.com.br')
    expect(billBrandDomain('Amazon Prime')).toBe('primevideo.com')
    expect(billBrandDomain('Amazon')).toBe('amazon.com.br')
    expect(billBrandDomain('Nuvem')).toBeNull()
    expect(billBrandDomain('Internet')).toBeNull()
    expect(billBrandDomain('Parcela do Gol')).toBeNull()
    expect(billBrandDomain('Aluguel')).toBeNull()
  })

  it('a rota de logos só aceita domínios da lista', () => {
    expect(BRAND_DOMAINS.has('ifood.com.br')).toBe(true)
    expect(BRAND_DOMAINS.has('example.com')).toBe(false)
  })
})

describe('summarizeByDay com logos', () => {
  it('com a mesma situação, o dia mostra a conta que tem logo', () => {
    const days = summarizeByDay(
      [
        { due_date: '2026-12-22', status: 'pending', title: 'Seguro' },
        { due_date: '2026-12-22', status: 'pending', title: 'Spotify' },
        { due_date: '2026-12-22', status: 'pending', title: 'Cartão C6' },
      ],
      '2026-12-10',
    )
    expect(days.get('2026-12-22')).toMatchObject({ count: 3, brand: 'spotify.com' })
  })

  it('a situação pior ainda vence o logo', () => {
    const days = summarizeByDay(
      [
        { due_date: '2026-12-05', status: 'pending', title: 'Spotify' },
        { due_date: '2026-12-05', status: 'pending', title: 'Luz' },
      ],
      '2026-12-05',
    )
    expect(days.get('2026-12-05')).toMatchObject({ status: 'attention', brand: 'spotify.com' })
  })
})

describe('brandMonogram', () => {
  it('a Vivo usa selo próprio, nítido; as demais usam imagem', () => {
    expect(brandMonogram('vivo.com.br')).toMatchObject({ text: 'vivo' })
    expect(brandMonogram('ifood.com.br')).toBeNull()
  })
})

describe('heatByDay', () => {
  const today = '2026-12-01'
  it('compara cada dia com o mais pesado do mês', () => {
    const days = summarizeByDay(
      [
        { due_date: '2026-12-05', status: 'pending', amount: 1200 },
        { due_date: '2026-12-10', status: 'pending', amount: 500 },
        { due_date: '2026-12-10', status: 'paid', amount: 200 },
        { due_date: '2026-12-20', status: 'pending', amount: 90 },
      ],
      today,
    )
    expect(days.get('2026-12-10')?.total).toBe(700)
    const heat = heatByDay(days)
    expect(heat.get('2026-12-05')).toBe(3)
    expect(heat.get('2026-12-10')).toBe(2)
    expect(heat.get('2026-12-20')).toBe(1)
    expect(heat.get('2026-12-21')).toBeUndefined()
  })

  it('sem valores, todo dia com conta fica leve', () => {
    const heat = heatByDay(summarizeByDay([{ due_date: '2026-12-05', status: 'pending' }], today))
    expect(heat.get('2026-12-05')).toBe(1)
  })
})
