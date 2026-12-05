'use client'

import { useCallback, useMemo, useSyncExternalStore } from 'react'
import useSWR from 'swr'

import { usePortfolio } from '@/context/PortfolioContext'
import { todayInBrazil } from '@/lib/finance-insights'
import { mergeSeenProtocols, unseenCountByTicker, unseenImportantNews, type NewsResponse } from '@/lib/news'
import { safeGet, safeSet } from '@/lib/safe-storage'
import { isExchangeTicker } from '@/lib/tickers'

export type NewsScope = 'mine' | 'market'

const SEEN_KEY = 'news-seen-protocols'
const EMPTY: string[] = []

// Os protocolos vistos ficam no aparelho e avisam a barra de baixo e os ativos quando mudam.
const listeners = new Set<() => void>()
let cachedRaw: string | null | undefined
let cachedSeen: string[] = EMPTY

function readSeen() {
  const raw = safeGet(SEEN_KEY)
  if (raw === cachedRaw) return cachedSeen
  cachedRaw = raw
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : []
    cachedSeen = Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === 'string') : EMPTY
  } catch {
    cachedSeen = EMPTY
  }
  return cachedSeen
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key === SEEN_KEY) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function markNewsSeen(protocols: string[]) {
  if (protocols.length === 0) return
  const current = readSeen()
  if (protocols.every((protocol) => current.includes(protocol))) return
  safeSet(SEEN_KEY, JSON.stringify(mergeSeenProtocols(current, protocols)))
  for (const listener of listeners) listener()
}

const fetchNews = async ([, scope, tickers]: [string, NewsScope, string]): Promise<NewsResponse> => {
  const response = await fetch(`/api/news?scope=${scope}&tickers=${encodeURIComponent(tickers)}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

/** Códigos da bolsa na carteira, na ordem usada pela chave do cache. */
export function useExchangeTickers() {
  const { assets, isLoaded } = usePortfolio()
  const tickers = useMemo(
    () => [...new Set(assets.map((asset) => asset.ticker.toUpperCase()).filter(isExchangeTicker))].sort().join(','),
    [assets],
  )
  return { tickers, isLoaded }
}

/** Comunicados da CVM; a mesma chave é usada pela Carteira, pelos ativos e pela barra de baixo, então busca uma vez só. */
export function useCompanyNews(scope: NewsScope = 'mine', enabled = true) {
  const { tickers, isLoaded } = useExchangeTickers()
  const waiting = scope === 'mine' && (!isLoaded || tickers === '')
  const swr = useSWR(enabled && !waiting ? ['news', scope, tickers] : null, fetchNews, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })
  return { ...swr, tickers, isLoaded }
}

/** Fatos relevantes e avisos aos acionistas ainda não vistos, no total e por ativo. */
export function useUnseenNews(enabled = true) {
  const { data } = useCompanyNews('mine', enabled)
  const seen = useSyncExternalStore(subscribe, readSeen, () => EMPTY)
  const unseen = useMemo(
    () => unseenImportantNews(data?.items ?? [], new Set(seen), todayInBrazil()),
    [data, seen],
  )
  const byTicker = useMemo(() => unseenCountByTicker(unseen), [unseen])
  const markAllSeen = useCallback(() => markNewsSeen(unseen.map((item) => item.protocol)), [unseen])
  return { unseen, byTicker, markAllSeen }
}

/** Evento para o selo de um ativo abrir os comunicados já filtrados por ele. */
export const FOCUS_NEWS_EVENT = 'simplefinan:focus-news'

export function focusCompanyNews(ticker: string) {
  window.dispatchEvent(new CustomEvent<string>(FOCUS_NEWS_EVENT, { detail: ticker }))
  document.getElementById('comunicados')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
