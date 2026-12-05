// Planejamento do salário: aplica estratégias conhecidas de divisão da renda às contas reais do mês
// e aponta onde o dinheiro está apertando. Tudo aqui é cálculo puro, sem banco e sem rede.
// Os gastos vêm das contas a pagar cadastradas; o que não estiver cadastrado não entra nas contas.

import { normalizeBillTitle } from '@/lib/recurring-bills'

/** Chave do SWR: a tela do salário e o resumo do início dividem o mesmo cache. */
export const SALARY_PLAN_KEY = 'salary-plan'

export type SpendKind = 'essential' | 'lifestyle'

export const STRATEGY_IDS = ['50-30-20', '70-20-10', 'pague-se-primeiro', 'seis-potes', 'base-zero'] as const
export type StrategyId = (typeof STRATEGY_IDS)[number]

export const isStrategyId = (value: unknown): value is StrategyId =>
  typeof value === 'string' && (STRATEGY_IDS as readonly string[]).includes(value)

// No "pague-se primeiro", o app escolhe quanto investir: o maior múltiplo de 5% entre 5% e 20%
// que ainda deixa os gastos previstos cobertos. A pessoa não precisa adivinhar o percentual.
export const MIN_PAY_FIRST_PERCENT = 5
export const MAX_PAY_FIRST_PERCENT = 20

export function suggestPayFirstPercent(income: number, expectedSpending: number) {
  if (income <= 0) return MIN_PAY_FIRST_PERCENT
  const room = Math.floor(((income - expectedSpending) / income) * 20) * 5
  return Math.min(MAX_PAY_FIRST_PERCENT, Math.max(MIN_PAY_FIRST_PERCENT, room))
}

/** Acima disto, as contas fixas engessam o mês: qualquer imprevisto já não cabe. */
export const FIXED_COMMITMENT_LIMIT = 0.5
/** Sobra abaixo desta fatia da renda é considerada apertada. */
const TIGHT_SURPLUS_RATIO = 0.1
/** Uma categoria só conta como "subiu" com alta acima de 20% e de R$ 50: menos que isso é ruído. */
const RISING_RATIO = 0.2
const RISING_MIN_AMOUNT = 50

export interface PlanBill {
  title?: string | null
  amount: number | string
  due_date: string
  category?: string | null
  is_recurring?: boolean | null
  status?: string | null
}

export interface ClassifiedBill {
  title: string
  titleKey: string
  amount: number
  dueDate: string
  category: string
  recurring: boolean
  paid: boolean
  kind: SpendKind
  /** A pessoa escolheu a classificação; sem isso, é palpite do app. */
  chosen: boolean
  /** Palpite fraco: categoria genérica (Cartão, Outros) que pode ser qualquer coisa. */
  uncertain: boolean
  education: boolean
  subscription: boolean
}

// Palavras do título valem mais que a categoria: "Netflix" em "Serviços" é estilo de vida.
const ESSENTIAL_WORDS = [
  'aluguel', 'condominio', 'luz', 'energia', 'agua', 'saneamento', 'gas', 'internet', 'telefone', 'celular',
  'escola', 'faculdade', 'mensalidade escolar', 'creche', 'plano de saude', 'convenio', 'farmacia', 'remedio',
  'mercado', 'supermercado', 'feira', 'financiamento', 'iptu', 'ipva', 'seguro', 'onibus', 'transporte',
  'combustivel', 'gasolina', 'pensao', 'emprestimo', 'consorcio',
]
const LIFESTYLE_WORDS = [
  'netflix', 'spotify', 'disney', 'hbo', 'prime video', 'amazon prime', 'globoplay', 'youtube', 'deezer',
  'apple music', 'icloud', 'paramount', 'crunchyroll', 'ifood', 'rappi', 'delivery', 'restaurante', 'bar',
  'academia', 'smartfit', 'cinema', 'show', 'viagem', 'jogo', 'game', 'xbox', 'playstation', 'steam',
]
const SUBSCRIPTION_WORDS = [
  'netflix', 'spotify', 'disney', 'hbo', 'prime', 'globoplay', 'youtube', 'deezer', 'apple', 'icloud',
  'paramount', 'crunchyroll', 'assinatura', 'academia', 'smartfit', 'xbox', 'playstation', 'game pass', 'chatgpt',
]
const EDUCATION_WORDS = ['escola', 'faculdade', 'curso', 'creche', 'material escolar', 'idioma', 'ingles', 'livro']

