import { describe, expect, it } from 'vitest'
import {
  buildFiiInsights,
  buildFiiRows,
  parseCvmNumber,
  segmentConcentration,
  sortFiiInsights,
  tickerFromIsin,
  type FiiRow,
} from '@/lib/fii'

const GERAL_HEADER =
  'CNPJ_Fundo_Classe;Data_Referencia;Versao;Data_Entrega;Nome_Fundo_Classe;Data_Funcionamento;Publico_Alvo;Codigo_ISIN;Quantidade_Cotas_Emitidas;Mandato;Segmento_Atuacao;Tipo_Gestao'
const COMPLEMENTO_HEADER =
  'CNPJ_Fundo_Classe;Data_Referencia;Versao;Data_Entrega;Total_Numero_Cotistas;Valor_Ativo;Patrimonio_Liquido;Cotas_Emitidas;Valor_Patrimonial_Cotas;Percentual_Dividend_Yield_Mes'

describe('leitura do informe mensal', () => {
  it('converte ISIN de cota em código de negociação', () => {
    expect(tickerFromIsin('BRHGLGCTF004')).toBe('HGLG11')
    expect(tickerFromIsin('BRPETRACNPR6')).toBeNull()
    expect(tickerFromIsin('')).toBeNull()
  })

  it('lê números com ponto ou vírgula', () => {
    expect(parseCvmNumber('158.32')).toBe(158.32)
    expect(parseCvmNumber('158,32')).toBe(158.32)
    expect(parseCvmNumber('')).toBeNull()
    expect(parseCvmNumber('abc')).toBeNull()
  })

  it('junta geral e complemento, fica com a última versão e monta o histórico', () => {
    const geral = [
      GERAL_HEADER,
      '11.728.688/0001-47;2026-09-01;1;2026-10-10;CSHG LOGISTICA FII;2010-01-01;Investidores em Geral;BRHGLGCTF004;1000;Renda;Logística;Ativa',
      '11.728.688/0001-47;2026-10-01;1;2026-11-10;CSHG LOGISTICA FII;2010-01-01;Investidores em Geral;BRHGLGCTF004;1000;Renda;Logística;Ativa',
      '99.999.999/0001-99;2026-10-01;1;2026-11-10;FUNDO SEM COTA LISTADA;2010-01-01;Investidores Qualificados;;1000;Renda;Lajes Corporativas;Ativa',
    ].join('\n')
    const complemento = [
      COMPLEMENTO_HEADER,
      '11.728.688/0001-47;2026-09-01;1;2026-10-10;400000;5000000000;4500000000;28000000;160.10;0.0072',
      '11.728.688/0001-47;2026-10-01;1;2026-11-10;401000;5000000000;4480000000;28000000;158.00;0.0070',
      // Reenvio corrige o valor de outubro.
      '11.728.688/0001-47;2026-10-01;2;2026-11-20;401500;5000000000;4480000000;28000000;158.32;0.0070',
    ].join('\n')

    const rows = buildFiiRows([{ geral, complemento }])
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      ticker: 'HGLG11',
      segment: 'Logística',
      reference_month: '2026-10',
      vp_per_share: 158.32,
      shareholders: 401500,
      vp_history: { '2026-09': 160.1, '2026-10': 158.32 },
    })
  })

  it('aceita o cabeçalho antigo, sem o sufixo _Classe', () => {
    const geral = ['CNPJ_Fundo;Data_Referencia;Versao;Nome_Fundo;Codigo_ISIN;Segmento_Atuacao', 'X;2025-05-01;1;FUNDO X;BRXPMLCTF000;Shoppings'].join('\n')
    const complemento = ['CNPJ_Fundo;Data_Referencia;Versao;Valor_Patrimonial_Cotas', 'X;2025-05-01;1;110.5'].join('\n')
    expect(buildFiiRows([{ geral, complemento }])[0]).toMatchObject({ ticker: 'XPML11', vp_per_share: 110.5, segment: 'Shoppings' })
  })
})

describe('pontos de atenção', () => {
  const fund = (vp: number, history: Record<string, number> = {}, segment = 'Logística'): Pick<FiiRow, 'segment' | 'vp_per_share' | 'vp_history'> => ({
    segment,
    vp_per_share: vp,
    vp_history: history,
  })

  it('avisa provento abaixo da média, P/VP longe da média e peso longe do alvo', () => {
    const [insight] = buildFiiInsights(
      [
        {
          ticker: 'HGLG11',
          quantity: 100,
          price: 145,
          dividendTotal12m: 13.2,
          dividendEvents: [
            { date: '2026-10-15', amount: 1.1 },
            { date: '2026-11-14', amount: 0.9 },
          ],
          targetPercent: 20,
        },
        { ticker: 'XPML11', quantity: 10, price: 100, targetPercent: 80 },
      ],
      new Map([['HGLG11', fund(158, { '2026-09': 160, '2026-10': 158 })]]),
      { HGLG11: { '2026-09': 160, '2026-10': 166 } },
    )
    expect(insight.pvp).toBeCloseTo(145 / 158)
    expect(insight.pvpAverage).toBeCloseTo((1 + 166 / 158) / 2)
    expect(insight.lastDividendChange).toBeCloseTo((0.9 / 1.1 - 1) * 100)
    expect(insight.weight).toBeCloseTo((14500 / 15500) * 100)
    expect(insight.target).toBe(20)
    expect(insight.alerts).toHaveLength(3)
    expect(insight.alerts[0]).toContain('menor que a média')
  })

  it('sem dado não inventa alerta', () => {
    const [insight] = buildFiiInsights([{ ticker: 'ABCD11', quantity: 1, price: 10 }], new Map())
    expect(insight.pvp).toBeNull()
    expect(insight.target).toBeNull()
    expect(insight.alerts).toEqual([])
  })

  it('aponta segmento acima de metade dos FIIs', () => {
    const insights = buildFiiInsights(
      [
        { ticker: 'AAAA11', quantity: 10, price: 100 },
        { ticker: 'BBBB11', quantity: 5, price: 100 },
        { ticker: 'CCCC11', quantity: 5, price: 100 },
      ],
      new Map([
        ['AAAA11', fund(100)],
        ['BBBB11', fund(100)],
        ['CCCC11', fund(100, {}, 'Shoppings')],
      ]),
    )
    expect(segmentConcentration(insights)).toEqual({ segment: 'Logística', percent: 75 })
  })

  it('ordena pelo critério escolhido e deixa sem dado no fim', () => {
    const insights = buildFiiInsights(
      [
        { ticker: 'AAAA11', quantity: 10, price: 100, dividendTotal12m: 8 },
        { ticker: 'BBBB11', quantity: 10, price: 100, dividendTotal12m: 12 },
        { ticker: 'CCCC11', quantity: 30, price: 100 },
      ],
      new Map([
        ['AAAA11', fund(125)],
        ['BBBB11', fund(95)],
      ]),
    )
    expect(sortFiiInsights(insights, 'dividend-yield').map((item) => item.ticker)).toEqual(['BBBB11', 'AAAA11', 'CCCC11'])
    expect(sortFiiInsights(insights, 'pvp').map((item) => item.ticker)).toEqual(['AAAA11', 'BBBB11', 'CCCC11'])
    expect(sortFiiInsights(insights, 'weight').map((item) => item.ticker)).toEqual(['AAAA11', 'BBBB11', 'CCCC11'])
  })
})
