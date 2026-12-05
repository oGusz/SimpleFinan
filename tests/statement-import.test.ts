import { describe, expect, it } from 'vitest'
import {
  categorizeDescription,
  entryKeys,
  parseAmount,
  parseDate,
  parseStatement,
  StatementError,
  toImportedRows,
} from '@/lib/statement-import'

const OFX_SGML = `OFXHEADER:100
DATA:OFXSGML
CHARSET:1252

<OFX>
<BANKMSGSRSV1><STMTTRNRS><STMTRS>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261103000000[-3:BRT]
<TRNAMT>-45.90
<FITID>abc-1
<MEMO>Compra no débito - IFOOD *RESTAURANTE
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261105
<TRNAMT>3500,00
<FITID>abc-2
<NAME>SALARIO EMPRESA X
</STMTTRN>
<STMTTRN>
<DTPOSTED>sem data
<TRNAMT>1.00
</STMTTRN>
</BANKTRANLIST>
</STMTRS></STMTTRNRS></BANKMSGSRSV1>
</OFX>`

describe('parseAmount', () => {
  it.each([
    ['1.234,56', 1234.56],
    ['-R$ 10,00', -10],
    ['R$ -10,00', -10],
    ['12.50', 12.5],
    ['-45.90', -45.9],
    ['(30,00)', -30],
    ['30,00-', -30],
    ['1,234.56', 1234.56],
    ['1.234.567', 1234567],
    ['+5', 5],
  ])('%s → %s', (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected)
  })

  it.each(['', 'abc', '1,2,3', 'R$'])('rejeita %j', (raw) => {
    expect(parseAmount(raw)).toBeNull()
  })
})

describe('parseDate', () => {
  it.each([
    ['03/11/2026', '2026-11-03'],
    ['3/11/26', '2026-11-03'],
    ['2026-11-03', '2026-11-03'],
    ['03-11-2026 14:22', '2026-11-03'],
  ])('%s → %s', (raw, expected) => {
    expect(parseDate(raw)).toBe(expected)
  })

  it.each(['31/02/2026', '2026/11/03x', 'ontem', '13/13/2026'])('rejeita %s', (raw) => {
    expect(parseDate(raw)).toBeNull()
  })
})

describe('parseStatement: OFX', () => {
  it('lê lançamentos do OFX 1.x e conta os inválidos', () => {
    const parsed = parseStatement(OFX_SGML)
    expect(parsed.format).toBe('ofx')
    expect(parsed.skippedRows).toBe(1)
    expect(parsed.entries).toEqual([
      { date: '2026-11-03', amount: -45.9, description: 'Compra no débito - IFOOD *RESTAURANTE', bankId: 'abc-1' },
      { date: '2026-11-05', amount: 3500, description: 'SALARIO EMPRESA X', bankId: 'abc-2' },
    ])
  })

  it('lê OFX 2.x (XML) com entidades', () => {
    const xml = '<?xml version="1.0"?><OFX><STMTTRN><DTPOSTED>20261201</DTPOSTED><TRNAMT>-9.90</TRNAMT><NAME>Padaria &amp; Café</NAME></STMTTRN></OFX>'
    expect(parseStatement(xml).entries).toEqual([{ date: '2026-12-01', amount: -9.9, description: 'Padaria & Café' }])
  })
})

