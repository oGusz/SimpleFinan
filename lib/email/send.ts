import 'server-only'
import { escapeHtml, UNSUBSCRIBE_MARK } from '@/lib/email/templates'
import { unsubscribeUrl, type UnsubscribeScope } from '@/lib/email/unsubscribe'

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim())
}

export function getAppUrl() {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (configured) return configured.replace(/\/$/, '')
  const vercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  return vercelUrl ? `https://${vercelUrl}` : 'http://localhost:3000'
}

/**
 * Envia um e-mail. Com userId, coloca no rodapé o link de descadastro de um toque e os cabeçalhos
 * List-Unsubscribe (RFC 8058), que os provedores mostram como botão "Cancelar inscrição".
 */
export async function sendEmail(
  to: string,
  message: { subject: string; html: string },
  unsubscribe?: { userId: string; scope: UnsubscribeScope },
) {
  const link = unsubscribe ? unsubscribeUrl(getAppUrl(), unsubscribe.userId, unsubscribe.scope) : null
  const html = message.html.replace(
    UNSUBSCRIBE_MARK,
    link ? ` Ou <a href="${escapeHtml(link)}" style="color:#64748b">descadastre-se com um toque</a>.` : '',
  )
  const headers = link ? { 'List-Unsubscribe': `<${link}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: process.env.EMAIL_FROM?.trim(), to, subject: message.subject, html, headers }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) throw new Error(`Resend retornou HTTP ${response.status}`)
}
