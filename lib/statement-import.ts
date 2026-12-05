// Leitura de extratos exportados pelos bancos (OFX e CSV), sem depender de conexão Open Finance.
// Funções puras: o servidor chama parseStatement e grava o resultado em synced_transactions.

import { createHash } from 'node:crypto'

export interface StatementEntry {
  /** AAAA-MM-DD */
  date: string
  /** Com sinal: negativo é saída, positivo é entrada. */
  amount: number
  description: string
  /** Identificador do banco (FITID no OFX, "Identificador" no CSV do Nubank), quando existe. */
  bankId?: string
}

export interface ParsedStatement {
  format: 'ofx' | 'csv'
  entries: StatementEntry[]
  /** Linhas com cara de lançamento que não deu para ler (data ou valor inválidos). */
  skippedRows: number
}

export class StatementError extends Error {}

export const MAX_STATEMENT_CHARS = 900_000
export const MAX_STATEMENT_ENTRIES = 5_000

/** Prefixo do item_id das transações importadas por arquivo, separado dos bancos da Pluggy. */
export const FILE_IMPORT_PREFIX = 'file:'

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// ─── Valores e datas ──────────────────────────────────────────────────────────

/** Aceita "1.234,56", "-R$ 10,00", "12.50", "(30,00)" e "30,00-". */
export function parseAmount(raw: string): number | null {
  let text = raw.replace(/[\s ]/g, '').replace(/^R\$/i, '').replace(/R\$/i, '')
  if (!text) return null
  let negative = false
  if (/^\(.*\)$/.test(text)) {
    negative = true
    text = text.slice(1, -1)
  }
  if (text.endsWith('-')) {
    negative = !negative
    text = text.slice(0, -1)
  }
  if (text.startsWith('+')) text = text.slice(1)
  if (text.startsWith('-')) {
    negative = !negative
    text = text.slice(1)
  }
  text = text.replace(/^R\$/i, '')
  if (!/^[\d.,]+$/.test(text)) return null

  const lastComma = text.lastIndexOf(',')
  const lastDot = text.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    // O separador que aparece por último é o decimal.
    text = lastComma > lastDot ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '')
  } else if (lastComma >= 0) {
    if ((text.match(/,/g) ?? []).length > 1) return null
    text = text.replace(',', '.')
  } else if ((text.match(/\./g) ?? []).length > 1) {
    // "1.234.567" só pode ser milhar.
    text = text.replace(/\./g, '')
  }

  const value = Number(text)
  if (!Number.isFinite(value)) return null
  const rounded = Math.round(value * 100) / 100
  return negative ? -rounded : rounded
}

function validDate(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Datas brasileiras (dd/mm/aaaa, dd/mm/aa, dd-mm-aaaa) ou ISO (aaaa-mm-dd), com ou sem hora. */
export function parseDate(raw: string): string | null {
  const text = raw.trim()
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return validDate(Number(match[1]), Number(match[2]), Number(match[3]))
  match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?!\d)/)
  if (match) {
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3])
    return validDate(year, Number(match[2]), Number(match[1]))
  }
  return null
}

// ─── OFX ──────────────────────────────────────────────────────────────────────

const ofxField = (block: string, tag: string) => {
  const match = block.match(new RegExp(`<${tag}>([^<\\r\\n]*)`, 'i'))
  return match ? match[1].trim() : ''
}

function decodeEntities(text: string) {
  return text
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

function parseOfx(text: string): ParsedStatement {
  // SGML (OFX 1.x) costuma fechar o bloco, mas não os campos; dividir pela abertura cobre os dois.
  const blocks = text.split(/<STMTTRN>/i).slice(1).map((block) => block.split(/<\/STMTTRN>/i)[0])
  const entries: StatementEntry[] = []
  let skippedRows = 0

  for (const block of blocks) {
    const rawDate = ofxField(block, 'DTPOSTED')
    const dateMatch = rawDate.match(/^(\d{4})(\d{2})(\d{2})/)
    const date = dateMatch ? validDate(Number(dateMatch[1]), Number(dateMatch[2]), Number(dateMatch[3])) : null
    const amount = parseAmount(ofxField(block, 'TRNAMT'))
    if (!date || amount === null) {
      skippedRows++
      continue
    }
    const memo = decodeEntities(ofxField(block, 'MEMO'))
    const name = decodeEntities(ofxField(block, 'NAME'))
    const description = [name, memo].filter(Boolean).filter((part, index, all) => all.indexOf(part) === index).join(' - ')
    const bankId = ofxField(block, 'FITID')
    entries.push({ date, amount, description: description || 'Lançamento', ...(bankId ? { bankId } : {}) })
  }

  return { format: 'ofx', entries, skippedRows }
}

// ─── CSV ──────────────────────────────────────────────────────────────────────

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        current += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      cells.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  cells.push(current.trim())
  return cells
}

interface CsvColumns {
  date: number
  amount: number
  credit: number
  debit: number
  descriptions: number[]
  id: number
  /** Fatura de cartão do Nubank (date,title,amount): valor positivo é gasto. */
  positiveIsExpense: boolean
}

