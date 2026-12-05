import { describe, expect, it } from 'vitest'
import { mergeSeenProtocols, unseenCountByTicker, unseenImportantNews, type NewsItem } from '@/lib/news'

const item = (protocol: string, category: string, delivered_on: string, tickers = ['PETR4']): NewsItem => ({
  protocol,
  company: 'Empresa',
  tickers,
  category,
  subject: 'Assunto',
  delivered_on,
  url: 'https://example.com',
})

describe('unseenImportantNews', () => {
  const today = '2026-12-05'
  const items = [
    item('1', 'Fato Relevante', '2026-12-04'),
    item('2', 'Aviso aos Acionistas', '2026-11-29', ['VALE3']),
    item('3', 'Comunicado ao Mercado', '2026-12-05'),
    item('4', 'Fato Relevante', '2026-11-27'),
  ]

  it('conta só fatos relevantes e avisos dos últimos 7 dias', () => {
    expect(unseenImportantNews(items, new Set(), today).map((news) => news.protocol)).toEqual(['1', '2'])
  })

  it('ignora o que já foi visto', () => {
    expect(unseenImportantNews(items, new Set(['1']), today).map((news) => news.protocol)).toEqual(['2'])
  })

  it('agrupa por código', () => {
    const unseen = [item('1', 'Fato Relevante', today, ['ITUB3', 'ITUB4']), item('2', 'Fato Relevante', today, ['ITUB4'])]
    expect(Object.fromEntries(unseenCountByTicker(unseen))).toEqual({ ITUB3: 1, ITUB4: 2 })
  })
})

describe('mergeSeenProtocols', () => {
  it('não repete e corta os mais antigos', () => {
    expect(mergeSeenProtocols(['a', 'b', 'c'], ['b', 'd'], 3)).toEqual(['c', 'b', 'd'])
  })
})
