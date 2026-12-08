import { describe, expect, it } from 'vitest'
import { buildMonthRecap, defaultRecapMonth, featuredRecapMonth, previousMonth } from '@/lib/month-recap'

describe('featuredRecapMonth', () => {
  it('destaca no último dia do mês e na primeira semana do seguinte', () => {
    expect(featuredRecapMonth('2026-11-30')).toBe('2026-11')
    expect(featuredRecapMonth('2026-12-01')).toBe('2026-11')
    expect(featuredRecapMonth('2026-12-07')).toBe('2026-11')
    expect(featuredRecapMonth('2026-12-08')).toBeNull()
    expect(featuredRecapMonth('2027-01-03')).toBe('2026-12')
    expect(featuredRecapMonth('2028-02-29')).toBe('2028-02')
  })

  it('sem destaque, mostra o último mês terminado', () => {
    expect(defaultRecapMonth('2026-12-15')).toBe('2026-11')
    expect(previousMonth('2026-01')).toBe('2025-12')
  })
})

describe('buildMonthRecap', () => {
  const bills = [
    { title: 'Aluguel', amount: 1800, due_date: '2026-11-05', status: 'paid' },
    { title: 'Luz', amount: 200, due_date: '2026-11-06', status: 'paid' },
    { title: 'Internet', amount: 100, due_date: '2026-11-20', status: 'pending' },
    { title: 'Outro mês', amount: 999, due_date: '2026-12-01', status: 'pending' },
  ]
  const goals = [
    { id: 'a', title: 'Viagem', target_amount: 10000, current_amount: 2500, category: 'travel' },
    { id: 'b', title: 'Reserva', target_amount: 5000, current_amount: 4000, category: 'emergency' },
  ]

  it('resume contas, maior conta, semana mais pesada e sobra', () => {
    const recap = buildMonthRecap({ month: '2026-11', bills, goals, income: 4000 })
    expect(recap.bills).toEqual({ total: 2100, count: 3, paidCount: 2, allPaid: false })
    expect(recap.biggest).toMatchObject({ title: 'Aluguel', amount: 1800 })
    expect(recap.heaviestWeek).toEqual({ from: 1, to: 7, total: 2000 })
    expect(recap.sobra).toBe(1900)
    expect(recap.tone).toBe('good')
    expect(recap.headline).toBe('Novembro fechou no azul 🌱')
  })

  it('destaca a meta que mais recebeu no mês; sem histórico, a mais perto do alvo', () => {
    const withMoves = buildMonthRecap({
      month: '2026-11',
      bills,
      goals,
      movements: [
        { goal_id: 'a', amount: 500, created_at: '2026-11-10T12:00:00Z' },
        { goal_id: 'b', amount: 100, created_at: '2026-11-11T12:00:00Z' },
        { goal_id: 'b', amount: 900, created_at: '2026-10-11T12:00:00Z' },
        // 1º/11 às 01h UTC ainda é 31/10 em Brasília.
        { goal_id: 'b', amount: 5000, created_at: '2026-11-01T01:00:00Z' },
      ],
    })
    expect(withMoves.goal).toMatchObject({ title: 'Viagem', added: 500, percent: 25, stage: 'Broto' })
    expect(buildMonthRecap({ month: '2026-11', bills, goals }).goal).toMatchObject({ title: 'Reserva', added: null })
  })

  it('sem renda o tom é neutro e o mês todo pago comemora', () => {
    const recap = buildMonthRecap({ month: '2026-11', bills: bills.slice(0, 2), goals: [] })
    expect(recap.sobra).toBeNull()
    expect(recap.headline).toBe('Novembro com tudo pago 🎉')
    expect(buildMonthRecap({ month: '2026-11', bills, goals: [], income: 2000 }).tone).toBe('short')
  })
})
