import type { PostHog } from 'posthog-js'
import { safeGet, safeRemove, safeSet } from '@/lib/safe-storage'
import { createClient } from '@/lib/supabase/client'

// A escolha vale por conta: fica em user_metadata e é copiada para o aparelho.
// Sem escolha registrada, nada é medido. A cópia local também governa o Analytics da Vercel.
const CONSENT_KEY = '@simplefinan:analytics-consent'
const PENDING_KEY = '@simplefinan:analytics-consent-pending'
const PENDING_EVENTS_KEY = '@simplefinan:analytics-pending-events'
const MAX_PENDING_EVENTS = 5

export type AnalyticsConsent = 'granted' | 'denied'

const isConsent = (value: unknown): value is AnalyticsConsent => value === 'granted' || value === 'denied'

const listeners = new Set<() => void>()
let currentUserId: string | null = null

// O PostHog (~120 KB) só é baixado depois da permissão, para não pesar a abertura do app.
let posthog: PostHog | null = null
let loading: Promise<PostHog | null> | null = null
// Eventos pedidos enquanto o script ainda baixa; saem assim que ele carregar.
let queued: PendingEvent[] = []

const isActive = () => typeof window !== 'undefined' && !!posthog?.__loaded

type PosthogOptions = NonNullable<Parameters<PostHog['init']>[1]>
let pendingInit: { token: string; options: PosthogOptions } | null = null

/**
 * Guarda a configuração do PostHog sem iniciá-lo. Ele só carrega depois da permissão: antes disso
 * nenhum script, cookie ou pedido de rede vai ao PostHog (Guia de Cookies da ANPD).
 */
export function configureAnalytics(token: string, options: PosthogOptions) {
  pendingInit = { token, options }
  applyStoredAnalyticsConsent()
}

function loadPosthog(): Promise<PostHog | null> {
  if (posthog?.__loaded) return Promise.resolve(posthog)
  if (!pendingInit || typeof window === 'undefined') return Promise.resolve(null)
  const init = pendingInit
  loading ??= import('posthog-js')
    .then(({ default: client }) => {
      if (!client.__loaded) client.init(init.token, init.options)
      posthog = client
      return client
    })
    .catch((error) => {
      console.warn('Não foi possível carregar as métricas.', error)
      loading = null
      return null
    })
  return loading
}

export function getAnalyticsConsent(): AnalyticsConsent | null {
  const stored = safeGet(CONSENT_KEY)
  return isConsent(stored) ? stored : null
}

export function subscribeAnalyticsConsent(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function applyToPosthog(granted: boolean) {
  if (!granted) {
    queued = []
    if (!isActive()) return
    try {
      posthog!.stopSessionRecording()
      posthog!.opt_out_capturing()
    } catch (error) {
      console.warn('Não foi possível aplicar a escolha de métricas.', error)
    }
    return
  }
  void loadPosthog().then((client) => {
    // A escolha pode ter mudado enquanto o script baixava.
    if (!client || !isAnalyticsEnabled()) return
    try {
      client.opt_in_capturing({ captureEventName: false })
      client.startSessionRecording()
      if (currentUserId) client.identify(currentUserId)
      const events = queued
      queued = []
      for (const { event, properties } of events) client.capture(event, properties)
    } catch (error) {
      console.warn('Não foi possível aplicar a escolha de métricas.', error)
    }
  })
}

function capture(event: string, properties?: Record<string, string | number | boolean>) {
  if (isActive()) posthog!.capture(event, properties)
  else if (pendingInit && queued.length < 20) queued.push({ event, properties })
}

function storeChoice(choice: AnalyticsConsent) {
  safeSet(CONSENT_KEY, choice)
  applyToPosthog(choice === 'granted')
  listeners.forEach((listener) => listener())
  flushPendingEvents()
}

async function persistChoice(choice: AnalyticsConsent) {
  // A marca evita que a conta, ainda com o valor antigo, desfaça a escolha se o envio falhar.
  safeSet(PENDING_KEY, '1')
  try {
    const { error } = await createClient().auth.updateUser({ data: { analytics_consent: choice } })
    if (error) throw error
    safeRemove(PENDING_KEY)
  } catch (error) {
    console.warn('Não foi possível salvar a escolha de métricas na conta.', error)
  }
}

/** Aplica a escolha guardada no aparelho: com permissão, inicia o PostHog; sem ela, nada carrega. */
export function applyStoredAnalyticsConsent() {
  applyToPosthog(getAnalyticsConsent() === 'granted')
}

/**
 * Concilia a escolha da conta com a do aparelho.
 * Devolve true quando a pessoa ainda não escolheu e precisa ver o pedido.
 */
export function syncAnalyticsConsent(accountChoice: unknown) {
  const needsChoice = reconcileConsent(accountChoice)
  if (!needsChoice) flushPendingEvents()
  return needsChoice
}

function reconcileConsent(accountChoice: unknown) {
  const local = getAnalyticsConsent()
  if (local && safeGet(PENDING_KEY)) {
    void persistChoice(local)
    return false
  }
  if (isConsent(accountChoice)) {
    if (accountChoice !== local) storeChoice(accountChoice)
    return false
  }
  if (local) {
    void persistChoice(local)
    return false
  }
  return true
}

/** Nunca envie valores, nomes de contas ou e-mail nas propriedades. */
export function track(event: string, properties?: Record<string, string | number | boolean>) {
  if (isAnalyticsEnabled()) capture(event, properties)
}

type PendingEvent = { event: string; properties?: Record<string, string | number | boolean> }

function readPendingEvents(): PendingEvent[] {
  try {
    const parsed = JSON.parse(safeGet(PENDING_EVENTS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/**
 * Para eventos da tela de login, onde a escolha da conta ainda não é conhecida. Fica só no aparelho
 * e sai quando a conta entrar: é enviado com consentimento e descartado sem ele.
 */
export function trackAfterLogin(event: string, properties?: Record<string, string | number | boolean>) {
  const events = [...readPendingEvents(), { event, properties }].slice(-MAX_PENDING_EVENTS)
  safeSet(PENDING_EVENTS_KEY, JSON.stringify(events))
}

function flushPendingEvents() {
  const consent = getAnalyticsConsent()
  if (!consent) return
  const events = readPendingEvents()
  safeRemove(PENDING_EVENTS_KEY)
  if (consent !== 'granted') return
  for (const { event, properties } of events) capture(event, properties)
}

export function identifyUser(userId: string) {
  currentUserId = userId
  if (isActive() && isAnalyticsEnabled()) posthog!.identify(userId)
}

export function resetAnalytics() {
  currentUserId = null
  safeRemove(CONSENT_KEY)
  safeRemove(PENDING_KEY)
  queued = []
  if (isActive()) {
    posthog!.stopSessionRecording()
    posthog!.reset()
  }
  listeners.forEach((listener) => listener())
}

export function isAnalyticsEnabled() {
  return getAnalyticsConsent() === 'granted'
}

/** Falso quando não há nada a medir: sem chave do PostHog e fora de produção, onde a Vercel não roda. */
export function isAnalyticsAvailable() {
  return isActive() || pendingInit !== null || (typeof window !== 'undefined' && process.env.NODE_ENV === 'production')
}

export function setAnalyticsEnabled(enabled: boolean) {
  const choice: AnalyticsConsent = enabled ? 'granted' : 'denied'
  storeChoice(choice)
  void persistChoice(choice)
}
