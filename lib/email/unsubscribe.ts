import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

// Link de descadastro dos e-mails (um toque, sem login). Assinado com HMAC para que ninguém
// descadastre outra pessoa trocando o id na URL. Não expira: um e-mail antigo continua funcionando.

export type UnsubscribeScope = 'reminders' | 'marketing'

const SCOPES: UnsubscribeScope[] = ['reminders', 'marketing']

function secret() {
  return (process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.CRON_SECRET || '').trim()
}

export function isUnsubscribeScope(value: unknown): value is UnsubscribeScope {
  return SCOPES.includes(value as UnsubscribeScope)
}

export function unsubscribeToken(userId: string, scope: UnsubscribeScope, key = secret()) {
  if (!key) return null
  return createHmac('sha256', key).update(`descadastro:${scope}:${userId}`).digest('base64url')
}

export function verifyUnsubscribeToken(userId: string, scope: UnsubscribeScope, token: string, key = secret()) {
  const expected = unsubscribeToken(userId, scope, key)
  if (!expected || typeof token !== 'string') return false
  const a = Buffer.from(expected)
  const b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** null quando não há segredo configurado: o e-mail sai só com a instrução de desligar em Perfil. */
export function unsubscribeUrl(appUrl: string, userId: string, scope: UnsubscribeScope, key?: string) {
  const token = unsubscribeToken(userId, scope, key)
  if (!token) return null
  const params = new URLSearchParams({ u: userId, s: scope, t: token })
  return `${appUrl}/api/email/descadastrar?${params}`
}
