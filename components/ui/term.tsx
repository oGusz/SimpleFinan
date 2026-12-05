'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import { GLOSSARY, type GlossaryKey } from '@/lib/glossary'
import { cn } from '@/lib/utils'

/**
 * Rótulo com um "?" que abre a explicação do termo em linguagem simples. Funciona no toque: abre e
 * fecha no mesmo botão, fecha com Esc ou tocando fora.
 */
export function Term({
  id,
  children,
  align = 'start',
  className,
}: {
  id: GlossaryKey
  children?: ReactNode
  /** Lado em que a explicação se alinha: 'end' para rótulos na direita da tela. */
  align?: 'start' | 'end'
  className?: string
}) {
  const entry = GLOSSARY[id]
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const wrapper = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)

  // Mantém a explicação dentro da tela quando o rótulo fica perto da borda.
  useLayoutEffect(() => {
    if (!open || !panel.current) {
      setShift(0)
      return
    }
    const margin = 12
    const rect = panel.current.getBoundingClientRect()
    if (rect.right > window.innerWidth - margin) setShift(window.innerWidth - margin - rect.right)
    else if (rect.left < margin) setShift(margin - rect.left)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span ref={wrapper} className={cn('relative inline', className)}>
      {children ?? entry.term}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`O que é ${entry.term}?`}
        onClick={() => setOpen((value) => !value)}
        className="-my-1.5 ml-0.5 -mr-1.5 inline-flex cursor-pointer p-1.5 align-middle items-center justify-center rounded-full text-slate-500 hover:text-slate-200 focus-visible:text-slate-200"
      >
        <CircleHelp className="size-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={panelId}
          ref={panel}
          role="note"
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
          className={cn(
            'animate-in fade-in absolute top-full z-30 mt-1.5 flex w-64 max-w-[calc(100vw-2rem)] flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900 p-3 text-left text-xs leading-relaxed font-normal text-slate-300 shadow-xl duration-150',
            align === 'end' ? 'right-0' : 'left-0',
          )}
        >
          <strong className="font-semibold text-white">{entry.term}</strong>
          {entry.text}
        </span>
      )}
    </span>
  )
}