describe('parseStatement: CSV', () => {
  it('extrato da conta do Nubank (vírgula, sinal no valor)', () => {
    const csv = 'Data,Valor,Identificador,Descrição\n01/11/2026,-25.50,id-1,"Compra no débito - Drogasil"\n02/11/2026,1000.00,id-2,Transferência recebida pelo Pix - FULANO\n'
    const { entries } = parseStatement(csv)
    expect(entries).toEqual([
      { date: '2026-11-01', amount: -25.5, description: 'Compra no débito - Drogasil', bankId: 'id-1' },
      { date: '2026-11-02', amount: 1000, description: 'Transferência recebida pelo Pix - FULANO', bankId: 'id-2' },
    ])
  })

  it('fatura do cartão do Nubank: valor positivo é gasto', () => {
    const csv = '﻿date,title,amount\n2026-11-10,Netflix.Com,55.90\n2026-11-12,Pagamento recebido,-300.00\n'
    const { entries } = parseStatement(csv)
    expect(entries.map((entry) => entry.amount)).toEqual([-55.9, 300])
  })

  it('ponto e vírgula, decimal com vírgula, cabeçalho depois de linhas de conta e linhas de saldo', () => {
    const csv = [
      'Extrato Conta Corrente',
      'Conta ;12345-6',
      '',
      'Data Lançamento;Histórico;Descrição;Valor;Saldo',
      '04/11/2026;Pix enviado;Mercado Bom Preço;-1.234,56;100,00',
      '05/11/2026;Saldo do dia;;0,00;100,00',
      '06/11/2026;Pix recebido;Fulano;200,00;300,00',
    ].join('\r\n')
    const { entries } = parseStatement(csv)
    expect(entries).toEqual([
      { date: '2026-11-04', amount: -1234.56, description: 'Pix enviado - Mercado Bom Preço' },
      { date: '2026-11-06', amount: 200, description: 'Pix recebido - Fulano' },
    ])
  })

  it('colunas separadas de crédito e débito', () => {
    const csv = 'Data;Descrição;Crédito;Débito\n01/11/2026;Tarifa;;12,90\n02/11/2026;Depósito;50,00;\n'
    expect(parseStatement(csv).entries.map((entry) => entry.amount)).toEqual([-12.9, 50])
  })

  it('explica quando não acha as colunas', () => {
    expect(() => parseStatement('nome,idade\nana,30')).toThrow(StatementError)
    expect(() => parseStatement('   ')).toThrow('vazio')
  })
})

describe('categorizeDescription', () => {
  it.each([
    ['Compra no débito - IFOOD *RESTAURANTE', 'Delivery'],
    ['UBER *TRIP', 'Transporte'],
    ['Drogasil 123', 'Farmácia'],
    ['MERCADOLIVRE*LOJA', 'Compras'],
    ['Supermercado Dia a Dia', 'Mercado'],
    ['Pagamento recebido', 'Pagamento de fatura'],
    ['Netflix.Com', 'Streaming'],
    ['Transferência enviada pelo Pix - FULANO', 'Transferências'],
    ['Aplicação RDB', 'Investimentos'],
    ['Família Silva', 'Outros'],
    ['Penelope Charmosa', 'Outros'],
  ])('%s → %s', (description, category) => {
    expect(categorizeDescription(description)).toBe(category)
  })
})

describe('chaves e linhas', () => {
  it('mesmo arquivo gera as mesmas chaves; lançamentos iguais no mesmo dia continuam separados', () => {
    const entries = [
      { date: '2026-11-01', amount: -5, description: 'Café' },
      { date: '2026-11-01', amount: -5, description: 'Café' },
    ]
    const keys = entryKeys(entries)
    expect(keys[0]).not.toBe(keys[1])
    expect(entryKeys(entries)).toEqual(keys)
    expect(keys[0]).toMatch(/^file:[0-9a-f]{32}$/)
  })

  it('a chave ignora maiúsculas e espaços da descrição', () => {
    const [a] = entryKeys([{ date: '2026-11-01', amount: -5, description: 'CAFÉ  da esquina' }])
    const [b] = entryKeys([{ date: '2026-11-01', amount: -5, description: 'café da esquina' }])
    expect(a).toBe(b)
  })

  it('linhas no formato de synced_transactions', () => {
    const [row] = toImportedRows([{ date: '2026-11-01', amount: -45.9, description: 'IFOOD' }], 'user-1', 'batch-1')
    expect(row).toMatchObject({
      user_id: 'user-1',
      item_id: 'file:batch-1',
      pluggy_account_id: 'file',
      amount: 45.9,
      type: 'DEBIT',
      date: '2026-11-01',
      category: 'Delivery',
    })
  })
})
