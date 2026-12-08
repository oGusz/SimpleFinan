import { describe, expect, it } from 'vitest'
import { goalStyleOf, treeStageOf } from '@/lib/goal-style'

describe('treeStageOf', () => {
  it('cresce da semente à árvore conforme o progresso', () => {
    expect(treeStageOf(0)).toBe(0)
    expect(treeStageOf(9.9)).toBe(0)
    expect(treeStageOf(10)).toBe(1)
    expect(treeStageOf(40)).toBe(2)
    expect(treeStageOf(99.9)).toBe(3)
    expect(treeStageOf(100)).toBe(4)
    expect(treeStageOf(Number.NaN)).toBe(0)
  })
})

describe('goalStyleOf', () => {
  it('usa a escolha da pessoa e cai no padrão da categoria quando não há', () => {
    expect(goalStyleOf({ category: 'travel' })).toMatchObject({ icon: 'plane', color: 'sky' })
    expect(goalStyleOf({ category: 'viagem', icon: 'heart', color: 'rose' })).toMatchObject({ icon: 'heart', color: 'rose', hex: '#F28DB3' })
    expect(goalStyleOf({ category: 'travel', icon: 'nope', color: 'coral' })).toMatchObject({ icon: 'plane', color: 'sky' })
  })
})
