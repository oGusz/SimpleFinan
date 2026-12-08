const money = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// O título da conta é digitado pelo usuário e entra no HTML do e-mail.
export function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** sendEmail troca esta marca pelo link de descadastro assinado de cada pessoa. */
export const UNSUBSCRIBE_MARK = '<!--descadastro-->'

const REMINDERS_FOOTER = `Para parar de receber, desative os lembretes em Perfil, no app.${UNSUBSCRIBE_MARK}`

// Cores da marca. E-mail não lê CSS externo nem variáveis: tudo vai inline, em tabelas.
const BRAND = {
  header: '#1C2420',
  primary: '#3DDC97',
  primaryDark: '#0F7A4F',
  text: '#1C2420',
  muted: '#5B6B63',
  line: '#E3ECE6',
  page: '#F1F5F2',
  coral: '#D9472F',
  coralBg: '#FFE9E4',
  amberBg: '#FFF4D6',
  amber: '#8A5A00',
}
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"

const link = (href: string, label: string) =>
  `<a href="${escapeHtml(href)}" style="color:${BRAND.primaryDark};font-weight:600;text-decoration:underline">${label}</a>`

function badge(label: string, tone: 'today' | 'soon') {
  const [bg, color] = tone === 'today' ? [BRAND.coralBg, BRAND.coral] : [BRAND.amberBg, BRAND.amber]
  return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;background:${bg};color:${color};font-size:12px;font-weight:700">${label}</span>`
}

