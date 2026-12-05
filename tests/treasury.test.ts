import { describe, expect, it } from 'vitest'
import { nominalFromReal, parseTreasuryCsv, pickTitle } from '@/lib/treasury'

const CSV = [
  '﻿Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha',
  'Tesouro Prefixado;01/01/2028;03/12/2026;13,40;13,52;850,10;849,00;849,00',
  'Tesouro Prefixado;01/01/2028;04/12/2026;13,55;13,67;851,10;850,00;850,00',
  'Tesouro Prefixado;01/01/2032;04/12/2026;13,90;14,02;500,10;499,00;499,00',
  'Tesouro IPCA+;15/05/2029;04/12/2026;7,61;7,73;3500,10;3499,00;3499,00',
  'Tesouro IPCA+ com Juros Semestrais;15/08/2030;04/12/2026;7,40;7,52;4400,10;4399,00;4399,00',
  'Tesouro Selic;01/03/2029;04/12/2026;0,05;0,06;17000,10;16999,00;16999,00',
  'Tesouro Prefixado;01/01/2026;04/12/2026;0,00;0,00;0;0;0',
  'Tesouro Prefixado;01/01/2030;04/12/2026;0,00;10,00;0;0;0',
].join('\r\n')

describe('Tesouro Direto', () => {
  it('lê só o dia mais recente, sem títulos com cupom, Selic ou fechados para compra', () => {
    expect(parseTreasuryCsv(CSV)).toEqual([
      { kind: 'ipca', maturity: '2029-05-15', rate: 7.61, base_date: '2026-12-04' },
      { kind: 'prefixado', maturity: '2028-01-01', rate: 13.55, base_date: '2026-12-04' },
      { kind: 'prefixado', maturity: '2032-01-01', rate: 13.9, base_date: '2026-12-04' },
    ])
  })

  it('devolve vazio quando faltam colunas', () => {
    expect(parseTreasuryCsv('a;b\n1;2')).toEqual([])
  })

  it('escolhe o primeiro vencimento a partir da data da meta', () => {
    const titles = parseTreasuryCsv(CSV)
    expect(pickTitle(titles, 'prefixado', '2027-06-01')?.maturity).toBe('2028-01-01')
    expect(pickTitle(titles, 'prefixado', '2028-01-01')?.maturity).toBe('2028-01-01')
    expect(pickTitle(titles, 'prefixado', '2028-01-02')?.maturity).toBe('2032-01-01')
    expect(pickTitle(titles, 'ipca', '2030-01-01')).toBeNull()
  })

  it('compõe a taxa real com a inflação', () => {
    expect(nominalFromReal(7, 4.5)).toBeCloseTo(11.815)
  })
})
