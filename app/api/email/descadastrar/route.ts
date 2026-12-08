/**
 * /api/email/descadastrar?u=<id>&s=<reminders|marketing>&t=<assinatura>
 *
 * GET mostra uma página com o botão de confirmar: filtros de e-mail abrem links sozinhos e
 * descadastrariam a pessoa sem ela pedir. POST descadastra (o botão da página e o
 * "Cancelar inscrição" de um toque do Gmail e do iCloud, RFC 8058).
 */

import { NextRequest, NextResponse } from 'next/server'
import { recordMarketingChoice } from '@/lib/consent-server'
import { escapeHtml } from '@/lib/email/templates'
import { isUnsubscribeScope, verifyUnsubscribeToken, type UnsubscribeScope } from '@/lib/email/unsubscribe'
import { createAdminClient } from '@/lib/supabase/admin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SCOPE_TEXT: Record<UnsubscribeScope, string> = {
  reminders: 'lembretes, resumos e alertas por e-mail',
  marketing: 'novidades e ofertas por e-mail',
}

function page(title: string, body: string, status = 200) {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} — SimpleFinan</title></head>
<body style="font-family:Arial,sans-serif;background:#1c2420;color:#f1f5f9;max-width:28rem;margin:auto;padding:3rem 1.5rem;line-height:1.5">
<h1 style="font-size:1.25rem">${escapeHtml(title)}</h1>${body}</body></html>`
  return new NextResponse(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}

function readParams(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const userId = params.get('u') ?? ''
  const scope = params.get('s')
  const token = params.get('t') ?? ''
  if (!UUID.test(userId) || !isUnsubscribeScope(scope) || !verifyUnsubscribeToken(userId, scope, token)) return null
  return { userId, scope }
}

const INVALID = () => page('Link inválido', '<p>Este link de descadastro não é válido. Desligue os e-mails em Perfil, no app.</p>', 400)

export async function GET(req: NextRequest) {
  const params = readParams(req)
  if (!params) return INVALID()
  const action = escapeHtml(req.nextUrl.pathname + req.nextUrl.search)
  return page(
    'Parar de receber e-mails?',
    `<p>Você vai deixar de receber ${SCOPE_TEXT[params.scope]} do SimpleFinan.</p>
<form method="post" action="${action}"><button type="submit" style="min-height:44px;padding:0 1.25rem;border:0;border-radius:12px;background:#047857;color:#fff;font-weight:600;font-size:1rem;cursor:pointer">Confirmar descadastro</button></form>`,
  )
}

export async function POST(req: NextRequest) {
  const params = readParams(req)
  if (!params) return INVALID()

  try {
    if (params.scope === 'marketing') {
      await recordMarketingChoice(params.userId, false, 'email')
    } else {
      const admin = createAdminClient()
      const { data, error } = await admin.auth.admin.getUserById(params.userId)
      if (error) throw error
      // Conta excluída: não há mais nada a descadastrar.
      if (data.user) {
        const { error: updateError } = await admin.auth.admin.updateUserById(params.userId, {
          user_metadata: { ...data.user.user_metadata, email_reminders: false },
        })
        if (updateError) throw updateError
      }
    }
  } catch (error) {
    console.error('[Descadastro] Falha ao descadastrar:', error)
    return page('Não deu certo', '<p>Não foi possível concluir agora. Tente de novo em instantes ou desligue em Perfil, no app.</p>', 500)
  }

  return page(
    'Pronto',
    `<p>Você não vai mais receber ${SCOPE_TEXT[params.scope]}. Para voltar a receber, ligue de novo em Perfil, no app.</p>`,
  )
}
