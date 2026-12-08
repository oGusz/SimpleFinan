import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const claims = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }))
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getClaims: async () => ({ data: claims.value ? { claims: claims.value } : null }) } }),
}))

import middleware from '@/middleware'
import { PRIVACY_VERSION, TERMS_VERSION } from '@/lib/legal'
import { sendEmail } from '@/lib/email/send'
import { billReminderEmail } from '@/lib/email/templates'

const request = (path: string, method = 'GET') => new NextRequest(`https://app.exemplo${path}`, { method })
const accepted = { terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION }

afterEach(() => {
  claims.value = null
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('aceite obrigatório no middleware', () => {
  it('manda para /aceite quem entrou sem aceitar a versão atual, guardando o destino', async () => {
    claims.value = { sub: 'u1', app_metadata: { provider: 'google' } }
    const response = await middleware(request('/carteira?aba=fiis'))
    const location = new URL(response.headers.get('location') ?? '')
    expect(location.pathname).toBe('/aceite')
    expect(location.searchParams.get('next')).toBe('/carteira?aba=fiis')
  })

  it('pede de novo quando os documentos mudam de versão', async () => {
    claims.value = { sub: 'u1', app_metadata: { ...accepted, terms_version: '2000-01-01' } }
    expect((await middleware(request('/'))).headers.get('location')).toContain('/aceite')
  })

  it('deixa passar quem aceitou, os documentos, a API e os POST das ações', async () => {
    claims.value = { sub: 'u1', app_metadata: accepted }
    expect((await middleware(request('/'))).headers.get('location')).toBeNull()

    claims.value = { sub: 'u1', app_metadata: {} }
    for (const path of ['/aceite', '/termos', '/privacidade', '/api/quotes', '/excluir-conta']) {
      expect((await middleware(request(path))).headers.get('location')).toBeNull()
    }
    expect((await middleware(request('/perfil', 'POST'))).headers.get('location')).toBeNull()
  })

  it('quem não entrou continua indo para o login, não para o aceite', async () => {
    const location = (await middleware(request('/carteira'))).headers.get('location') ?? ''
    expect(new URL(location).pathname).toBe('/login')
  })
})

describe('sendEmail', () => {
  it('troca a marca pelo link de descadastro e manda os cabeçalhos de um toque', async () => {
    vi.stubEnv('CRON_SECRET', 'segredo-cron')
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://app.exemplo')
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await sendEmail('a@exemplo.com', billReminderEmail([{ title: 'Luz', amount: 10, due_date: '2026-12-10' }], 'https://app.exemplo'), {
      userId: '11111111-2222-3333-4444-555555555555',
      scope: 'reminders',
    })

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.html).toContain('https://app.exemplo/api/email/descadastrar?u=11111111-2222-3333-4444-555555555555')
    expect(body.html).not.toContain('<!--descadastro-->')
    expect(body.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
  })

  it('sem userId, sai sem link e sem cabeçalho', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await sendEmail('a@exemplo.com', { subject: 'x', html: '<p>oi<!--descadastro--></p>' })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.html).toBe('<p>oi</p>')
    expect(body.headers).toBeUndefined()
  })
})
