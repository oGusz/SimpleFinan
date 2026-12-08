'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { TREE_STAGES, treeStageOf, type TreeStage } from '@/lib/goal-style'

const COIN = '#FFC857'
const COIN_RING = '#E0A32E'
const TRUNK = '#9C7B57'

/** A moeda do ícone do app: é dela que a meta brota. */
function Coin() {
  return (
    <g>
      <circle cx="32" cy="54" r="7.5" fill={COIN} />
      <circle cx="32" cy="54" r="5" fill="none" stroke={COIN_RING} strokeWidth="1.3" />
    </g>
  )
}

function Plant({ stage, color }: { stage: TreeStage; color: string }) {
  switch (stage) {
    case 0:
      return (
        <g>
          <path d="M32 46.5V42" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M32 43.5C29 43.5 27.2 42 26.6 39.4C29.6 39.2 31.6 40.8 32 43.5Z" fill={color} />
        </g>
      )
    case 1:
      // O mesmo broto do ícone do app.
      return (
        <g>
          <path d="M32 46.5V30" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M32 39C25 39 20.5 35.4 19 29C26 28.4 31.4 32 32 39Z" fill={color} />
          <path d="M32 34.5C38.4 33.8 43.4 29.6 45 23.4C37.8 23.4 32.6 27.6 32 34.5Z" fill={color} />
        </g>
      )
    case 2:
      return (
        <g>
          <path d="M32 46.5V17" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M32 41C24.6 41 19.6 37.4 18 31C25.4 30.4 31.4 34 32 41Z" fill={color} />
          <path d="M32 35C39 34.2 44.4 29.8 46 23.4C38.4 23.4 32.6 27.8 32 35Z" fill={color} />
          <path d="M32 28C26.4 28 22.6 25.2 21.4 20.4C27 20 31.6 22.8 32 28Z" fill={color} opacity="0.85" />
          <path d="M32 22.5C36.8 21.9 40.4 18.9 41.5 14.6C36.4 14.6 32.4 17.6 32 22.5Z" fill={color} opacity="0.85" />
        </g>
      )
    case 3:
      return (
        <g>
          <path d="M32 46.5V27" stroke={TRUNK} strokeWidth="4" strokeLinecap="round" />
          <path d="M32 36L26.5 31" stroke={TRUNK} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="23.5" cy="27" r="8" fill={color} opacity="0.8" />
          <circle cx="40.5" cy="27" r="8" fill={color} opacity="0.8" />
          <circle cx="32" cy="21" r="11.5" fill={color} />
          <circle cx="28" cy="17" r="3.5" fill="#fff" opacity="0.18" />
        </g>
      )
    default:
      return (
        <g>
          <path d="M32 46.5V26" stroke={TRUNK} strokeWidth="4.4" strokeLinecap="round" />
          <path d="M32 36L25.5 30.5M32 33L38.5 28" stroke={TRUNK} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="20" cy="25.5" r="10" fill={color} opacity="0.8" />
          <circle cx="44" cy="25.5" r="10" fill={color} opacity="0.8" />
          <circle cx="32" cy="17.5" r="14" fill={color} />
          <circle cx="27" cy="12.5" r="4" fill="#fff" opacity="0.18" />
          {/* Frutos de moeda: a meta deu o que tinha que dar. */}
          {[
            [24, 21],
            [38.5, 14],
            [43, 27],
            [21, 29],
            [32, 25],
          ].map(([cx, cy]) => (
            <g key={`${cx}-${cy}`}>
              {/* Na copa dourada, a moeda clara aparece melhor. */}
              <circle cx={cx} cy={cy} r="2.9" fill={color.toUpperCase() === COIN ? '#FFF3D6' : COIN} />
              <circle cx={cx} cy={cy} r="1.6" fill="none" stroke={COIN_RING} strokeWidth="0.8" />
            </g>
          ))}
        </g>
      )
  }
}

/**
 * A meta como planta: semente, broto, muda, arvorezinha e árvore com frutos de moeda.
 * Cresce com uma animação curta quando muda de fase (sem animação para quem pediu menos movimento).
 */
export function GoalTree({
  percent,
  color,
  className,
  title,
}: {
  percent: number
  color: string
  className?: string
  /** Texto para leitores de tela; sem ele a imagem é decorativa. */
  title?: string
}) {
  const stage = treeStageOf(percent)
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title ? `${title}: ${TREE_STAGES[stage].label.toLowerCase()}` : undefined}
      aria-hidden={title ? undefined : true}
    >
      <ellipse cx="32" cy="59" rx="16" ry="2.5" fill="#000" opacity="0.18" />
      {/* AnimatePresence próprio: dentro de listas com initial={false} a planta também precisa crescer. */}
      <AnimatePresence initial={false} mode="popLayout">
        <motion.g
          key={stage}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          style={{ transformOrigin: '32px 47px', transformBox: 'view-box' }}
        >
          <Plant stage={stage} color={color} />
        </motion.g>
      </AnimatePresence>
      <Coin />
    </svg>
  )
}
