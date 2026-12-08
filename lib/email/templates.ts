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

function layout(title: string, body: string, appUrl: string, footer = REMINDERS_FOOTER) {
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0f172a">
<h2 style="color:#059669">${escapeHtml(title)}</h2>
${body}
<p><a href="${escapeHtml(appUrl)}" style="color:#059669">Abrir o SimpleFinan</a></p>
<p style="font-size:12px;color:#64748b">${footer}</p>
</div>`
}

export function billReminderEmail(
  bills: { title?: string; amount: number; due_date: string }[],
  appUrl: string,
  today?: string,
) {
  const isToday = (bill: { due_date: string }) => today !== undefined && bill.due_date.slice(0, 10) === today
  const items = bills
    .map((bill) => {
      const [year, month, day] = bill.due_date.slice(0, 10).split('-')
      const when = isToday(bill) ? '<strong>vence hoje</strong>' : `vence em ${day}/${month}/${year}`
      return `<li>${escapeHtml(bill.title || 'Conta')}: ${money(Number(bill.amount) || 0)}, ${when}</li>`
    })
    .join('')

  const allToday = bills.length > 0 && bills.every(isToday)
  const verb = allToday ? 'vencendo hoje' : 'vencendo'
  return {
    subject: bills.length === 1 ? `Você tem uma conta ${verb}` : `Você tem ${bills.length} contas ${verb}`,
    html: layout(allToday ? 'Contas que vencem hoje' : 'Contas para os próximos dias', `<ul>${items}</ul>`, appUrl),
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
    ? `<p><a href="${escapeHtml(`${appUrl}/relatorio?mes=${summary.reportMonth}`)}" style="color:#059669">Ver o relatório completo do mês</a>: carteira contra CDI e Ibovespa, proventos e metas.</p>`
    : ''
  return {
    subject: `Seu resumo de ${summary.monthLabel}`,
    html: layout(
      `Resumo de ${summary.monthLabel}`,
      `<p>Total em contas: <strong>${money(summary.total)}</strong> (${summary.count} no mês)</p>
<p>Pago: ${money(summary.paid)}<br>Em aberto: ${money(summary.pending)}</p>${reportLink}`,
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
<p style="font-size:12px;color:#64748b">Aviso informativo, verificado uma vez por dia. Não é recomendação de compra ou venda.</p>`,
      appUrl,
    ),
  }
}

export function announcementsEmail(items: { tickers: string[]; category: string; subject: string; url: string }[], appUrl: string) {
  const list = items
    .map(
      (item) =>
        `<li style="margin-bottom:8px"><strong>${escapeHtml(item.tickers.join(', '))}</strong> · ${escapeHtml(item.category)}<br>${escapeHtml(item.subject)}<br><a href="${escapeHtml(item.url)}" style="color:#059669">Ler na CVM</a></li>`,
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
    ? `<a href="${escapeHtml(renewal.manageUrl)}" style="color:#059669">Gerenciar ou cancelar a assinatura na loja</a>`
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
