// Fundos imobiliários: leitura do informe mensal da CVM e os "pontos de atenção" do painel.
// Funções puras; quem baixa e grava é lib/fii-sync.ts.
//
// O painel mostra fatos sobre os fundos que o usuário já tem. Não dá nota, selo nem ordem de
// compra: a ordenação segue o critério que o próprio usuário escolhe.

export const FII_MONTHLY_URL = (year: number) => `https://dados.cvm.gov.br/dados/FII/DOC/INF_MENSAL/DADOS/inf_mensal_fii_${year}.zip`

/** Uma linha por fundo, com o mês mais recente e o histórico de valor patrimonial por cota. */
export interface FiiRow {
  ticker: string
  cnpj: string
  name: string
  segment: string | null
  mandate: string | null
  /** YYYY-MM do informe mais recente. */
  reference_month: string
  vp_per_share: number | null
  net_worth: number | null
  shareholders: number | null
  /** { 'YYYY-MM': valor patrimonial por cota } */
  vp_history: Record<string, number>
}

function cleanField(raw: string | undefined) {
  const value = (raw ?? '').trim()
  const unquoted = value.length >= 2 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value
  return unquoted.replace(/""/g, '"').replace(/\s+/g, ' ').trim()
}

function parseCsv(text: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== '')
  if (lines.length === 0) return { header: [] as string[], rows: [] as string[][] }
  const header = lines[0].replace(/^﻿/, '').split(';').map((name) => name.trim())
  return { header, rows: lines.slice(1).map((line) => line.split(';').map(cleanField)) }
}

/**
 * Acha a coluna pelo nome, aceitando variações: com a Resolução CVM 175 várias colunas
 * ganharam o sufixo "_Classe" (CNPJ_Fundo virou CNPJ_Fundo_Classe).
 */
function columnIndex(header: string[], ...patterns: RegExp[]) {
  for (const pattern of patterns) {
    const index = header.findIndex((name) => pattern.test(name))
    if (index >= 0) return index
  }
  return -1
}

