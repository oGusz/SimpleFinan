'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { defineTheme, Theme } from '@astryxdesign/core/theme'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { LinkProvider } from '@astryxdesign/core/Link'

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
  tokens: {
    '--color-background-body': '#1C2420',
    '--color-background-surface': '#1C2420',
    '--color-background-card': '#252E2A',
    '--color-background-popover': '#252E2A',
    '--color-background-muted': '#2E3833',
    '--color-on-accent': '#0B201A',
    '--color-error': '#FF6F59',
  },
})

export function AstryxProvider({ children }: { children: ReactNode }) {
  return (
    <InternationalizationProvider locale="pt-BR">
      <Theme theme={simpleFinanTheme} mode="dark">
        <LinkProvider component={Link}>{children}</LinkProvider>
      </Theme>
    </InternationalizationProvider>
  )
}