const DESCRIPTION_HEADERS = ['descricao', 'historico', 'title', 'lancamento', 'estabelecimento', 'memo', 'detalhes', 'description', 'transacao']

function findColumns(header: string[]): CsvColumns | null {
  const names = header.map(normalize)
  const find = (test: (name: string) => boolean) => names.findIndex(test)

  const date = find((name) => name === 'date' || name === 'dt' || name.startsWith('data'))
  const amount = find((name) => !name.includes('saldo') && (name === 'amount' || name === 'value' || name.startsWith('valor')))
  const credit = find((name) => name.startsWith('credito') || name.startsWith('entrada'))
  const debit = find((name) => name.startsWith('debito') || name.startsWith('saida'))
  const descriptions = names
    .map((name, index) => (DESCRIPTION_HEADERS.some((key) => name.startsWith(key)) && index !== date ? index : -1))
    .filter((index) => index >= 0)
  const id = find((name) => name === 'identificador' || name === 'id')

  if (date < 0 || (amount < 0 && (credit < 0 || debit < 0))) return null
  return {
    date,
    amount,
    credit,
    debit,
    descriptions,
    id,
    positiveIsExpense: names.includes('title') && names.includes('amount'),
  }
}

function detectDelimiter(lines: string[]) {
  const sample = lines.slice(0, 15).join('\n')
  const counts = [';', ',', '\t'].map((delimiter) => ({ delimiter, count: sample.split(delimiter).length }))
  return counts.sort((a, b) => b.count - a.count)[0].delimiter
}

function parseCsv(text: string): ParsedStatement {
  const lines = text.split(/\r?\n/).filter((line) => line.trim())
  if (!lines.length) throw new StatementError('O arquivo está vazio.')
  const delimiter = detectDelimiter(lines)

  // Alguns bancos põem nome da conta e período antes do cabeçalho.
  let headerIndex = -1
  let columns: CsvColumns | null = null
  for (let i = 0; i < Math.min(lines.length, 20) && !columns; i++) {
    columns = findColumns(splitCsvLine(lines[i], delimiter))
    if (columns) headerIndex = i
  }
  if (!columns) {
    throw new StatementError('Não encontramos as colunas de data e valor. Exporte o extrato em OFX ou CSV pelo app do banco.')
  }

  const entries: StatementEntry[] = []
  let skippedRows = 0
  for (const line of lines.slice(headerIndex + 1)) {
    const cells = splitCsvLine(line, delimiter)
    const description = columns.descriptions.map((index) => cells[index] ?? '').filter(Boolean).join(' - ')
    // Linhas de saldo não são lançamentos.
    if (/^saldo/.test(normalize(description))) continue

    const date = parseDate(cells[columns.date] ?? '')
    let amount: number | null
    if (columns.amount >= 0) {
      amount = parseAmount(cells[columns.amount] ?? '')
    } else {
      const credit = parseAmount(cells[columns.credit] ?? '')
      const debit = parseAmount(cells[columns.debit] ?? '')
      amount = credit === null && debit === null ? null : Math.abs(credit ?? 0) - Math.abs(debit ?? 0)
    }
    if (!date || amount === null) {
      // Rodapés de texto não contam como linha perdida.
      if (cells.some((cell) => /\d/.test(cell))) skippedRows++
      continue
    }
    if (amount === 0) continue
    if (columns.positiveIsExpense) amount = -amount
    const bankId = columns.id >= 0 ? cells[columns.id] : ''
    entries.push({ date, amount, description: description || 'Lançamento', ...(bankId ? { bankId } : {}) })
  }

  return { format: 'csv', entries, skippedRows }
}

// ─── Entrada ──────────────────────────────────────────────────────────────────

export function parseStatement(text: string): ParsedStatement {
  const content = text.replace(/^﻿/, '')
  if (!content.trim()) throw new StatementError('O arquivo está vazio.')
  if (content.length > MAX_STATEMENT_CHARS) throw new StatementError('Arquivo grande demais. Exporte um período menor.')

  const isOfx = /<OFX>|OFXHEADER|<STMTTRN>/i.test(content)
  const parsed = isOfx ? parseOfx(content) : parseCsv(content)
  if (!parsed.entries.length) {
    throw new StatementError('Não encontramos lançamentos no arquivo. Confira se é o extrato da conta ou do cartão.')
  }
  if (parsed.entries.length > MAX_STATEMENT_ENTRIES) {
    throw new StatementError(`O arquivo tem mais de ${MAX_STATEMENT_ENTRIES} lançamentos. Exporte um período menor.`)
  }
  return parsed
}

// ─── Categorias ───────────────────────────────────────────────────────────────

