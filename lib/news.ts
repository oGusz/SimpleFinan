// Tipos e regras dos comunicados da CVM mostrados na Carteira, compartilhados entre a rota e a tela.

/** Quem não é Premium vê os mais recentes e quantos ficaram de fora, para saber o que está perdendo. */
export const FREE_NEWS_PREVIEW = 3

export interface NewsItem {
  protocol: string
  company: string
  tickers: string[]
  category: string
  subject: string
  delivered_on: string
  url: string
}

export interface NewsResponse {
  status: 'ok' | 'unavailable'
  premium: boolean
  items: NewsItem[]
  locked: number
}

export const NEWS_CATEGORY_LABELS: Record<string, string> = {
  'Fato Relevante': 'Fato relevante',
  'Comunicado ao Mercado': 'Comunicado',
  'Aviso aos Acionistas': 'Aviso aos acionistas',
}

/** Fato relevante e aviso aos acionistas (que traz proventos) merecem aviso; comunicado comum, não. */
export const IMPORTANT_NEWS_CATEGORIES = new Set(['Fato Relevante', 'Aviso aos Acionistas'])

/** Só o que saiu nesta janela conta como novo: quem abre a Carteira pela primeira vez não vê 90 dias de avisos. */
export const NEW_NEWS_DAYS = 7

/** Quantos protocolos vistos guardar no aparelho: bem mais do que a rota devolve de uma vez. */
export const MAX_SEEN_PROTOCOLS = 300

export function isoDaysBefore(today: string, days: number) {
  const date = new Date(`${today}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

/** Fatos relevantes e avisos recentes que a pessoa ainda não viu na Carteira. */
export function unseenImportantNews(items: NewsItem[], seen: ReadonlySet<string>, today: string) {
  const since = isoDaysBefore(today, NEW_NEWS_DAYS)
  return items.filter(
    (item) => IMPORTANT_NEWS_CATEGORIES.has(item.category) && item.delivered_on >= since && !seen.has(item.protocol),
  )
}

/** Quantos avisos novos cada código tem, para o selo em cada ativo. */
export function unseenCountByTicker(items: NewsItem[]) {
  const counts = new Map<string, number>()
  for (const item of items) for (const ticker of item.tickers) counts.set(ticker, (counts.get(ticker) ?? 0) + 1)
  return counts
}

/** Junta os protocolos vistos, mantendo os mais recentes quando passa do limite. */
export function mergeSeenProtocols(previous: string[], added: string[], max = MAX_SEEN_PROTOCOLS) {
  const merged = [...previous.filter((protocol) => !added.includes(protocol)), ...added]
  return merged.slice(Math.max(0, merged.length - max))
}
