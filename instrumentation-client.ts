import * as Sentry from '@sentry/nextjs'
import { configureAnalytics } from '@/lib/analytics'
import { sentryOptions } from '@/lib/sentry-options'

const posthogToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN

if (sentryOptions.dsn) Sentry.init(sentryOptions)

if (!posthogToken && process.env.NODE_ENV === 'production') {
  // Sem a chave, o pedido de métricas aparece mas nada chega ao PostHog.
  console.warn('[Métricas] NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ausente: o PostHog está desligado.')
}

if (posthogToken) {
  // Só guarda a configuração: o PostHog inicia quando a pessoa permitir (lib/analytics.ts).
  configureAnalytics(posthogToken, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
    defaults: '2026-08-30',
    person_profiles: 'identified_only',
    // Nada é capturado nem gravado até a pessoa permitir (lib/analytics.ts).
    opt_out_capturing_by_default: true,
    // Se a pessoa recusar depois de permitir, o PostHog para de gravar cookie e identificador no aparelho.
    opt_out_persistence_by_default: true,
    disable_session_recording: true,
    // App financeiro: textos, valores e campos nunca saem do aparelho nas gravações e cliques.
    mask_all_text: true,
    mask_all_element_attributes: true,
    session_recording: {
      maskAllInputs: true,
      maskTextSelector: '*',
    },
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
