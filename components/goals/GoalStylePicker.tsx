'use client'

import { Check } from 'lucide-react'
import { GOAL_COLORS, GOAL_ICONS, type GoalColorKey, type GoalIconKey } from '@/lib/goal-style'
import { cn } from '@/lib/utils'

const ICON_LABELS: Record<GoalIconKey, string> = {
  shield: 'Escudo',
  plane: 'Avião',
  home: 'Casa',
  car: 'Carro',
  trending: 'Gráfico subindo',
  target: 'Alvo',
  sprout: 'Broto',
  graduation: 'Estudos',
  heart: 'Coração',
  gift: 'Presente',
  baby: 'Bebê',
  paw: 'Pet',
  laptop: 'Notebook',
  phone: 'Celular',
  bike: 'Bicicleta',
  gem: 'Joia',
  umbrella: 'Guarda-chuva',
  music: 'Música',
  camera: 'Câmera',
  dumbbell: 'Academia',
  briefcase: 'Trabalho',
}

/** Escolha de cor e ícone da meta. Cada grupo funciona como uma lista de opções de rádio. */
export function GoalStylePicker({
  icon,
  color,
  onChange,
  disabled,
}: {
  icon: GoalIconKey
  color: GoalColorKey
  onChange: (style: { icon: GoalIconKey; color: GoalColorKey }) => void
  disabled?: boolean
}) {
  const hex = GOAL_COLORS[color].hex
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Cor da meta" className="flex flex-wrap gap-2">
        {(Object.keys(GOAL_COLORS) as GoalColorKey[]).map((key) => {
          const selected = key === color
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={GOAL_COLORS[key].label}
              disabled={disabled}
              onClick={() => onChange({ icon, color: key })}
              className={cn(
                'flex size-9 cursor-pointer items-center justify-center rounded-full ring-offset-2 ring-offset-slate-900 transition-transform active:scale-90',
                selected && 'ring-2 ring-white',
              )}
              style={{ backgroundColor: GOAL_COLORS[key].hex }}
            >
              {selected && <Check className="size-4 text-slate-950" strokeWidth={3} aria-hidden="true" />}
            </button>
          )
        })}
      </div>

      <div role="radiogroup" aria-label="Ícone da meta" className="grid grid-cols-7 gap-1.5">
        {(Object.keys(GOAL_ICONS) as GoalIconKey[]).map((key) => {
          const Icon = GOAL_ICONS[key]
          const selected = key === icon
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={ICON_LABELS[key]}
              disabled={disabled}
              onClick={() => onChange({ icon: key, color })}
              className={cn(
                'flex aspect-square cursor-pointer items-center justify-center rounded-xl border transition-colors active:scale-90',
                selected ? 'border-transparent' : 'border-slate-800 text-slate-400 hover:text-slate-200',
              )}
              style={selected ? { backgroundColor: `${hex}26`, color: hex, borderColor: `${hex}80` } : undefined}
            >
              <Icon className="size-5" aria-hidden="true" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
