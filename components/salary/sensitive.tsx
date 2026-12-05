'use client'

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { isLockEnabled, verifyLock } from '@/lib/app-lock'
import { formatBRL } from '@/lib/format'

// Os valores ligados ao salário começam ocultos. Com o bloqueio por biometria ligado, mostrar
// pede a biometria de novo: quem pega o celular desbloqueado não vê o salário de relance.

const HIDDEN = 'R$ •••••'

const SensitiveContext = createContext<{ revealed: boolean; toggle: () => Promise<void> } | null>(null)

export function SensitiveProvider({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false)

  const toggle = useCallback(async () => {
    if (revealed) {
      setRevealed(false)
      return
    }
    if (isLockEnabled() && (await verifyLock()) !== 'ok') return
    setRevealed(true)
  }, [revealed])

  return <SensitiveContext.Provider value={{ revealed, toggle }}>{children}</SensitiveContext.Provider>
}

export function useSensitive() {
  const context = useContext(SensitiveContext)
  if (!context) throw new Error('useSensitive precisa estar dentro de SensitiveProvider')
  return context
}

export function Money({ value, className }: { value: number; className?: string }) {
  const { revealed } = useSensitive()
  return (
    <span className={`tabular-nums ${className ?? ''}`} aria-label={revealed ? undefined : 'Valor oculto'}>
      {revealed ? formatBRL(value) : HIDDEN}
    </span>
  )
}

export function RevealButton() {
  const { revealed, toggle } = useSensitive()
  const Icon = revealed ? EyeOff : Eye
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-emerald-400"
      aria-pressed={revealed}
    >
      <Icon className="size-4" aria-hidden="true" />
      {revealed ? 'Ocultar valores' : 'Mostrar valores'}
    </button>
  )
}
