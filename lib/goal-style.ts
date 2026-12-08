import {
  Baby,
  Bike,
  Briefcase,
  Camera,
  Car,
  Dumbbell,
  Gem,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  Music,
  PawPrint,
  Plane,
  Shield,
  Smartphone,
  Sprout,
  Target,
  TrendingUp,
  Umbrella,
  type LucideIcon,
} from 'lucide-react'
import { normalizeGoalCategory, type GoalCategoryId } from '@/lib/goal-categories'

/** Ícones que a pessoa pode escolher para a meta. A chave é o que vai para o banco. */
export const GOAL_ICONS = {
  shield: Shield,
  plane: Plane,
  home: Home,
  car: Car,
  trending: TrendingUp,
  target: Target,
  sprout: Sprout,
  graduation: GraduationCap,
  heart: Heart,
  gift: Gift,
  baby: Baby,
  paw: PawPrint,
  laptop: Laptop,
  phone: Smartphone,
  bike: Bike,
  gem: Gem,
  umbrella: Umbrella,
  music: Music,
  camera: Camera,
  dumbbell: Dumbbell,
  briefcase: Briefcase,
} satisfies Record<string, LucideIcon>

export type GoalIconKey = keyof typeof GOAL_ICONS

/**
 * Cores das metas. Coral fica de fora de propósito: na marca, ele é só para atraso e valor negativo.
 * Todas têm contraste de texto com o fundo grafite.
 */
export const GOAL_COLORS = {
  mint: { label: 'Hortelã', hex: '#3DDC97' },
  gold: { label: 'Moeda', hex: '#FFC857' },
  sky: { label: 'Céu', hex: '#6CC4F0' },
  lavender: { label: 'Lavanda', hex: '#A99CF5' },
  rose: { label: 'Rosa', hex: '#F28DB3' },
  peach: { label: 'Pêssego', hex: '#FFA372' },
  lime: { label: 'Broto', hex: '#A6D66A' },
  mist: { label: 'Névoa', hex: '#C9D8D0' },
} as const

export type GoalColorKey = keyof typeof GOAL_COLORS

const DEFAULT_BY_CATEGORY: Record<GoalCategoryId, { icon: GoalIconKey; color: GoalColorKey }> = {
  emergency: { icon: 'shield', color: 'mint' },
  travel: { icon: 'plane', color: 'sky' },
  home: { icon: 'home', color: 'lavender' },
  vehicle: { icon: 'car', color: 'peach' },
  investment: { icon: 'trending', color: 'lime' },
  other: { icon: 'target', color: 'mist' },
  income: { icon: 'sprout', color: 'gold' },
}

export const isGoalIcon = (value: unknown): value is GoalIconKey =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(GOAL_ICONS, value)

export const isGoalColor = (value: unknown): value is GoalColorKey =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(GOAL_COLORS, value)

/** Ícone e cor da meta: o que a pessoa escolheu ou, sem escolha, o padrão da categoria. */
export function goalStyleOf(goal: { category?: string | null; icon?: string | null; color?: string | null }) {
  const fallback = DEFAULT_BY_CATEGORY[normalizeGoalCategory(goal.category)]
  const icon = isGoalIcon(goal.icon) ? goal.icon : fallback.icon
  const color = isGoalColor(goal.color) ? goal.color : fallback.color
  return { icon, color, Icon: GOAL_ICONS[icon], hex: GOAL_COLORS[color].hex }
}

export function defaultGoalStyle(category: string | null | undefined) {
  return DEFAULT_BY_CATEGORY[normalizeGoalCategory(category)]
}

/** Fases da árvore: a meta nasce semente e vira árvore com frutos de moeda ao chegar a 100%. */
export const TREE_STAGES = [
  { from: 0, label: 'Semente' },
  { from: 10, label: 'Broto' },
  { from: 35, label: 'Muda' },
  { from: 65, label: 'Arvorezinha' },
  { from: 100, label: 'Árvore' },
] as const

export type TreeStage = 0 | 1 | 2 | 3 | 4

export function treeStageOf(percent: number): TreeStage {
  const value = Number.isFinite(percent) ? percent : 0
  let stage = 0
  TREE_STAGES.forEach((item, index) => {
    if (value >= item.from) stage = index
  })
  return stage as TreeStage
}
