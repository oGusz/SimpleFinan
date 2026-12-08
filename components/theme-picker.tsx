'use client'

import { SegmentedControl } from '@/components/ui/segmented-control'
import { useTheme } from '@/components/theme-provider'
import type { ThemePreference } from '@/lib/theme'

const OPTIONS: { id: ThemePreference; label: string }[] = [
  { id: 'system', label: 'Automático' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' },
]

const HINT: Record<ThemePreference, string> = {
  system: 'Segue o tema do celular: claro de dia, escuro à noite, se ele estiver assim.',
  light: 'Fundo claro, com o mesmo verde da marca.',
  dark: 'Fundo grafite, mais confortável à noite.',
}

/** Escolha de aparência. Fica salva neste aparelho. */
export function ThemePicker() {
  const { preference, setPreference } = useTheme()
  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl label="Aparência" options={OPTIONS} value={preference} onChange={setPreference} />
      <p className="text-xs text-slate-400">{HINT[preference]}</p>
    </div>
  )
}