/** Aceita '1234.56' e '1234,56'. Vazio ou inválido vira null. */
export function parseCvmNumber(raw: string | undefined): number | null {
  const text = (raw ?? '').trim()
  if (!text) return null
  const normalized = text.includes(',') && !text.includes('.') ? text.replace(',', '.') : text.replace(/,/g, '')
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

/** 'BRHGLGCTF004' vira 'HGLG11'. Só ISIN de cota de fundo (CTF); o resto não tem código na bolsa. */
export function tickerFromIsin(isin: string | undefined): string | null {
  const match = /^BR([A-Z]{4})CTF\d{3}$/.exec((isin ?? '').trim().toUpperCase())
  return match ? `${match[1]}11` : null
}

const monthOf = (date: string) => (/^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : null)

interface Versioned<T> {
  key: string
  value: T
}

/** Guarda só a versão mais recente de cada fundo em cada mês: o administrador pode reenviar o informe. */
function latestVersion<T>(map: Map<string, Versioned<T>>, id: string, version: string, value: T) {
  const key = version.padStart(4, '0')
  const current = map.get(id)
  if (!current || current.key <= key) map.set(id, { key, value })
}

/**
 * Junta os arquivos "geral" (nome, ISIN, segmento) e "complemento" (patrimônio, valor por cota)
 * de um ou mais anos. Fundos sem ISIN de cota negociada ficam de fora.
 */
export function buildFiiRows(files: { geral: string; complemento: string }[]): FiiRow[] {
  const general = new Map<string, Versioned<{ cnpj: string; month: string; name: string; isin: string; segment: string; mandate: string }>>()
  const complement = new Map<string, Versioned<{ cnpj: string; month: string; vp: number | null; netWorth: number | null; shareholders: number | null }>>()

  for (const { geral, complemento } of files) {
    const g = parseCsv(geral)
    const gi = {
      cnpj: columnIndex(g.header, /^CNPJ_Fundo/i),
      date: columnIndex(g.header, /^Data_Referencia$/i),
      version: columnIndex(g.header, /^Versao$/i),
      name: columnIndex(g.header, /^Nome_Fundo/i),
      isin: columnIndex(g.header, /^Codigo_ISIN$/i),
      segment: columnIndex(g.header, /^Segmento_Atuacao/i),
      mandate: columnIndex(g.header, /^Mandato/i),
    }
    if (gi.cnpj >= 0 && gi.date >= 0) {
      for (const row of g.rows) {
        const cnpj = row[gi.cnpj]
        const month = monthOf(row[gi.date] ?? '')
        if (!cnpj || !month) continue
        latestVersion(general, `${cnpj}#${month}`, row[gi.version] ?? '1', {
          cnpj,
          month,
          name: row[gi.name] ?? '',
          isin: row[gi.isin] ?? '',
          segment: row[gi.segment] ?? '',
          mandate: row[gi.mandate] ?? '',
        })
      }
    }

    const c = parseCsv(complemento)
    const ci = {
      cnpj: columnIndex(c.header, /^CNPJ_Fundo/i),
      date: columnIndex(c.header, /^Data_Referencia$/i),
      version: columnIndex(c.header, /^Versao$/i),
      vp: columnIndex(c.header, /^Valor_Patrimonial_Cotas?$/i),
      netWorth: columnIndex(c.header, /^Patrimonio_Liquido$/i),
      shareholders: columnIndex(c.header, /^Total_Numero_Cotistas$/i),
    }
    if (ci.cnpj >= 0 && ci.date >= 0) {
      for (const row of c.rows) {
        const cnpj = row[ci.cnpj]
        const month = monthOf(row[ci.date] ?? '')
        if (!cnpj || !month) continue
        const shareholders = parseCvmNumber(row[ci.shareholders])
        latestVersion(complement, `${cnpj}#${month}`, row[ci.version] ?? '1', {
          cnpj,
          month,
          vp: parseCvmNumber(row[ci.vp]),
          netWorth: parseCvmNumber(row[ci.netWorth]),
          shareholders: shareholders === null ? null : Math.round(shareholders),
        })
      }
    }
  }

  // O cadastro mais recente de cada fundo define nome, ISIN e segmento.
  const latestGeneral = new Map<string, { cnpj: string; month: string; name: string; isin: string; segment: string; mandate: string }>()
  for (const { value } of general.values()) {
    const current = latestGeneral.get(value.cnpj)
    if (!current || current.month < value.month) latestGeneral.set(value.cnpj, value)
  }

  const history = new Map<string, Record<string, number>>()
  const latestComplement = new Map<string, { month: string; vp: number | null; netWorth: number | null; shareholders: number | null }>()
  for (const { value } of complement.values()) {
    if (value.vp !== null && value.vp > 0) {
      history.set(value.cnpj, { ...(history.get(value.cnpj) ?? {}), [value.month]: value.vp })
    }
    const current = latestComplement.get(value.cnpj)
    if (!current || current.month < value.month) latestComplement.set(value.cnpj, value)
  }

  const byTicker = new Map<string, FiiRow>()
  for (const fund of latestGeneral.values()) {
    const ticker = tickerFromIsin(fund.isin)
    if (!ticker) continue
    const last = latestComplement.get(fund.cnpj)
    const row: FiiRow = {
      ticker,
      cnpj: fund.cnpj,
      name: fund.name,
      segment: fund.segment || null,
      mandate: fund.mandate || null,
      reference_month: last?.month ?? fund.month,
      vp_per_share: last?.vp && last.vp > 0 ? last.vp : null,
      net_worth: last?.netWorth ?? null,
      shareholders: last?.shareholders ?? null,
      vp_history: history.get(fund.cnpj) ?? {},
    }
    // Dois fundos com o mesmo código: vale o que informou por último.
    const current = byTicker.get(ticker)
    if (!current || current.reference_month <= row.reference_month) byTicker.set(ticker, row)
  }
  return [...byTicker.values()]
}

// ---------------------------------------------------------------------------------------------
// Pontos de atenção

export interface FiiHolding {
  ticker: string
  quantity: number
  price: number
  /** Proventos por cota em 12 meses. */
  dividendTotal12m?: number
  dividendEvents?: { date: string; amount: number }[]
  targetPercent?: number | null
}

export interface FiiInsight {
  ticker: string
  value: number
  /** % do total em FIIs. */
  weight: number
  /** % alvo dentro dos FIIs, quando o usuário definiu peso para todos. */
  target: number | null
  segment: string | null
  dividendYield: number | null
  pvp: number | null
  /** Média do P/VP nos meses com fechamento e valor patrimonial. */
  pvpAverage: number | null
  /** Variação do último provento sobre a média mensal de 12 meses, em %. */
  lastDividendChange: number | null
  lastDividendDate: string | null
  alerts: string[]
}

export const DIVIDEND_DROP_ALERT = -15
export const DIVIDEND_JUMP_ALERT = 25
export const PVP_GAP_ALERT = 0.08
export const WEIGHT_GAP_ALERT = 5
export const SEGMENT_CONCENTRATION_ALERT = 50

const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

const formatPct = (value: number) => `${Math.abs(value).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`
const formatRatio = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Fatos que merecem uma olhada, sem opinião: provento fora da média, P/VP longe da média do
 * próprio fundo, peso longe do alvo do usuário. Quem decide o que fazer é o usuário.
 */
export function buildFiiInsights(
  holdings: FiiHolding[],
  funds: Map<string, Pick<FiiRow, 'segment' | 'vp_per_share' | 'vp_history'>>,
  monthlyCloses: Record<string, Record<string, number>> = {},
): FiiInsight[] {
  const valued = holdings.filter((holding) => positive(holding.quantity) && positive(holding.price))
  const total = valued.reduce((sum, holding) => sum + holding.quantity * holding.price, 0)
  const customTargets = valued.length > 0 && valued.every((holding) => positive(holding.targetPercent))
  const targetSum = customTargets ? valued.reduce((sum, holding) => sum + Number(holding.targetPercent), 0) : 0

  return valued.map((holding) => {
    const fund = funds.get(holding.ticker)
    const value = holding.quantity * holding.price
    const weight = total > 0 ? (value / total) * 100 : 0
    const target = customTargets ? (Number(holding.targetPercent) / targetSum) * 100 : null
    const pvp = positive(fund?.vp_per_share) ? holding.price / fund!.vp_per_share! : null

    const closes = monthlyCloses[holding.ticker] ?? {}
    const pvpAverage = average(
      Object.entries(fund?.vp_history ?? {})
        .filter(([month, vp]) => positive(vp) && positive(closes[month]))
        .map(([month, vp]) => closes[month] / vp),
    )

    const monthlyAverage = positive(holding.dividendTotal12m) ? holding.dividendTotal12m / 12 : null
    const last = [...(holding.dividendEvents ?? [])].sort((a, b) => a.date.localeCompare(b.date)).at(-1)
    const lastDividendChange = monthlyAverage && last && positive(last.amount) ? (last.amount / monthlyAverage - 1) * 100 : null

    const alerts: string[] = []
    if (lastDividendChange !== null && lastDividendChange <= DIVIDEND_DROP_ALERT) {
      alerts.push(`O último provento foi ${formatPct(lastDividendChange)} menor que a média de 12 meses.`)
    } else if (lastDividendChange !== null && lastDividendChange >= DIVIDEND_JUMP_ALERT) {
      alerts.push(`O último provento foi ${formatPct(lastDividendChange)} maior que a média de 12 meses. Pode ter sido pontual.`)
    }
    if (pvp !== null && pvpAverage !== null && Math.abs(pvp - pvpAverage) >= PVP_GAP_ALERT) {
      alerts.push(`P/VP hoje: ${formatRatio(pvp)}. Média do próprio fundo nos últimos meses: ${formatRatio(pvpAverage)}.`)
    }
    if (target !== null && Math.abs(weight - target) >= WEIGHT_GAP_ALERT) {
      alerts.push(`Pesa ${formatPct(weight)} dos seus FIIs; seu alvo é ${formatPct(target)}.`)
    }

    return {
      ticker: holding.ticker,
      value,
      weight,
      target,
      segment: fund?.segment ?? null,
      dividendYield: positive(holding.dividendTotal12m) ? (holding.dividendTotal12m / holding.price) * 100 : null,
      pvp,
      pvpAverage,
      lastDividendChange,
      lastDividendDate: last?.date ?? null,
      alerts,
    }
  })
}

/** Segmento que passa de metade do valor em FIIs, quando há mais de um fundo. */
export function segmentConcentration(insights: FiiInsight[]) {
  if (insights.length < 2) return null
  const total = insights.reduce((sum, item) => sum + item.value, 0)
  const bySegment = new Map<string, number>()
  for (const item of insights) {
    if (!item.segment) continue
    bySegment.set(item.segment, (bySegment.get(item.segment) ?? 0) + item.value)
  }
  const [segment, value] = [...bySegment.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
  if (!segment || !value || total <= 0) return null
  const percent = (value / total) * 100
  return percent >= SEGMENT_CONCENTRATION_ALERT ? { segment, percent } : null
}

export type FiiSort = 'below-target' | 'dividend-yield' | 'pvp' | 'weight'

/** Ordena pelo critério que o usuário escolheu. Quem não tem o dado vai para o fim. */
export function sortFiiInsights(insights: FiiInsight[], sort: FiiSort) {
  const key = (item: FiiInsight): number | null => {
    if (sort === 'below-target') return item.target === null ? null : item.weight - item.target
    if (sort === 'dividend-yield') return item.dividendYield === null ? null : -item.dividendYield
    if (sort === 'pvp') return item.pvp
    return item.weight
  }
  return [...insights].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    if (ka === null && kb === null) return a.ticker.localeCompare(b.ticker)
    if (ka === null) return 1
    if (kb === null) return -1
    return ka - kb || a.ticker.localeCompare(b.ticker)
  })
}

/** Resposta de /api/fii. */
export interface FiiFundsResponse {
  status: 'ok' | 'unavailable'
  funds: Pick<FiiRow, 'ticker' | 'name' | 'segment' | 'reference_month' | 'vp_per_share' | 'vp_history'>[]
}
