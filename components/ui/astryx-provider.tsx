'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { defineTheme, Theme } from '@astryxdesign/core/theme'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { LinkProvider } from '@astryxdesign/core/Link'
import { useTheme } from '@/components/theme-provider'

/**
 * Tema do Astryx com a marca SimpleFinan: fundo grafite esverdeado, Hortelã como destaque,
 * Sora nos títulos e Geist no texto. Verde só nos destaques; Coral só para atraso e erro.
 */
export const simpleFinanTheme = defineTheme({
  name: 'simplefinan',
  color: { accent: '#3DDC97', neutralStyle: 'cool' },
  radius: { base: 4, multiplier: 1.5 },
  typography: {
    body: { family: 'var(--font-geist-sans)', fallbacks: 'ui-sans-serif, system-ui, sans-serif' },
    heading: { family: 'var(--font-sora)', fallbacks: 'ui-sans-serif, system-ui, sans-serif', weight: 'bold' },
  },
  // [claro, escuro]: no claro, fundo Névoa quase branco e cartões brancos; o verde escurece para ter contraste.
  tokens: {
    '--color-background-body': ['#F4F8F6', '#1C2420'],
    '--color-background-surface': ['#F4F8F6', '#1C2420'],
    '--color-background-card': ['#FFFFFF', '#252E2A'],
    '--color-background-popover': ['#FFFFFF', '#252E2A'],
    '--color-background-muted': ['#E8EFEB', '#2E3833'],
    '--color-on-accent': '#0B201A',
    '--color-error': ['#D9442E', '#FF6F59'],
  },
})

export function AstryxProvider({ children }: { children: ReactNode }) {
  const { resolved } = useTheme()
  return (
    <InternationalizationProvider locale="pt-BR">
      <Theme theme={simpleFinanTheme} mode={resolved}>
        <LinkProvider component={Link}>{children}</LinkProvider>
      </Theme>
    </InternationalizationProvider>
  )
}
