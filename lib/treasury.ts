// Taxas do Tesouro Direto (dados abertos do Tesouro Transparente). Funções puras;
// quem baixa e grava é lib/treasury-sync.ts.

/** Histórico de preços e taxas dos títulos ofertados, um arquivo só com todos os dias. */
export const TREASURY_CSV_URL =
  'https://www.tesourotransparente.gov.br/ckan/dataset/df56aa42-484a-4a59-8184-7676580c81e3/resource/796d2059-14e9-44e3-80c9-2d9e30b405c1/download/PrecoTaxaTesouroDireto.csv'

export type TreasuryKind = 'prefixado' | 'ipca'

/** Só os títulos sem cupom: com juros semestrais, parte do rendimento sai antes da data da meta. */
const KINDS: Record<string, TreasuryKind> = {
  'tesouro prefixado': 'prefixado',
  'tesouro ipca+': 'ipca',
}

export interface TreasuryTitle {
  kind: TreasuryKind
  /** YYYY-MM-DD */
  maturity: string
  /** % ao ano: prefixada no Prefixado, acima do IPCA no IPCA+. */
  rate: number
  /** Dia da taxa, YYYY-MM-DD. */
  base_date: string
}

const brDate = (text: string) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim())
  return match ? `${match[3]}-${match[2]}-${match[1]}` : null
}

const brNumber = (text: string) => {
  const value = Number(text.trim().replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(value) ? value : null
}

/**
 * Títulos à venda no dia mais recente do arquivo. Taxa de compra zero ou vazia quer dizer que o
 * título não estava aberto para compra naquele dia.
 */
export function parseTreasuryCsv(text: string): TreasuryTitle[] {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '')
  if (lines.length < 2) return []
  const header = lines[0].replace(/^﻿/, '').split(';').map((name) => name.trim().toLowerCase())
  const col = {
    type: header.indexOf('tipo titulo'),
    maturity: header.indexOf('data vencimento'),
    base: header.indexOf('data base'),
    rate: header.indexOf('taxa compra manha'),
  }
  if (Object.values(col).some((index) => index < 0)) return []

  const rows: TreasuryTitle[] = []
  let latest = ''
  for (const line of lines.slice(1)) {
    const fields = line.split(';')
    const kind = KINDS[(fields[col.type] ?? '').trim().toLowerCase()]
    const maturity = brDate(fields[col.maturity] ?? '')
    const base = brDate(fields[col.base] ?? '')
    const rate = brNumber(fields[col.rate] ?? '')
    if (!kind || !maturity || !base || rate === null || rate <= 0 || maturity <= base) continue
    if (base > latest) latest = base
    rows.push({ kind, maturity, rate, base_date: base })
  }
  return rows.filter((row) => row.base_date === latest).sort((a, b) => a.kind.localeCompare(b.kind) || a.maturity.localeCompare(b.maturity))
}

/**
 * O título que vence logo depois da data da meta: vender antes do vencimento pode dar ganho ou
 * perda, então o ideal é que ele vença perto da data em que o dinheiro será usado.
 */
export function pickTitle(titles: TreasuryTitle[], kind: TreasuryKind, goalDate: string): TreasuryTitle | null {
  const ofKind = titles.filter((title) => title.kind === kind).sort((a, b) => a.maturity.localeCompare(b.maturity))
  return ofKind.find((title) => title.maturity >= goalDate) ?? null
}

/** Taxa nominal do IPCA+ supondo uma inflação anual. */
export function nominalFromReal(realPct: number, inflationPct: number) {
  return ((1 + realPct / 100) * (1 + inflationPct / 100) - 1) * 100
}
