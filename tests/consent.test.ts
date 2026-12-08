import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const admin = vi.hoisted(() => ({
  from: vi.fn(),
  auth: { admin: { getUserById: vi.fn(), updateUserById: vi.fn() } },
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => admin }))

import {
  consentError,
  consentRecords,
  isConsentExempt,
  needsLegalConsent,
  readConsentForm,
} from '@/lib/consent'
import { recordLegalConsent, recordMarketingChoice } from '@/lib/consent-server'
import { PRIVACY_VERSION, TERMS_VERSION } from '@/lib/legal'
import { unsubscribeUrl, verifyUnsubscribeToken } from '@/lib/email/unsubscribe'
import { GET as unsubscribePage, POST as unsubscribe } from '@/app/api/email/descadastrar/route'
import { billReminderEmail, renewalNoticeEmail, UNSUBSCRIBE_MARK } from '@/lib/email/templates'

const USER = '11111111-2222-3333-4444-555555555555'

function form(fields: Record<string, string>) {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  admin.from.mockReset()
  admin.auth.admin.getUserById.mockReset()
  admin.auth.admin.updateUserById.mockReset()
})

describe('formulário de aceite', () => {
  it('só considera marcada a caixa que chega como "on"; novidades começam desmarcadas', () => {
    expect(readConsentForm(form({}))).toEqual({ terms: false, adult: false, marketing: false })
    expect(readConsentForm(form({ accept_terms: 'on', confirm_adult: 'on', accept_marketing: 'on' }))).toEqual({
      terms: true,
      adult: true,
      marketing: true,
    })
    expect(readConsentForm(form({ accept_terms: 'true' })).terms).toBe(false)
  })

  it('exige os documentos e a maioridade, mas não as novidades', () => {
    expect(consentError({ terms: false, adult: true, marketing: true })).toMatch(/Termos de Uso/)
    expect(consentError({ terms: true, adult: false, marketing: true })).toMatch(/18 anos/)
    expect(consentError({ terms: true, adult: true, marketing: false })).toBeNull()
  })
})

describe('needsLegalConsent', () => {
  it('pede o aceite a quem não tem marca ou aceitou outra versão', () => {
    expect(needsLegalConsent(undefined)).toBe(true)
    expect(needsLegalConsent({})).toBe(true)
    expect(needsLegalConsent({ terms_version: '2000-01-01', privacy_version: PRIVACY_VERSION })).toBe(true)
    expect(needsLegalConsent({ terms_version: TERMS_VERSION, privacy_version: '2000-01-01' })).toBe(true)
    expect(needsLegalConsent({ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION })).toBe(false)
  })

  it('deixa passar a própria tela, os documentos e o login, mas não o painel', () => {
    for (const path of ['/aceite', '/termos', '/privacidade', '/api/cron/daily', '/auth/callback', '/login', '/excluir-conta']) {
      expect(isConsentExempt(path)).toBe(true)
    }
    for (const path of ['/', '/perfil', '/carteira', '/aceitei', '/termosx']) {
      expect(isConsentExempt(path)).toBe(false)
    }
  })
})

describe('registro do aceite', () => {
  it('grava uma linha por item, com a versão dos documentos e sem data vinda de fora', () => {
    const rows = consentRecords(USER, { terms: true, adult: true, marketing: false }, 'signup')
    expect(rows).toEqual([
      { user_id: USER, kind: 'terms', granted: true, version: TERMS_VERSION, source: 'signup' },
      { user_id: USER, kind: 'privacy', granted: true, version: PRIVACY_VERSION, source: 'signup' },
      { user_id: USER, kind: 'adult', granted: true, version: null, source: 'signup' },
      { user_id: USER, kind: 'marketing', granted: false, version: null, source: 'signup' },
    ])
    for (const row of rows) expect(row).not.toHaveProperty('created_at')
  })

  it('guarda o histórico e a marca em app_metadata, sem apagar o que já havia', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    admin.from.mockReturnValue({ insert })
    admin.auth.admin.getUserById.mockResolvedValue({ data: { user: { app_metadata: { provider: 'google' } } }, error: null })
    admin.auth.admin.updateUserById.mockResolvedValue({ error: null })

    await recordLegalConsent(USER, { terms: true, adult: true, marketing: true }, 'gate')

    expect(admin.from).toHaveBeenCalledWith('consent_records')
    expect(insert.mock.calls[0][0]).toHaveLength(4)
    const metadata = admin.auth.admin.updateUserById.mock.calls[0][1].app_metadata
    expect(metadata).toMatchObject({
      provider: 'google',
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      marketing_opt_in: true,
    })
    expect(Date.parse(metadata.terms_accepted_at)).not.toBeNaN()
  })

  it('sem a tabela de histórico, ainda guarda o último aceite na conta', async () => {
    admin.from.mockReturnValue({ insert: vi.fn().mockResolvedValue({ error: { code: '42P01', message: 'relation does not exist' } }) })
    admin.auth.admin.getUserById.mockResolvedValue({ data: { user: { app_metadata: {} } }, error: null })
    admin.auth.admin.updateUserById.mockResolvedValue({ error: null })

    await expect(recordMarketingChoice(USER, false, 'profile')).resolves.toBeUndefined()
    expect(admin.auth.admin.updateUserById.mock.calls[0][1].app_metadata.marketing_opt_in).toBe(false)
  })

  it('outra falha do banco não é engolida', async () => {
    admin.from.mockReturnValue({ insert: vi.fn().mockResolvedValue({ error: { code: '500', message: 'falhou' } }) })
    await expect(recordMarketingChoice(USER, true, 'profile')).rejects.toBeTruthy()
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled()
  })
})

