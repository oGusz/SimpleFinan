import { AnimatedNumber } from '@/components/ui/motion'
import { formatBRL } from '@/lib/format'

interface SummaryBill {
  amount: number | string
  status: string
  paid_amount?: number | null
}

interface SummaryBarProps {
  bills: SummaryBill[]
  /** Null quando o valor não está disponível: aparece como '—', nunca como zero. */
  patrimonio: number | null
  footnote?: string
  /** Com a sobra em destaque acima, o valor a pagar fica menor para não disputar com ela. */
  compact?: boolean
}

// Fatura com crédito tem valor negativo, e não é dinheiro pago nem a pagar.
const amountOf = (bill: SummaryBill) => Math.max(0, Number(bill.amount) || 0)

function summarize(bills: SummaryBill[]) {
  let toPay = 0
  let paid = 0
  let unconfirmed = 0

  for (const bill of bills) {
    const amount = amountOf(bill)
    if (bill.status === 'paid') {
      paid += amount
    } else if (bill.status === 'partial') {
      const paidPart = Math.min(amount, Math.max(0, Number(bill.paid_amount) || 0))
      paid += paidPart
      toPay += amount - paidPart
    } else if (bill.status === 'unconfirmed') {
      // Sem confirmação do banco, somar em 'Pago' ou em 'A pagar' afirmaria algo que não se sabe.
      unconfirmed += amount
    } else {
      toPay += amount
    }
  }

  return { toPay, paid, unconfirmed }
}

export function SummaryBar({ bills, patrimonio, footnote, compact = false }: SummaryBarProps) {
  const { toPay, paid, unconfirmed } = summarize(bills)

  const secondary = [
    { label: 'Pago', value: paid, className: 'text-emerald-400' },
    { label: 'Patrimônio', value: patrimonio, className: 'text-slate-100' },
  ]

  return (
    <div className="flex flex-col gap-3">
      <dl className="flex flex-col gap-4">
        {/* O que falta pagar é o número do mês: fica em destaque, como o cartão de saldo do Astryx. */}
        <div className="min-w-0">
          <dt className="text-sm font-medium text-slate-300">A pagar no mês</dt>
          {/* Valor grande quebra de linha: dinheiro cortado no meio seria lido errado. */}
          <dd className={`mt-1 font-display font-bold ${compact ? 'text-2xl' : 'text-4xl'} tracking-tight text-amber-300 tabular-nums [overflow-wrap:anywhere]`}>
            <AnimatedNumber value={toPay} format={formatBRL} />
          </dd>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-slate-700/60 pt-3">
          {secondary.map(({ label, value, className }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className={`mt-0.5 text-base font-semibold tabular-nums [overflow-wrap:anywhere] ${className}`}>
                {value === null ? formatBRL(value) : <AnimatedNumber value={value} format={formatBRL} />}
              </dd>
            </div>
          ))}
        </div>
      </dl>

      {unconfirmed > 0 && (
        <p className="text-xs text-amber-300">Vencido sem pagamento confirmado: {formatBRL(unconfirmed)}</p>
      )}
      {footnote && <p className="text-xs text-slate-400">{footnote}</p>}
    </div>
  )
}
