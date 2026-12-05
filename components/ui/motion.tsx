'use client'

import { useEffect, useRef, useState } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'

// Mola curta: rápida o bastante para não atrasar o uso, com um leve assentamento de app nativo.
export const SPRING = { type: 'spring', stiffness: 420, damping: 34, mass: 0.8 } as const

/**
 * Número que sobe contando até o valor final. O texto acessível é sempre o valor final:
 * leitores de tela não anunciam cada passo da contagem.
 */
export function AnimatedNumber({
  value,
  format,
  duration = 0.7,
  className,
}: {
  value: number
  format: (value: number) => string
  duration?: number
  className?: string
}) {
  const reduceMotion = useReducedMotion()
  const [display, setDisplay] = useState(reduceMotion ? value : 0)
  const fromRef = useRef(reduceMotion ? value : 0)

  useEffect(() => {
    if (reduceMotion) {
      fromRef.current = value
      setDisplay(value)
      return
    }
    const controls = animate(fromRef.current, value, {
      duration,
      ease: [0.2, 0.8, 0.2, 1],
      onUpdate: (latest) => {
        fromRef.current = latest
        setDisplay(latest)
      },
    })
    return () => controls.stop()
  }, [value, duration, reduceMotion])

  return (
    <span className={className}>
      <span aria-hidden="true">{format(display)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}

const BURST_COLORS = ['#34d399', '#fbbf24', '#38bdf8', '#a78bfa', '#f472b6']
const BURST_PIECES = Array.from({ length: 14 }, (_, index) => {
  const angle = (index / 14) * Math.PI * 2
  const distance = 48 + (index % 3) * 18
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance - 12,
    color: BURST_COLORS[index % BURST_COLORS.length],
    rotate: (index % 2 ? 1 : -1) * (90 + index * 20),
  }
})

/** Explosão curta de confete para comemorar uma conquista. Muda `trigger` para disparar de novo. */
export function CelebrationBurst({ trigger }: { trigger: number }) {
  const reduceMotion = useReducedMotion()
  if (!trigger || reduceMotion) return null
  return (
    <div key={trigger} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
      {BURST_PIECES.map((piece, index) => (
        <motion.span
          key={index}
          className="absolute size-2 rounded-[2px]"
          style={{ backgroundColor: piece.color }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.6, rotate: 0 }}
          animate={{ x: piece.x * 1.6, y: piece.y * 1.2 + 30, opacity: 0, scale: 1, rotate: piece.rotate }}
          transition={{ duration: 1.1, ease: [0.15, 0.7, 0.3, 1] }}
        />
      ))}
    </div>
  )
}
