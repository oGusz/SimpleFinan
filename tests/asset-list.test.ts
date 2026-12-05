import { describe, expect, it } from 'vitest'
import { assetListView, categoryChips, COLLAPSED_ASSET_COUNT } from '@/lib/asset-list'

const asset = (ticker: string, name: string, category: string, value: number) => ({ ticker, name, category, quantity: 1, price: value })

const ASSETS = [
  asset('MXRF11', 'Maxi Renda', 'Fundos imobiliários', 900),
  asset('ITSA4', 'Itaúsa', 'Ações', 1200),
  asset('HGLG11', 'CSHG Logística', 'Fundos imobiliários', 700),
  asset('PETR4', 'Petrobras', 'Ações', 300),
  asset('RF-1', 'CDB Banco X', 'Renda fixa', 2000),
  asset('BBAS3', 'Banco do Brasil', 'Ações', 500),
  asset('KNRI11', 'Kinea Renda', 'Fundos imobiliários', 100),
]

describe('lista de ativos', () => {
  it('mostra os 5 maiores e avisa que há mais', () => {
    const view = assetListView(ASSETS, { query: '', category: null, showAll: false })
    expect(view.items.map((item) => item.ticker)).toEqual(['RF-1', 'ITSA4', 'MXRF11', 'HGLG11', 'BBAS3'])
    expect(view.items).toHaveLength(COLLAPSED_ASSET_COUNT)
    expect(view.truncated).toBe(true)
    expect(view.matches).toBe(7)
  })

  it('"Ver todos" mostra tudo', () => {
    const view = assetListView(ASSETS, { query: '', category: null, showAll: true })
    expect(view.items).toHaveLength(7)
    expect(view.truncated).toBe(false)
  })

  it('busca no ticker e no nome, sem acento nem maiúscula', () => {
    expect(assetListView(ASSETS, { query: 'itausa', category: null, showAll: false }).items.map((item) => item.ticker)).toEqual(['ITSA4'])
    expect(assetListView(ASSETS, { query: 'renda', category: null, showAll: false }).items.map((item) => item.ticker)).toEqual(['MXRF11', 'KNRI11'])
    expect(assetListView(ASSETS, { query: 'hglg', category: null, showAll: false }).matches).toBe(1)
  })

  it('filtro por tipo mostra todos daquele tipo', () => {
    const view = assetListView(ASSETS, { query: '', category: 'Fundos imobiliários', showAll: false })
    expect(view.items.map((item) => item.ticker)).toEqual(['MXRF11', 'HGLG11', 'KNRI11'])
    expect(view.truncated).toBe(false)
  })

  it('monta os filtros com nome curto e contagem', () => {
    expect(categoryChips(ASSETS)).toEqual([
      { category: 'Ações', label: 'Ações', count: 3 },
      { category: 'Fundos imobiliários', label: 'FIIs', count: 3 },
      { category: 'Renda fixa', label: 'Renda fixa', count: 1 },
    ])
  })
})
