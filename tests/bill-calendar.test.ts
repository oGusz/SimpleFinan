import { describe, expect, it } from 'vitest'
import { billDayStatus, buildMonthGrid, summarizeByDay } from '@/lib/bill-calendar'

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
        { due_date: '2026-12-05T00:00:00', status: 'paid' },
        { due_date: '2026-12-05', status: 'pending' },
        { due_date: '2026-12-15', status: 'paid' },
        { due_date: '', status: 'pending' },
      ],
      '2026-12-10',
    )
    expect(days.get('2026-12-05')).toEqual({ count: 2, status: 'overdue' })
    expect(days.get('2026-12-15')).toEqual({ count: 1, status: 'paid' })
    expect(days.size).toBe(2)
  })
})