describe('descadastro por e-mail', () => {
  it('o link é assinado: trocar a pessoa ou o tipo invalida', () => {
    const url = new URL(unsubscribeUrl('https://app.exemplo', USER, 'reminders', 'segredo-de-teste')!)
    const token = url.searchParams.get('t')!
    expect(verifyUnsubscribeToken(USER, 'reminders', token, 'segredo-de-teste')).toBe(true)
    expect(verifyUnsubscribeToken(USER, 'marketing', token, 'segredo-de-teste')).toBe(false)
    expect(verifyUnsubscribeToken('99999999-2222-3333-4444-555555555555', 'reminders', token, 'segredo-de-teste')).toBe(false)
    expect(verifyUnsubscribeToken(USER, 'reminders', token, 'outro-segredo')).toBe(false)
  })

  it('sem segredo configurado, não gera link', () => {
    vi.stubEnv('EMAIL_UNSUBSCRIBE_SECRET', '')
    vi.stubEnv('CRON_SECRET', '')
    expect(unsubscribeUrl('https://app.exemplo', USER, 'reminders')).toBeNull()
  })

  it('o GET só mostra a confirmação; o POST desliga os lembretes', async () => {
    vi.stubEnv('CRON_SECRET', 'segredo-cron')
    const url = unsubscribeUrl('https://app.exemplo', USER, 'reminders')!
    admin.auth.admin.getUserById.mockResolvedValue({ data: { user: { user_metadata: { full_name: 'Pessoa' } } }, error: null })
    admin.auth.admin.updateUserById.mockResolvedValue({ error: null })

    const page = await unsubscribePage(new NextRequest(url))
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('Confirmar descadastro')
    expect(admin.auth.admin.updateUserById).not.toHaveBeenCalled()

    const done = await unsubscribe(new NextRequest(url, { method: 'POST' }))
    expect(done.status).toBe(200)
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith(USER, {
      user_metadata: { full_name: 'Pessoa', email_reminders: false },
    })
  })

  it('recusa link adulterado sem tocar na conta', async () => {
    vi.stubEnv('CRON_SECRET', 'segredo-cron')
    const url = new URL(unsubscribeUrl('https://app.exemplo', USER, 'reminders')!)
    url.searchParams.set('s', 'marketing')
    const response = await unsubscribe(new NextRequest(url, { method: 'POST' }))
    expect(response.status).toBe(400)
    expect(admin.auth.admin.getUserById).not.toHaveBeenCalled()
  })

  it('os e-mails de lembrete têm a marca do link; o aviso de renovação não pode ser desligado por ele', () => {
    expect(billReminderEmail([{ title: 'Luz', amount: 10, due_date: '2026-12-10' }], 'https://app').html).toContain(UNSUBSCRIBE_MARK)
    const renewal = renewalNoticeEmail({ renewDate: '2026-12-10', manageUrl: 'https://apps.apple.com/account/subscriptions' }, 'https://app')
    expect(renewal.subject).toBe('Sua assinatura Premium renova em 10/12/2026')
    expect(renewal.html).not.toContain(UNSUBSCRIBE_MARK)
    expect(renewal.html).toContain('cancele com pelo menos 24 horas')
  })
})
