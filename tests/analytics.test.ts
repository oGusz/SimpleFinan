import { beforeEach, describe, expect, it, vi } from 'vitest'

const posthog = vi.hoisted(() => ({
  __loaded: true,
  init: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
  reset: vi.fn(),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
}))

vi.mock('posthog-js', () => ({ default: posthog }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { updateUser: async () => ({ error: null }) } }),
}))

import { configureAnalytics, resetAnalytics, setAnalyticsEnabled, syncAnalyticsConsent, trackAfterLogin } from '@/lib/analytics'

// O PostHog é importado sob demanda: espera o import e o .then terminarem.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  vi.clearAllMocks()
  const store = new Map<string, string>()
  vi.stubGlobal('window', {})
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  })
})

describe('eventos da tela de login', () => {
  it('saem quando a conta já tinha aceitado, mesmo com o consentimento apagado pelo login', async () => {
    resetAnalytics()
    configureAnalytics('phc_teste', {})
    trackAfterLogin('login_completed')
    expect(posthog.capture).not.toHaveBeenCalled()

    expect(syncAnalyticsConsent('granted')).toBe(false)
    await settle()
    expect(posthog.capture).toHaveBeenCalledExactlyOnceWith('login_completed', undefined)

    syncAnalyticsConsent('granted')
    await settle()
    expect(posthog.capture).toHaveBeenCalledTimes(1)
  })

  it('são descartados quando a conta recusou', async () => {
    resetAnalytics()
    trackAfterLogin('login_completed')
    syncAnalyticsConsent('denied')
    setAnalyticsEnabled(true)
    await settle()
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it('esperam a primeira escolha e só saem se a pessoa permitir', async () => {
    resetAnalytics()
    trackAfterLogin('oauth_started', { provider: 'google' })
    expect(syncAnalyticsConsent(undefined)).toBe(true)
    expect(posthog.capture).not.toHaveBeenCalled()

    setAnalyticsEnabled(true)
    await settle()
    expect(posthog.capture).toHaveBeenCalledExactlyOnceWith('oauth_started', { provider: 'google' })
  })
})

describe('carregamento do PostHog', () => {
  it('só inicia depois da permissão: antes disso, nenhum script nem pedido vai ao PostHog', async () => {
    posthog.__loaded = false
    posthog.init.mockImplementation(() => {
      posthog.__loaded = true
    })
    try {
      vi.resetModules()
      const { configureAnalytics, resetAnalytics, setAnalyticsEnabled } = await import('@/lib/analytics')
      resetAnalytics()
      configureAnalytics('phc_teste', { api_host: 'https://us.i.posthog.com' })
      expect(posthog.init).not.toHaveBeenCalled()

      setAnalyticsEnabled(false)
      expect(posthog.init).not.toHaveBeenCalled()

      setAnalyticsEnabled(true)
      await settle()
      expect(posthog.init).toHaveBeenCalledExactlyOnceWith('phc_teste', { api_host: 'https://us.i.posthog.com' })
      expect(posthog.opt_in_capturing).toHaveBeenCalled()
    } finally {
      posthog.__loaded = true
      posthog.init.mockReset()
    }
  })
})

describe('eventos enquanto o PostHog baixa', () => {
  it('ficam na fila e saem quando ele carrega', async () => {
    posthog.__loaded = false
    posthog.init.mockImplementation(() => {
      posthog.__loaded = true
    })
    try {
      vi.resetModules()
      const analytics = await import('@/lib/analytics')
      analytics.resetAnalytics()
      analytics.configureAnalytics('phc_teste', {})
      analytics.setAnalyticsEnabled(true)
      analytics.track('plan_viewed', { plan: 'premium' })
      expect(posthog.capture).not.toHaveBeenCalled()
      await settle()
      expect(posthog.capture).toHaveBeenCalledExactlyOnceWith('plan_viewed', { plan: 'premium' })
    } finally {
      posthog.__loaded = true
      posthog.init.mockReset()
    }
  })
})