// Mesmas categorias em português da importação da Pluggy (lib/pluggy/transactions.ts).
// A primeira regra que casar vence: pagamentos de fatura e investimentos vêm antes das lojas.
const CATEGORY_RULES: [string, string[]][] = [
  ['Pagamento de fatura', ['pagamento recebido', 'pagamento de fatura', 'pagamento fatura', 'pgto fatura', 'pag fatura', 'pagto fatura']],
  ['Investimentos', ['aplicacao', 'resgate', 'cdb', 'tesouro direto', 'rdb', 'poupanca', 'corretora']],
  ['Salário', ['salario', 'folha de pagamento', 'pagto salario']],
  ['Delivery', ['ifood', 'rappi', 'ze delivery', 'aiqfome', 'delivery']],
  ['Transporte público', [' metro', 'sptrans', 'bilhete unico', 'cptm', 'onibus']],
  ['Transporte', ['uber', '99app', '99 pop', '99tecnologia', 'cabify', 'indrive']],
  ['Combustível', ['posto', 'ipiranga', 'petrobras', 'br mania', 'combustivel', 'shell']],
  ['Estacionamento', ['estacionamento', 'estapar', 'zona azul']],
  ['Farmácia', ['drogasil', 'droga raia', 'drogaria', 'farmacia', 'pague menos', 'panvel']],
  ['Compras', ['amazon', 'mercado pago', 'mercado livre', 'mercadolivre', 'shopee', 'magalu', 'magazine luiza', 'americanas', 'aliexpress', 'shein', 'casas bahia']],
  ['Mercado', ['supermercado', 'mercado', 'carrefour', 'assai', 'atacadao', 'pao de acucar', 'hortifruti', 'sams club']],
  ['Restaurantes', ['restaurante', 'lanchonete', 'padaria', 'pizzaria', 'burger', 'mcdonalds', 'churrascaria', 'cafeteria']],
  ['Streaming', ['netflix', 'spotify', 'disney', 'hbo', 'prime video', 'globoplay', 'deezer', 'youtube']],
  ['Serviços digitais', ['apple.com', 'icloud', 'google', 'microsoft', 'openai', 'chatgpt', 'adobe']],
  ['Telefonia e internet', [' vivo', 'claro s', 'claro tv', 'telefonica', 'internet', 'net servicos']],
  ['Energia', [' enel', 'cemig', 'copel', 'celesc', 'eletropaulo', 'cpfl', 'equatorial', 'neoenergia', 'coelba', 'energia']],
  ['Água', ['sabesp', 'cedae', 'copasa', 'sanepar', 'saneamento', 'embasa']],
  ['Saúde', ['hospital', 'clinica', 'laboratorio', 'unimed', ' amil', 'hapvida', 'odonto', 'dentista']],
  ['Educação', ['escola', 'faculdade', 'universidade', 'udemy', 'alura', 'curso']],
  ['Roupas', ['renner', 'riachuelo', 'zara', 'centauro', 'netshoes', 'hering']],
  ['Lazer', ['cinema', 'ingresso', 'sympla', 'steam', 'playstation', 'xbox', 'cinemark']],
  ['Viagens', ['hotel', 'airbnb', 'booking', 'latam', 'gol linhas', 'azul linhas', 'decolar', '123milhas']],
  ['Tarifas bancárias', ['tarifa', 'anuidade', 'iof', 'juros', 'encargos', 'multa']],
  ['Impostos', ['ipva', 'iptu', 'darf', 'receita federal', 'imposto']],
  ['Moradia', ['aluguel', 'condominio']],
  ['Seguros', ['seguro']],
  ['Transferências', ['pix', ' ted ', 'transferencia', 'doc ']],
]

export function categorizeDescription(description: string): string {
  const text = ` ${normalize(description)} `
  for (const [category, keywords] of CATEGORY_RULES) {
    if (keywords.some((keyword) => text.includes(keyword))) return category
  }
  return 'Outros'
}

// ─── Linhas para o banco ──────────────────────────────────────────────────────

/**
 * Identificador estável: importar o mesmo arquivo de novo não duplica nada. Sem FITID, dois lançamentos
 * iguais no mesmo dia (dois cafés de R$ 5) continuam separados pela ordem em que aparecem.
 */
export function entryKeys(entries: StatementEntry[]): string[] {
  const seen = new Map<string, number>()
  return entries.map((entry) => {
    const base = entry.bankId
      ? `id|${entry.bankId}|${entry.date}|${entry.amount}`
      : `${entry.date}|${entry.amount.toFixed(2)}|${normalize(entry.description)}`
    const occurrence = seen.get(base) ?? 0
    seen.set(base, occurrence + 1)
    return `${FILE_IMPORT_PREFIX}${createHash('sha256').update(`${base}|${occurrence}`).digest('hex').slice(0, 32)}`
  })
}

export function toImportedRows(entries: StatementEntry[], userId: string, batchId: string) {
  const keys = entryKeys(entries)
  return entries.map((entry, index) => ({
    user_id: userId,
    pluggy_transaction_id: keys[index],
    pluggy_account_id: 'file',
    item_id: `${FILE_IMPORT_PREFIX}${batchId}`,
    description: entry.description.slice(0, 200),
    amount: Math.abs(entry.amount),
    type: entry.amount >= 0 ? 'CREDIT' : 'DEBIT',
    date: entry.date,
    category: categorizeDescription(entry.description),
    balance_after: null,
  }))
}
