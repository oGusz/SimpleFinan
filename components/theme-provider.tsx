'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { safeGet, safeSet } from '@/lib/safe-storage'
import {
  DEFAULT_THEME,
  isThemePreference,
  resolveTheme,
  THEME_COLOR,
  THEME_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/theme'

interface ThemeContextValue {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

const ThemeContext = createContext<ThemeContextValue>({
  preference: DEFAULT_THEME,
  resolved: 'dark',
  setPreference: () => {},
})

const DARK_QUERY = '(prefers-color-scheme: dark)'

function readResolvedFromDom(): ResolvedTheme {
  if (typeof document === 'undefined') return 'dark'
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

/**
 * Desliga as transições de cor por um quadro durante a troca. Sem isso, cada botão anima das cores
 * do tema antigo para as do novo e pisca (fundo claro com letra clara) antes de assentar.
 */
function withoutTransitions(apply: () => void) {
  const style = document.createElement('style')
  style.textContent = '*,*::before,*::after{transition:none!important}'
  document.head.appendChild(style)
  apply()
  // Força o navegador a calcular os estilos novos antes de devolver as transições.
  void window.getComputedStyle(document.body).opacity
  requestAnimationFrame(() => requestAnimationFrame(() => style.remove()))
}

/** Aplica o tema no <html> e na cor da barra do sistema. */
function applyTheme(resolved: ResolvedTheme) {
  const root = document.documentElement
  if (root.dataset.theme === resolved) return writeTheme(root, resolved)
  withoutTransitions(() => writeTheme(root, resolved))
}

function writeTheme(root: HTMLElement, resolved: ResolvedTheme) {
  root.dataset.theme = resolved
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute('content', THEME_COLOR[resolved]))
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_THEME)
  // O script do <head> já escolheu o tema; aqui só se lê o que ele decidiu, para não piscar.
  const [resolved, setResolved] = useState<ResolvedTheme>('dark')
  const [loaded, setLoaded] = useState(false)

  // Lido depois da montagem: no servidor não há armazenamento.
  useEffect(() => {
    const saved = safeGet(THEME_KEY)
    if (isThemePreference(saved)) setPreferenceState(saved)
    setResolved(readResolvedFromDom())
    setLoaded(true)
  }, [])

  useEffect(() => {
    // Antes de ler a escolha salva, o tema do script do <head> vale.
    if (!loaded) return
    const media = window.matchMedia?.(DARK_QUERY)
    const update = () => {
      const next = resolveTheme(preference, media?.matches ?? true)
      applyTheme(next)
      setResolved(next)
    }
    update()
    if (preference !== 'system' || !media) return
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [preference, loaded])

  const setPreference = useCallback((next: ThemePreference) => {
    safeSet(THEME_KEY, next)
    // Troca o tema já no toque, junto com o botão escolhido, em vez de um quadro depois no efeito.
    const nextResolved = resolveTheme(next, window.matchMedia?.(DARK_QUERY)?.matches ?? true)
    applyTheme(nextResolved)
    setResolved(nextResolved)
    setPreferenceState(next)
  }, [])

  const value = useMemo(() => ({ preference, resolved, setPreference }), [preference, resolved, setPreference])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
