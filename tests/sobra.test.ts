import { describe, expect, it } from 'vitest'
import { buildSobraView, daysLeftInMonth } from '@/lib/sobra'

describe('daysLeftInMonth', () => {
  it('conta o dia de hoje', () => {
    expect(daysLeftInMonth('2026-12-08')).toBe(24)
    expect(daysLeftInMonth('2026-12-31')).toBe(1)
    expect(daysLeftInMonth('2026-02-28')).toBe(1)
  })
})

describe('buildSobraView', () => {
  const base = { income: 6500, fixed: 3400, today: '2026-12-08' }

  it('mês com folga: broto crescendo e barra com a sobra', () => {
    const view = buildSobraView({ ...base, variable: 1860, surplus: 1240 })
    expect(view.tone).toBe('good')
    expect(view.amount).toBe(1240)
    expect(view.growth).toBeCloseTo(1240 / 1300)
    expect(view.parts.map((part) => part.key)).toEqual(['fixed', 'variable', 'surplus'])
    expect(view.parts.reduce((sum, part) => sum + part.share, 0)).toBeCloseTo(1)
  })

  it('sobra pequena pede atenção', () => {
    const view = buildSobraView({ ...base, variable: 2700, surplus: 400 })
    expect(view.tone).toBe('tight')
    expect(view.message).toContain('Sobra pouco')
  })

  it('mês no vermelho: diz quanto cortar por dia, arredondando para cima', () => {
    const view = buildSobraView({ ...base, variable: 3520, surplus: -420 })
    expect(view.tone).toBe('short')
    expect(view.label).toBe('Vai faltar no fim do mês')
    expect(view.amount).toBe(420)
    expect(view.growth).toBe(0)
    expect(view.message).toMatch(/R\$\s18 por dia/)
    expect(view.parts.some((part) => part.key === 'surplus')).toBe(false)
  })

  it('último dia do mês', () => {
    const view = buildSobraView({ ...base, variable: 1860, surplus: 1240, today: '2026-12-31' })
    expect(view.message.startsWith('Último dia do mês.')).toBe(true)
  })
})