const ESSENTIAL_CATEGORIES = new Set([
  'moradia', 'alimentacao', 'mercado', 'saude', 'educacao', 'transporte', 'impostos', 'seguros',
  'obrigacoes legais', 'tarifas bancarias', 'manutencao do veiculo', 'veiculo', 'servicos',
])
const LIFESTYLE_CATEGORIES = new Set([
  'lazer', 'compras', 'viagens', 'apostas', 'servicos digitais', 'livraria', 'doacoes',
])
const SUBSCRIPTION_CATEGORIES = new Set(['servicos', 'servicos digitais'])

const plain = (text: string | null | undefined) =>
  (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Palavra inteira: "bar" não pode casar com "barbearia". */
function hasWord(text: string, words: string[]) {
  return words.some((word) => new RegExp(`(^|[^a-z0-9])${word}($|[^a-z0-9])`).test(text))
}

const toAmount = (value: number | string) => {
  const amount = Number(value)
  return Number.isFinite(amount) && amount > 0 ? amount : 0
}

export function classifyBill(bill: PlanBill, choices: Record<string, SpendKind> = {}): ClassifiedBill {
  const title = (bill.title ?? '').trim() || 'Conta sem nome'
  const titleKey = normalizeBillTitle(bill.title)
  const text = plain(bill.title)
  const category = (bill.category ?? '').trim() || 'Outros'
  const categoryKey = plain(category)

  let kind: SpendKind
  let uncertain = false
  if (hasWord(text, LIFESTYLE_WORDS)) kind = 'lifestyle'
  else if (hasWord(text, ESSENTIAL_WORDS)) kind = 'essential'
  else if (ESSENTIAL_CATEGORIES.has(categoryKey)) kind = 'essential'
  else if (LIFESTYLE_CATEGORIES.has(categoryKey)) kind = 'lifestyle'
  else {
    // Cartão e Outros misturam tudo: na dúvida conta como estilo de vida, que é o que dá para cortar.
    kind = 'lifestyle'
    uncertain = true
  }

  const chosenKind = titleKey ? choices[titleKey] : undefined
  const recurring = Boolean(bill.is_recurring)

  return {
    title,
    titleKey,
    amount: toAmount(bill.amount),
    dueDate: String(bill.due_date).slice(0, 10),
    category,
    recurring,
    paid: String(bill.status ?? '').toLowerCase() === 'paid',
    kind: chosenKind ?? kind,
    chosen: Boolean(chosenKind),
    uncertain: chosenKind ? false : uncertain,
    education: categoryKey === 'educacao' || hasWord(text, EDUCATION_WORDS),
    subscription:
      recurring &&
      (chosenKind ?? kind) === 'lifestyle' &&
      (SUBSCRIPTION_CATEGORIES.has(categoryKey) || hasWord(text, SUBSCRIPTION_WORDS)),
  }
}

export interface SpendingSummary {
  total: number
  essential: number
  lifestyle: number
  education: number
  /** Contas recorrentes: o que já sai todo mês antes de qualquer escolha. */
  fixed: number
  paid: number
  pending: number
  uncertainCount: number
  subscriptions: { total: number; titles: string[] }
  byCategory: { category: string; total: number }[]
}

export function summarizeSpending(bills: ClassifiedBill[]): SpendingSummary {
  const summary: SpendingSummary = {
    total: 0,
    essential: 0,
    lifestyle: 0,
    education: 0,
    fixed: 0,
    paid: 0,
    pending: 0,
    uncertainCount: 0,
    subscriptions: { total: 0, titles: [] },
    byCategory: [],
  }
  const categories = new Map<string, number>()

  for (const bill of bills) {
    summary.total += bill.amount
    summary[bill.kind] += bill.amount
    if (bill.education) summary.education += bill.amount
    if (bill.recurring) summary.fixed += bill.amount
    if (bill.paid) summary.paid += bill.amount
    else summary.pending += bill.amount
    if (bill.uncertain) summary.uncertainCount += 1
    if (bill.subscription) {
      summary.subscriptions.total += bill.amount
      summary.subscriptions.titles.push(bill.title)
    }
    categories.set(bill.category, (categories.get(bill.category) ?? 0) + bill.amount)
  }

  summary.byCategory = [...categories.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total)
  return summary
}

export interface StrategyBucket {
  label: string
  percent: number
  /** Quanto a estratégia reserva para esta faixa. */
  target: number
  /** Gasto real que cai nesta faixa; nulo nas faixas de guardar, que dependem do que sobra. */
  actual: number | null
  over: number
}

export interface StrategyResult {
  id: StrategyId
  name: string
  description: string
  buckets: StrategyBucket[]
  /** Quanto a estratégia manda guardar ou investir no mês. */
  savingsTarget: number
  totalOver: number
  fits: boolean
}

export const STRATEGY_INFO: Record<StrategyId, { name: string; description: string }> = {
  '50-30-20': {
    name: '50/30/20',
    description: 'Metade para o essencial, 30% para o estilo de vida e 20% para guardar.',
  },
  '70-20-10': {
    name: '70/20/10',
    description: 'Até 70% para viver, 20% para investir e 10% para reserva ou quitar dívidas.',
  },
  'pague-se-primeiro': {
    name: 'Pague-se primeiro',
    description: 'No dia do salário, uma parte vai direto para investimento. O resto fica livre para o mês.',
  },
  'seis-potes': {
    name: '6 potes',
    description: '55% necessidades, 10% lazer, 10% educação, 10% investir, 10% longo prazo e 5% doar.',
  },
  'base-zero': {
    name: 'Base zero',
    description: 'Cada real recebe um destino até a sobra chegar a zero: contas, metas e o que restar.',
  },
}

function bucket(label: string, percent: number, income: number, actual: number | null): StrategyBucket {
  const target = (income * percent) / 100
  return { label, percent, target, actual, over: actual === null ? 0 : Math.max(0, actual - target) }
}

function result(id: StrategyId, buckets: StrategyBucket[], savingsTarget: number, description?: string): StrategyResult {
  const totalOver = buckets.reduce((sum, item) => sum + item.over, 0)
  return {
    id,
    ...STRATEGY_INFO[id],
    ...(description ? { description } : {}),
    buckets,
    savingsTarget,
    totalOver,
    fits: totalOver === 0,
  }
}

export function buildStrategies(
  income: number,
  spending: SpendingSummary,
  options: { payFirstPercent: number; goalsMonthly: number },
): StrategyResult[] {
  const payFirst = Math.min(MAX_PAY_FIRST_PERCENT, Math.max(MIN_PAY_FIRST_PERCENT, options.payFirstPercent))
  const needsWithoutEducation = Math.max(0, spending.essential - spending.education)
  // Na base zero, o que não tem destino é a sobra depois das contas e das metas.
  const unassigned = income - spending.total - options.goalsMonthly

  return [
    result(
      '50-30-20',
      [
        bucket('Essenciais', 50, income, spending.essential),
        bucket('Estilo de vida', 30, income, spending.lifestyle),
        bucket('Guardar', 20, income, null),
      ],
      income * 0.2,
    ),
    result(
      '70-20-10',
      [
        bucket('Gastos do mês', 70, income, spending.total),
        bucket('Investir', 20, income, null),
        bucket('Reserva ou dívidas', 10, income, null),
      ],
      income * 0.3,
    ),
    result(
      'pague-se-primeiro',
      [bucket('Investir no dia do salário', payFirst, income, null), bucket('Livre para gastar', 100 - payFirst, income, spending.total)],
      (income * payFirst) / 100,
      `No dia do salário, ${payFirst}% vai direto para investimento. O app calculou esse valor para os seus gastos caberem no resto.`,
    ),
    result(
      'seis-potes',
      [
        bucket('Necessidades', 55, income, needsWithoutEducation),
        bucket('Lazer', 10, income, spending.lifestyle),
        bucket('Educação', 10, income, spending.education),
        bucket('Investir', 10, income, null),
        bucket('Longo prazo', 10, income, null),
        bucket('Doar', 5, income, null),
      ],
      income * 0.25,
    ),
    {
      id: 'base-zero',
      ...STRATEGY_INFO['base-zero'],
      buckets: [
        { label: 'Essenciais', percent: pct(spending.essential, income), target: spending.essential, actual: spending.essential, over: 0 },
        { label: 'Estilo de vida', percent: pct(spending.lifestyle, income), target: spending.lifestyle, actual: spending.lifestyle, over: 0 },
        { label: 'Metas', percent: pct(options.goalsMonthly, income), target: options.goalsMonthly, actual: null, over: 0 },
        { label: 'Sem destino', percent: pct(Math.max(0, unassigned), income), target: Math.max(0, unassigned), actual: null, over: 0 },
      ],
      savingsTarget: options.goalsMonthly,
      totalOver: Math.max(0, -unassigned),
      fits: unassigned >= 0,
    },
  ]
}

const pct = (value: number, total: number) => (total > 0 ? Math.round((value / total) * 100) : 0)

/**
 * A estratégia sugerida é a que guarda mais entre as que cabem nos gastos de hoje. Se nenhuma cabe,
 * é a que passa menos do limite. A base zero fica de fora: ela é um método, não uma divisão.
 */
export function recommendStrategy(strategies: StrategyResult[]): StrategyId {
  const candidates = strategies.filter((item) => item.id !== 'base-zero')
  const fitting = candidates.filter((item) => item.fits)
  if (fitting.length > 0) {
    return fitting.reduce((best, item) => (item.savingsTarget > best.savingsTarget ? item : best)).id
  }
  return candidates.reduce((best, item) => (item.totalOver < best.totalOver ? item : best)).id
}

export type AlertLevel = 'danger' | 'warning' | 'info'

export interface SalaryAlert {
  id: string
  level: AlertLevel
  title: string
  detail: string
}

export interface HistoryMonth {
  bills: ClassifiedBill[]
}

/** Média mensal dos meses anteriores: gasto que não é recorrente e total por categoria. */
export function averageHistory(months: HistoryMonth[]) {
  const withBills = months.filter((month) => month.bills.length > 0)
  const count = withBills.length
  const categories = new Map<string, number>()
  let variable = 0
  for (const month of withBills) {
    for (const bill of month.bills) {
      if (!bill.recurring) variable += bill.amount
      categories.set(bill.category, (categories.get(bill.category) ?? 0) + bill.amount)
    }
  }
  return {
    months: count,
    variable: count > 0 ? variable / count : 0,
    byCategory: new Map([...categories.entries()].map(([category, total]) => [category, total / count])),
  }
}

/** Dias até o próximo pagamento, contando hoje. No dia do pagamento, conta até o do mês seguinte. */
export function daysUntilPayday(today: string, payday: number) {
  const [year, month, day] = today.split('-').map(Number)
  const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
  const thisMonth = Math.min(payday, lastDay(year, month))
  if (day < thisMonth) return thisMonth - day
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1
  const next = Date.UTC(nextYear, nextMonth - 1, Math.min(payday, lastDay(nextYear, nextMonth)))
  return Math.round((next - Date.UTC(year, month - 1, day)) / 86_400_000)
}

export interface SalaryPlanInput {
  salary: number
  extraIncome: number
  payday: number | null
  strategy: StrategyId | null
  goalsMonthly: number
  bills: ClassifiedBill[]
  history: HistoryMonth[]
  today: string
}

export interface SalaryPlan {
  income: number
  spending: SpendingSummary
  strategies: StrategyResult[]
  recommended: StrategyId
  active: StrategyId
  /** Previsão de quanto sobra no fim do mês, contando o gasto variável que costuma aparecer. */
  projectedSurplus: number
  expectedVariable: number
  payFirstPercent: number
  fixedRatio: number
  daysToPayday: number | null
  /** Quanto dá para gastar por dia até o próximo salário, sem contar as contas ainda não pagas. */
  dailyBudget: number | null
  alerts: SalaryAlert[]
}

export function buildSalaryPlan(input: SalaryPlanInput): SalaryPlan {
  const income = Math.max(0, input.salary) + Math.max(0, input.extraIncome)
  const spending = summarizeSpending(input.bills)
  const history = averageHistory(input.history)
  // O gasto variável do mês ainda pode crescer: vale o maior entre o lançado e a média dos meses anteriores.
  const variableSoFar = spending.total - spending.fixed
  const expectedVariable = Math.max(variableSoFar, history.variable)
  const expectedSpending = spending.fixed + expectedVariable

  const payFirstPercent = suggestPayFirstPercent(income, expectedSpending)
  const strategies = buildStrategies(income, spending, { payFirstPercent, goalsMonthly: input.goalsMonthly })
  const recommended = recommendStrategy(strategies)
  const active = input.strategy ?? recommended
  const activeResult = strategies.find((item) => item.id === active) as StrategyResult
  const projectedSurplus = income - expectedSpending
  const fixedRatio = income > 0 ? spending.fixed / income : 0

  const daysToPayday = input.payday ? daysUntilPayday(input.today, input.payday) : null
  const available = income - spending.total
  const dailyBudget = daysToPayday ? Math.max(0, available) / daysToPayday : null

  const alerts: SalaryAlert[] = []
  const money = (value: number) =>
    value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

  if (income > 0 && projectedSurplus < 0) {
    alerts.push({
      id: 'forecast-negative',
      level: 'danger',
      title: `Pelo ritmo atual, vai faltar ${money(-projectedSurplus)} no fim do mês`,
      detail:
        history.months > 0
          ? `Conta com as contas lançadas e com o gasto variável médio dos últimos ${history.months} ${history.months === 1 ? 'mês' : 'meses'}.`
          : 'Conta só com as contas lançadas neste mês.',
    })
  } else if (income > 0 && projectedSurplus < income * TIGHT_SURPLUS_RATIO) {
    alerts.push({
      id: 'forecast-tight',
      level: 'warning',
      title: `A sobra prevista é de só ${money(projectedSurplus)}`,
      detail: 'Menos de 10% do salário: um imprevisto já deixa o mês no vermelho.',
    })
  }

  if (income > 0 && fixedRatio > FIXED_COMMITMENT_LIMIT) {
    alerts.push({
      id: 'fixed-commitment',
      level: 'warning',
      title: `Suas contas fixas levam ${Math.round(fixedRatio * 100)}% do salário`,
      detail: 'O recomendado é até 50%. Renegociar ou cortar uma conta fixa vale para todos os meses seguintes.',
    })
  }

  for (const item of activeResult.buckets) {
    if (item.over <= 0) continue
    alerts.push({
      id: `over-${item.label}`,
      level: 'warning',
      title: `${item.label} passou ${money(item.over)} do limite da ${activeResult.name}`,
      detail: `O limite é ${item.percent}% da renda, ${money(item.target)}. Você está em ${money(item.actual ?? 0)}.`,
    })
  }

  if (history.months > 0) {
    const current = new Map(spending.byCategory.map((item) => [item.category, item.total]))
    const rising = [...current.entries()]
      .map(([category, total]) => ({ category, total, average: history.byCategory.get(category) ?? 0 }))
      .filter((item) => item.average > 0 && item.total - item.average > RISING_MIN_AMOUNT && item.total > item.average * (1 + RISING_RATIO))
      .sort((a, b) => b.total - b.average - (a.total - a.average))
    for (const item of rising.slice(0, 3)) {
      alerts.push({
        id: `rising-${item.category}`,
        level: 'warning',
        title: `${item.category} subiu ${Math.round((item.total / item.average - 1) * 100)}% neste mês`,
        detail: `Você está em ${money(item.total)}, contra a média de ${money(item.average)} dos meses anteriores.`,
      })
    }
  }

  if (spending.subscriptions.total > 0) {
    const count = spending.subscriptions.titles.length
    alerts.push({
      id: 'subscriptions',
      level: 'info',
      title: `${count} ${count === 1 ? 'assinatura soma' : 'assinaturas somam'} ${money(spending.subscriptions.total)} por mês`,
      detail: `${spending.subscriptions.titles.join(', ')}. Em um ano, são ${money(spending.subscriptions.total * 12)}.`,
    })
  }

  if (spending.uncertainCount > 0) {
    alerts.push({
      id: 'uncertain',
      level: 'info',
      title: `${spending.uncertainCount} ${spending.uncertainCount === 1 ? 'conta não diz' : 'contas não dizem'} se o gasto é essencial`,
      detail: 'Marque cada uma como essencial ou estilo de vida para as estratégias acertarem a divisão.',
    })
  }

  return {
    income,
    spending,
    strategies,
    recommended,
    active,
    projectedSurplus,
    expectedVariable,
    payFirstPercent,
    fixedRatio,
    daysToPayday,
    dailyBudget,
    alerts,
  }
}
