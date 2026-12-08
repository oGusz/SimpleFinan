'use client'

import { useEffect, useRef, useState } from 'react'
import { animate, AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { postToNative } from '@/lib/native-bridge'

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

// Cores da marca: Hortelã, Moeda e Névoa, com um verde mais fundo para dar contraste.
const BURST_COLORS = ['#3DDC97', '#FFC857', '#EAF4EE', '#2BB57A', '#FFDF94']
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

/**
 * Explosão curta de confete para comemorar uma conquista. Muda `trigger` para disparar de novo.
 * `scale` menor serve para comemorações pequenas, como marcar uma conta como paga.
 */
export function CelebrationBurst({ trigger, scale = 1 }: { trigger: number; scale?: number }) {
  const reduceMotion = useReducedMotion()
  if (!trigger || reduceMotion) return null
  // AnimatePresence próprio: dentro de uma lista com initial={false}, o confete herdaria o "sem animação de entrada".
  return (
    <AnimatePresence>
      <div key={trigger} aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible">
        {BURST_PIECES.map((piece, index) => (
          <motion.span
            key={index}
            className="absolute size-2 rounded-[2px]"
            style={{ backgroundColor: piece.color }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.6, rotate: 0 }}
            animate={{
              x: piece.x * 1.6 * scale,
              y: (piece.y * 1.2 + 30) * scale,
              opacity: 0,
              scale: scale < 1 ? 0.8 : 1,
              rotate: piece.rotate,
            }}
            transition={{ duration: scale < 1 ? 0.8 : 1.1, ease: [0.15, 0.7, 0.3, 1] }}
          />
        ))}
      </div>
    </AnimatePresence>
  )
}

/** Vibração curtinha no celular, quando o aparelho deixa. Respeita quem pediu menos movimento. */
export function tapFeedback() {
  if (typeof window === 'undefined') return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  // No app da loja, o toque vem do próprio aparelho, que é mais suave que a vibração da web.
  if (postToNative({ type: 'haptic' })) return
  try {
    navigator.vibrate?.(12)
  } catch {
    // Alguns navegadores bloqueiam a vibração sem gesto do usuário; não faz falta.
  }
}