function layout(title: string, body: string, appUrl: string, footer = REMINDERS_FOOTER, cta = 'Abrir o SimpleFinan') {
  const base = appUrl.replace(/\/[^/]*#.*$/, '').replace(/\/$/, '')
  return `<div style="margin:0;padding:24px 12px;background:${BRAND.page};font-family:${FONT};color:${BRAND.text}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;border-collapse:separate">
<tr><td style="background:${BRAND.header};border-radius:16px 16px 0 0;padding:20px 24px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle"><img src="${escapeHtml(`${base}/icon-192.png`)}" width="32" height="32" alt="" style="display:block;border-radius:8px;border:0"></td>
<td style="vertical-align:middle;padding-left:10px;color:#FFFFFF;font-size:18px;font-weight:700;letter-spacing:-0.2px">SimpleFinan</td>
</tr></table>
</td></tr>
<tr><td style="background:#FFFFFF;padding:28px 24px 8px;border-radius:0 0 16px 16px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${BRAND.text}">${escapeHtml(title)}</h1>
<div style="font-size:15px;line-height:1.55;color:${BRAND.text}">${body}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 20px"><tr><td style="border-radius:10px;background:${BRAND.primary}">
<a href="${escapeHtml(appUrl)}" style="display:inline-block;padding:12px 22px;color:${BRAND.header};font-weight:700;font-size:15px;text-decoration:none">${cta}</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:16px 8px;font-size:12px;line-height:1.5;color:${BRAND.muted};text-align:center">${footer}</td></tr>
</table>
</div>`
}

export function billReminderEmail(
  bills: { title?: string; amount: number; due_date: string }[],
  appUrl: string,
  today?: string,
) {
  const isToday = (bill: { due_date: string }) => today !== undefined && bill.due_date.slice(0, 10) === today
  const rows = bills
    .map((bill) => {
      const [year, month, day] = bill.due_date.slice(0, 10).split('-')
      const days = today ? Math.round((Date.parse(bill.due_date.slice(0, 10)) - Date.parse(today)) / 86_400_000) : null
      const label = days === 0 ? 'vence hoje' : days === 1 ? 'vence amanhã' : days !== null && days > 1 ? `vence em ${days} dias` : 'vence'
      const when = badge(label, days === 0 ? 'today' : 'soon')
      return `<tr>
<td style="padding:12px 0;border-bottom:1px solid ${BRAND.line}">
<div style="font-weight:600">${escapeHtml(bill.title || 'Conta')}</div>
<div style="margin-top:4px">${when} <span style="color:${BRAND.muted};font-size:12px">${day}/${month}/${year}</span></div>
</td>
<td style="padding:12px 0;border-bottom:1px solid ${BRAND.line};text-align:right;font-weight:700;white-space:nowrap">${money(Number(bill.amount) || 0)}</td>
</tr>`
    })
    .join('')
  const total = bills.reduce((sum, bill) => sum + (Number(bill.amount) || 0), 0)
  const totalRow =
    bills.length > 1
      ? `<tr><td style="padding:12px 0;color:${BRAND.muted}">Total</td><td style="padding:12px 0;text-align:right;font-weight:700;font-size:17px;white-space:nowrap">${money(total)}</td></tr>`
      : ''

  const allToday = bills.length > 0 && bills.every(isToday)
  const verb = allToday ? 'vencendo hoje' : 'vencendo'
  const intro = allToday
    ? 'Pague hoje para não ter multa nem juros.'
    : 'Um lembrete para você se organizar antes do vencimento.'
  return {
    subject: bills.length === 1 ? `Você tem uma conta ${verb}` : `Você tem ${bills.length} contas ${verb}`,
    html: layout(
      allToday ? 'Contas que vencem hoje' : 'Contas para os próximos dias',
      `<p style="margin:0 0 8px;color:${BRAND.muted}">${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:15px">${rows}${totalRow}</table>`,
      appUrl,
      REMINDERS_FOOTER,
      'Ver minhas contas',
    ),
  }
}

export function trialEndingEmail(trial: { endDate: string; daysLeft: number }, appUrl: string) {
  const [year, month, day] = trial.endDate.slice(0, 10).split('-')
  const when = trial.daysLeft === 0 ? 'hoje' : `em ${trial.daysLeft} dias, no dia ${day}/${month}/${year}`
  const subject = trial.daysLeft === 0 ? 'Seu teste grátis termina hoje' : `Seu teste grátis termina em ${trial.daysLeft} dias`

  return {
    subject,
    html: layout(
      subject,
      `<p>Seu teste grátis do SimpleFinan Premium termina ${when}.</p>
<p>Depois disso, os recursos Premium, como a conexão com bancos, ficam indisponíveis até você assinar. As contas e as metas que você cadastrou continuam no app.</p>`,
      appUrl,
    ),
  }
}

export function monthlySummaryEmail(
  summary: { monthLabel: string; total: number; paid: number; pending: number; count: number; reportMonth?: string },
  appUrl: string,
) {
  // Só quem é Premium recebe o link: para os demais, a página mostraria apenas o convite para assinar.
  const reportLink = summary.reportMonth
    ? `<p><a href="${escapeHtml(`${appUrl}/relatorio?mes=${summary.reportMonth}`)}" style="color:#0F7A4F;font-weight:600">Ver o relatório completo do mês</a>: carteira contra CDI e Ibovespa, proventos e metas.</p>`
    : ''
  return {
    subject: `Seu resumo de ${summary.monthLabel}`,
    html: layout(
      `Resumo de ${summary.monthLabel}`,
      `<p style="margin:0 0 12px;color:${BRAND.muted}">${summary.count} ${summary.count === 1 ? 'conta' : 'contas'} no mês</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0 8px">
<tr><td style="padding:12px 14px;background:${BRAND.page};border-radius:10px 0 0 10px">Total em contas</td><td style="padding:12px 14px;background:${BRAND.page};border-radius:0 10px 10px 0;text-align:right;font-weight:700">${money(summary.total)}</td></tr>
<tr><td style="padding:12px 14px">Pago</td><td style="padding:12px 14px;text-align:right;font-weight:700;color:${BRAND.primaryDark}">${money(summary.paid)}</td></tr>
<tr><td style="padding:12px 14px">Em aberto</td><td style="padding:12px 14px;text-align:right;font-weight:700;color:${summary.pending > 0 ? BRAND.coral : BRAND.text}">${money(summary.pending)}</td></tr>
</table>${reportLink}`,
      appUrl,
    ),
  }
}

export function priceAlertEmail(alert: { ticker: string; direction: 'above' | 'below'; target: number; price: number }, appUrl: string) {
  const verb = alert.direction === 'above' ? 'chegou a' : 'caiu para'
  const subject = `${alert.ticker} ${verb} ${money(alert.price)}`
  return {
    subject,
    html: layout(
      subject,
      `<p>Seu alerta de ${escapeHtml(alert.ticker)} ${alert.direction === 'above' ? 'acima' : 'abaixo'} de <strong>${money(alert.target)}</strong> foi atingido.</p>
<p>Cotação no último fechamento: <strong>${money(alert.price)}</strong>. O alerta foi desligado; crie outro em Alertas, no app.</p>
<p style="font-size:12px;color:#5B6B63">Aviso informativo, verificado uma vez por dia. Não é recomendação de compra ou venda.</p>`,
      appUrl,
    ),
  }
}

export function announcementsEmail(items: { tickers: string[]; category: string; subject: string; url: string }[], appUrl: string) {
  const list = items
    .map(
      (item) =>
        `<li style="margin-bottom:8px"><strong>${escapeHtml(item.tickers.join(', '))}</strong> · ${escapeHtml(item.category)}<br>${escapeHtml(item.subject)}<br>${link(item.url, 'Ler na CVM')}</li>`,
    )
    .join('')
  const subject = items.length === 1 ? `Novo comunicado de ${items[0].tickers[0]}` : `${items.length} novos comunicados das suas empresas`
  return { subject, html: layout(subject, `<ul style="padding-left:18px">${list}</ul>`, `${appUrl}/carteira#comunicados`) }
}

/** Aviso obrigatório antes de cada cobrança automática: sai mesmo com os lembretes desligados. */
export function renewalNoticeEmail(renewal: { renewDate: string; manageUrl: string | null }, appUrl: string) {
  const [year, month, day] = renewal.renewDate.slice(0, 10).split('-')
  const subject = `Sua assinatura Premium renova em ${day}/${month}/${year}`
  const manage = renewal.manageUrl
    ? link(renewal.manageUrl, 'Gerenciar ou cancelar a assinatura na loja')
    : 'Para cancelar, abra Assinaturas na App Store ou no Google Play.'
  return {
    subject,
    html: layout(
      subject,
      `<p>Sua assinatura do SimpleFinan Premium renova automaticamente em <strong>${day}/${month}/${year}</strong>, e a loja em que você assinou cobra o valor do seu plano nesse dia.</p>
<p>Se não quiser renovar, cancele com pelo menos 24 horas de antecedência. O Premium continua até o fim do período já pago.</p>
<p>${manage}</p>`,
      appUrl,
      'Este aviso é enviado antes de cada renovação automática enquanto a assinatura estiver ativa.',
    ),
  }
}
