// Lista de ativos da Carteira: ordem, busca e filtro por tipo. Funções puras.

import type { AssetCategory } from '@/lib/asset-classification'
import { categoryOf, valueOf, type PlanAsset } from '@/lib/contribution-plan'

/** Quantos ativos aparecem antes de "Ver todos". */
export const COLLAPSED_ASSET_COUNT = 5

type ListAsset = PlanAsset

/** Nomes curtos para os filtros, que precisam caber lado a lado no celular. */
const SHORT_LABELS: Partial<Record<AssetCategory, string>> = {
  'Fundos imobiliários': 'FIIs',
  'Não classificado': 'Outros',
}

export const assetValue = valueOf

/** Busca sem diferença de maiúsculas e acentos, no ticker e no nome. */
const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Do maior para o menor valor; empate em ordem alfabética, para a lista não pular. */
export function sortByValue<T extends ListAsset>(assets: T[]) {
  return [...assets].sort((a, b) => assetValue(b) - assetValue(a) || a.ticker.localeCompare(b.ticker))
}

export interface CategoryChip {
  category: AssetCategory
  label: string
  count: number
}

/** Tipos presentes na carteira, do que tem mais ativos para o que tem menos. */
export function categoryChips(assets: ListAsset[]): CategoryChip[] {
  const counts = new Map<AssetCategory, number>()
  for (const asset of assets) counts.set(categoryOf(asset), (counts.get(categoryOf(asset)) ?? 0) + 1)
  return [...counts.entries()]
    .map(([category, count]) => ({ category, label: SHORT_LABELS[category] ?? category, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export interface AssetListView<T> {
  items: T[]
  /** Quantos passam pela busca e pelo filtro, antes do corte em 5. */
  matches: number
  /** Há mais ativos escondidos atrás de "Ver todos". */
  truncated: boolean
}

/**
 * Lista exibida. Só corta nos 5 maiores quando não há busca nem filtro: quem busca ou filtra
 * quer ver tudo o que encontrou.
 */
export function assetListView<T extends ListAsset>(
  assets: T[],
  { query, category, showAll }: { query: string; category: AssetCategory | null; showAll: boolean },
): AssetListView<T> {
  const term = normalize(query)
  const matching = sortByValue(assets).filter(
    (asset) =>
      (category === null || categoryOf(asset) === category) &&
      (term === '' || normalize(asset.ticker).includes(term) || normalize(asset.name ?? '').includes(term)),
  )
  const limit = showAll || term !== '' || category !== null ? matching.length : COLLAPSED_ASSET_COUNT
  return { items: matching.slice(0, limit), matches: matching.length, truncated: matching.length > limit }
}
