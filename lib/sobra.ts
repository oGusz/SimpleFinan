import { formatBRL } from '@/lib/format'

export interface SobraInput {
  income: number
  /** Contas recorrentes do mês. */
  fixed: number
  /** Gasto variável previsto para o mês, como o planejamento do salário calcula. */
  variable: number
  surplus: number
  /** Data de hoje no Brasil, AAAA-MM-DD. */
  today: string
}

export interface SobraView {
  tone: 'good' | 'tight' | 'short'
  label: string
  amount: number
  message: string
  /** De 0 a 1: quanto o broto cresce. Com o mês no vermelho, ele murcha. */
  growth: number
  /** Partes da barra, em fração da renda (somam 1). */
  parts: { key: 'fixed' | 'variable' | 'surplus'; label: string; share: number }[]
}

/** Sobra pequena: menos de 10% da renda ainda fecha, mas pede atenção. */
const TIGHT_RATIO = 0.1
/** Com 20% da renda sobrando, o broto está no tamanho máximo. */
const FULL_GROWTH_RATIO = 0.2

const whole = (value: number) => formatBRL(value).replace(/,00$/, '')

export function daysLeftInMonth(today: string) {
  const [year, month, day] = today.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  // Conta o dia de hoje: ainda dá para ajustar o gasto dele.
  return Math.max(1, last - day + 1)
}

export function buildSobraView({ income, fixed, variable, surplus, today }: SobraInput): SobraView {
  const days = daysLeftInMonth(today)
  const daysText = days === 1 ? 'Último dia do mês.' : `Faltam ${days} dias.`
  const short = surplus < 0
  const tight = !short && surplus < income * TIGHT_RATIO

  let message: string
  if (short) {
    // Arredonda para cima: cortar um pouco menos deixaria o mês ainda no vermelho.
    const perDay = Math.ceil(-surplus / days)
    message = `${daysText} Dá para virar: cortando ${whole(perDay)} por dia, o mês fecha no zero.`
  } else if (tight) {
    message = `${daysText} Sobra pouco: segure o dia a dia para o broto não murchar.`
  } else {
    message = `${daysText} Seu broto está crescendo. Mantendo o ritmo, o mês fecha assim.`
  }

  const total = Math.max(fixed + variable + Math.max(0, surplus), income, 1)
  const parts: SobraView['parts'] = [
    { key: 'fixed', label: 'Contas', share: fixed / total },
    { key: 'variable', label: 'Dia a dia', share: variable / total },
  ]
  if (!short) parts.push({ key: 'surplus', label: 'Sobra', share: surplus / total })

  return {
    tone: short ? 'short' : tight ? 'tight' : 'good',
    label: short ? 'Vai faltar no fim do mês' : 'Vai sobrar no fim do mês',
    amount: Math.abs(surplus),
    message,
    growth: short || income <= 0 ? 0 : Math.min(1, surplus / (income * FULL_GROWTH_RATIO)),
    parts: parts.filter((part) => part.share > 0),
  }
}
