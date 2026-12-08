import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono, Sora } from 'next/font/google'
import './globals.css'

import { PortfolioProvider } from '@/context/PortfolioContext'
import { AppModeProvider } from '@/context/AppModeContext'
import { AchievementWatcher } from '@/components/achievement-watcher'
import { AnalyticsGate } from '@/components/analytics-gate'
import { AppLock } from '@/components/app-lock'
import { BottomNav } from '@/components/bottom-nav'
import { ConsentPrompt } from '@/components/consent-prompt'
import { MotionProvider } from '@/components/motion-provider'
import { NativePushListener } from '@/components/native-push-listener'
import { QuickAddProvider } from '@/components/quick-add-provider'
import { ToastProvider } from '@/components/ui/toast'
import { AstryxProvider } from '@/components/ui/astryx-provider'
import { ThemeProvider } from '@/components/theme-provider'
import { THEME_BOOT_SCRIPT, THEME_COLOR } from '@/lib/theme'

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans',
})

const sora = Sora({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-sora',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
})

const DESCRIPTION = 'Organize contas, vencimentos, metas e investimentos em um só lugar.'

// Sem a variável, ou com valor inválido, o Next usa o endereço da própria implantação.
function appUrl() {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL?.trim() ?? '')
  } catch {
    return undefined
  }
}

export const metadata: Metadata = {
  metadataBase: appUrl(),
  title: 'SimpleFinan',
  description: DESCRIPTION,
  openGraph: {
    title: 'SimpleFinan',
    description: DESCRIPTION,
    siteName: 'SimpleFinan',
    locale: 'pt_BR',
    type: 'website',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'SimpleFinan' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SimpleFinan',
    description: DESCRIPTION,
    images: ['/og-image.png'],
  },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SimpleFinan',
  },
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark light',
  // O ThemeProvider troca esta cor quando a pessoa escolhe claro ou escuro no app.
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: THEME_COLOR.dark },
    { media: '(prefers-color-scheme: light)', color: THEME_COLOR.light },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    // O script do <head> ajusta tema e classe antes de pintar; por isso o aviso de hidratação fica desligado aqui.
    <html
      lang="pt-BR"
      data-theme="dark"
      suppressHydrationWarning
      className={`dark bg-background ${geistSans.variable} ${geistMono.variable} ${sora.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
        <AstryxProvider>
          <MotionProvider>
            <AppModeProvider>
              <PortfolioProvider>
                <ToastProvider>
                  <QuickAddProvider>
                    {/* Antes do conteúdo: com o mesmo z-index, os modais das páginas ficam por cima. */}
                    <BottomNav />
                    {children}
                    <AppLock />
                    <ConsentPrompt />
                    <NativePushListener />
                    <AchievementWatcher />
                    <AnalyticsGate />
                  </QuickAddProvider>
                </ToastProvider>
              </PortfolioProvider>
            </AppModeProvider>
          </MotionProvider>
        </AstryxProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
