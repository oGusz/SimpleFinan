'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import { AlertTriangle, CalendarClock, Info, ShieldCheck, Sparkles, Wallet } from 'lucide-react'

import { BackButton } from '@/components/back-button'
import { Money, RevealButton, SensitiveProvider } from '@/components/salary/sensitive'
import { Button } from '@/components/ui/button'
import { Field, fieldControlClass } from '@/components/ui/field'
import { MoneyInput } from '@/components/ui/money-input'
import { useToast } from '@/components/ui/toast'

import {
  deleteSalaryProfile,
  getSalaryPlan,
  saveSalaryProfile,
  setBillKind,
  setSalaryStrategy,
  type SalaryPlanData,
  type SalaryProfile,
} from '@/app/actions/salary'
import { plural } from '@/lib/format'
import { SALARY_PLAN_KEY } from '@/lib/salary-plan'
import {
  DEFAULT_PAY_FIRST_PERCENT,
  MAX_PAY_FIRST_PERCENT,
  MIN_PAY_FIRST_PERCENT,
  type AlertLevel,
  type ClassifiedBill,
  type SalaryPlan,
  type SpendKind,
  type StrategyId,
  type StrategyResult,
} from '@/lib/salary-plan'

const SKELETON_CLASS = 'animate-pulse rounded-2xl border border-slate-800/80 bg-slate-900/60'
const CARD_CLASS = 'rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4'

const fadeIn = (index = 0) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3, delay: index * 0.05, ease: 'easeOut' as const },
})

export default function SalarioPage() {
  const { data, error, isValidating, mutate } = useSWR<SalaryPlanData>(SALARY_PLAN_KEY, () => getSalaryPlan())

  return (
    <SensitiveProvider>
      <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-28">
        <header className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <BackButton fallbackHref="/" />
            <h1 className="text-lg font-bold tracking-tight text-white">Salário</h1>
          </div>
          {data?.status === 'ready' && <RevealButton />}
        </header>

        {error && !data ? (
          <section role="alert" className="space-y-1 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
            <p className="text-sm text-rose-100">Não foi possível carregar seu planejamento.</p>
            <Button type="button" onClick={() => mutate()} disabled={isValidating} className="mt-2 w-full">
              {isValidating ? 'Tentando...' : 'Tentar novamente'}
            </Button>
          </section>
        ) : !data ? (
          <div className="flex flex-col gap-4" role="status" aria-label="Carregando planejamento">
            <div className={`h-36 ${SKELETON_CLASS}`} />
            <div className={`h-24 ${SKELETON_CLASS}`} />
            <div className={`h-64 ${SKELETON_CLASS}`} />
          </div>
        ) : data.status === 'setup-db' || data.status === 'setup-key' ? (
          <section role="status" className={CARD_CLASS}>
            <p className="text-sm text-slate-300">
              O planejamento de salário ainda não está disponível. Tente de novo mais tarde.
            </p>
          </section>
        ) : data.status === 'empty' ? (
          <motion.div {...fadeIn()} className="flex flex-col gap-4">
            <section className={CARD_CLASS}>
              <div className="flex items-start gap-3">
                <Wallet className="mt-0.5 size-6 shrink-0 text-emerald-400" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 className="font-semibold text-white">Planeje o seu salário</h2>
                  <p className="text-sm text-slate-300">
                    Informe quanto recebe e o app aplica 5 estratégias às suas contas do mês, mostrando onde o
                    dinheiro está apertando.
                  </p>
                </div>
              </div>
              {data.unreadable && (
                <p className="mt-3 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-200">
                  Não foi possível ler o salário salvo antes. Informe de novo para continuar.
                </p>
              )}
            </section>
            <ProfileForm onSaved={() => mutate()} />
          </motion.div>
        ) : (
          <PlanView data={data} onChange={() => mutate()} />
        )}
      </main>
    </SensitiveProvider>
  )
}

function ProfileForm({ profile, onSaved, onCancel }: { profile?: SalaryProfile; onSaved: () => void; onCancel?: () => void }) {
  const { toast } = useToast()
  const [salary, setSalary] = useState<number | null>(profile?.salary ?? null)
  const [extra, setExtra] = useState<number | null>(profile?.extraIncome || null)
  const [payday, setPayday] = useState(profile?.payday ? String(profile.payday) : '')
  const [payFirst, setPayFirst] = useState(String(profile?.payFirstPercent ?? DEFAULT_PAY_FIRST_PERCENT))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!salary) {
      setError('Informe o salário líquido, o valor que cai na conta.')
      return
    }
    setSaving(true)
    setError(null)
    const result = await saveSalaryProfile({
      salary,
      extraIncome: extra ?? 0,
      payday: payday ? Number(payday) : null,
      payFirstPercent: Number(payFirst),
    })
    setSaving(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    toast({ message: 'Salário salvo com proteção.', kind: 'success' })
    onSaved()
  }

  return (
    <form onSubmit={submit} className={`${CARD_CLASS} flex flex-col gap-4`}>
      <Field label="Salário líquido por mês" error={error}>
        {({ id, describedBy, invalid }) => (
          <MoneyInput id={id} aria-describedby={describedBy} aria-invalid={invalid} value={salary} onValueChange={setSalary} />
        )}
      </Field>
      <Field label="Renda extra por mês (opcional)" hint="Freela, aluguel recebido, pensão. Deixe vazio se não tiver.">
        {({ id, describedBy }) => <MoneyInput id={id} aria-describedby={describedBy} value={extra} onValueChange={setExtra} />}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia do pagamento" hint="Opcional">
          {({ id, describedBy }) => (
            <input
              id={id}
              aria-describedby={describedBy}
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={payday}
              onChange={(event) => setPayday(event.target.value.slice(0, 2))}
              className={fieldControlClass}
            />
          )}
        </Field>
        <Field label="Pague-se primeiro" hint={`De ${MIN_PAY_FIRST_PERCENT}% a ${MAX_PAY_FIRST_PERCENT}%`}>
          {({ id, describedBy }) => (
            <select
              id={id}
              aria-describedby={describedBy}
              value={payFirst}
              onChange={(event) => setPayFirst(event.target.value)}
              className={fieldControlClass}
            >
              {[5, 10, 15, 20, 25, 30, 40, 50].map((value) => (
                <option key={value} value={value}>
                  {value}% do salário
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <p className="flex items-start gap-2 text-xs text-slate-400">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden="true" />
        O valor é cifrado antes de ir para o banco e aparece oculto na tela até você pedir para mostrar.
      </p>
      <div className="flex gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} className="flex-1">
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={saving} className="flex-1">
          {saving ? 'Salvando...' : 'Salvar salário'}
        </Button>
      </div>
    </form>
  )
}

function PlanView({ data, onChange }: { data: Extract<SalaryPlanData, { status: 'ready' }>; onChange: () => void }) {
  const { plan, profile, bills } = data
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <ProfileForm
        profile={profile}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChange()
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <motion.div {...fadeIn(0)}>
        <SummaryCard plan={plan} />
      </motion.div>
      {plan.alerts.length > 0 && (
        <motion.section {...fadeIn(1)} className="flex flex-col gap-2" aria-label="Pontos de atenção">
          {plan.alerts.map((alert) => (
            <AlertRow key={alert.id} level={alert.level} title={alert.title} detail={alert.detail} />
          ))}
        </motion.section>
      )}
      <motion.div {...fadeIn(2)}>
        <StrategiesCard plan={plan} onChange={onChange} />
      </motion.div>
      <motion.div {...fadeIn(3)}>
        <BillsCard bills={bills} onChange={onChange} />
      </motion.div>
      <motion.div {...fadeIn(4)}>
        <ManageCard onEdit={() => setEditing(true)} onDeleted={onChange} />
      </motion.div>
    </div>
  )
}

function SummaryCard({ plan }: { plan: SalaryPlan }) {
  const negative = plan.projectedSurplus < 0
  return (
    <section className={`${CARD_CLASS} flex flex-col gap-3`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-slate-400">Renda do mês</span>
        <Money value={plan.income} className="text-lg font-semibold text-white" />
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-slate-400">Contas lançadas</span>
        <Money value={plan.spending.total} className="text-sm text-slate-200" />
      </div>
      <div className="flex items-baseline justify-between gap-3 border-t border-slate-800/80 pt-3">
        <span className="text-sm text-slate-300">Sobra prevista no fim do mês</span>
        <Money
          value={plan.projectedSurplus}
          className={`text-lg font-bold ${negative ? 'text-rose-400' : 'text-emerald-400'}`}
        />
      </div>
      {plan.daysToPayday !== null && plan.dailyBudget !== null && (
        <p className="flex items-start gap-2 rounded-lg bg-slate-800/40 p-3 text-xs text-slate-300">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>
            Faltam {plural(plan.daysToPayday, 'dia', 'dias')} para o salário. Tirando as contas do
            mês, dá para gastar <Money value={plan.dailyBudget} className="font-semibold text-white" /> por dia.
          </span>
        </p>
      )}
    </section>
  )
}

const ALERT_STYLE: Record<AlertLevel, { box: string; icon: typeof Info; iconClass: string }> = {
  danger: { box: 'border-rose-500/30 bg-rose-500/10', icon: AlertTriangle, iconClass: 'text-rose-400' },
  warning: { box: 'border-amber-500/30 bg-amber-500/10', icon: AlertTriangle, iconClass: 'text-amber-400' },
  info: { box: 'border-slate-700 bg-slate-900/40', icon: Info, iconClass: 'text-sky-400' },
}

function AlertRow({ level, title, detail }: { level: AlertLevel; title: string; detail: string }) {
  const { box, icon: Icon, iconClass } = ALERT_STYLE[level]
  return (
    <div role={level === 'danger' ? 'alert' : undefined} className={`flex items-start gap-3 rounded-xl border p-3 ${box}`}>
      <Icon className={`mt-0.5 size-4 shrink-0 ${iconClass}`} aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm font-medium text-white">{title}</p>
        <p className="text-xs text-slate-300">{detail}</p>
      </div>
    </div>
  )
}

function StrategiesCard({ plan, onChange }: { plan: SalaryPlan; onChange: () => void }) {
  const { toast } = useToast()
  const [selected, setSelected] = useState<StrategyId>(plan.active)
  const [saving, setSaving] = useState(false)
  const strategy = plan.strategies.find((item) => item.id === selected) as StrategyResult

  const choose = async () => {
    setSaving(true)
    const result = await setSalaryStrategy(selected)
    setSaving(false)
    if (!result.success) {
      toast({ message: result.error, kind: 'error' })
      return
    }
    toast({ message: `Agora os alertas seguem a ${strategy.name}.`, kind: 'success' })
    onChange()
  }

  return (
    <section className={`${CARD_CLASS} flex flex-col gap-4`}>
      <div>
        <h2 className="font-semibold text-white">Estratégias para o seu salário</h2>
        <p className="text-xs text-slate-400">Compare como cada uma dividiria a sua renda com as contas de agora.</p>
      </div>

      <div role="tablist" aria-label="Estratégias" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {plan.strategies.map((item) => {
          const active = item.id === selected
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelected(item.id)}
              className={`flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-3 text-sm font-medium transition-colors ${
                active ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 text-slate-300'
              }`}
            >
              {item.id === plan.recommended && <Sparkles className="size-3.5" aria-label="Sugerida" />}
              {item.name}
            </button>
          )
        })}
      </div>

      <motion.div key={strategy.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="flex flex-col gap-3">
        <div className="space-y-1">
          <p className="text-sm text-slate-300">{strategy.description}</p>
          <p className={`text-xs font-medium ${strategy.fits ? 'text-emerald-400' : 'text-amber-300'}`}>
            {strategy.id === plan.recommended
              ? 'Sugerida para você: é a que mais guarda entre as que cabem nos seus gastos.'
              : strategy.fits
                ? 'Cabe nos seus gastos de hoje.'
                : 'Seus gastos de hoje passam do limite desta estratégia.'}
          </p>
        </div>

        <ul className="flex flex-col gap-3">
          {strategy.buckets.map((item) => (
            <BucketRow key={item.label} bucket={item} />
          ))}
        </ul>

        {strategy.savingsTarget > 0 && (
          <p className="text-xs text-slate-400">
            Por esta estratégia, você guardaria <Money value={strategy.savingsTarget} className="font-semibold text-slate-200" /> por
            mês.
          </p>
        )}

        {selected !== plan.active ? (
          <Button type="button" onClick={choose} disabled={saving} className="w-full">
            {saving ? 'Salvando...' : `Usar a ${strategy.name}`}
          </Button>
        ) : (
          <p className="text-center text-xs text-slate-400">Os alertas acima seguem esta estratégia.</p>
        )}
      </motion.div>
    </section>
  )
}

function BucketRow({ bucket }: { bucket: StrategyResult['buckets'][number] }) {
  const ratio = bucket.actual === null || bucket.target <= 0 ? null : bucket.actual / bucket.target
  const over = bucket.over > 0
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-slate-200">
          {bucket.label} <span className="text-xs text-slate-400">{bucket.percent}%</span>
        </span>
        <span className="text-right text-xs text-slate-400">
          {bucket.actual !== null && (
            <>
              <Money value={bucket.actual} className={over ? 'text-amber-300' : 'text-slate-200'} /> de{' '}
            </>
          )}
          <Money value={bucket.target} />
        </span>
      </div>
      {ratio !== null && (
        <div className="h-2 overflow-hidden rounded-full bg-slate-800" aria-hidden="true">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${Math.min(100, ratio * 100)}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className={`h-full rounded-full ${over ? 'bg-amber-400' : 'bg-emerald-500'}`}
          />
        </div>
      )}
    </li>
  )
}

const KIND_LABEL: Record<SpendKind, string> = { essential: 'Essencial', lifestyle: 'Estilo de vida' }

function BillsCard({ bills, onChange }: { bills: ClassifiedBill[]; onChange: () => void }) {
  const { toast } = useToast()
  const [pending, setPending] = useState<string | null>(null)
  // Uma linha por série: a recorrente aparece uma vez e a escolha vale para todas as cópias.
  const rows = bills.filter((bill, index) => bills.findIndex((other) => other.titleKey === bill.titleKey) === index)

  const change = async (bill: ClassifiedBill, kind: SpendKind) => {
    if (kind === bill.kind && bill.chosen) return
    setPending(bill.titleKey)
    const result = await setBillKind(bill.title, kind)
    setPending(null)
    if (!result.success) {
      toast({ message: result.error, kind: 'error' })
      return
    }
    onChange()
  }

  return (
    <section className={`${CARD_CLASS} flex flex-col gap-3`}>
      <div>
        <h2 className="font-semibold text-white">Contas do mês</h2>
        <p className="text-xs text-slate-400">
          Diga o que é essencial e o que é estilo de vida. O app dá um palpite, mas você acerta melhor.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-300">Nenhuma conta lançada neste mês. Cadastre as contas para ver as estratégias com dados reais.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-slate-800/80">
          {rows.map((bill) => (
            <li key={bill.titleKey || bill.title} className="flex flex-col gap-2 py-3" aria-busy={pending === bill.titleKey}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-sm text-slate-100">
                  {bill.title}
                  {bill.uncertain && <span className="ml-1.5 text-xs text-amber-300">confirme</span>}
                </span>
                <Money value={bill.amount} className="shrink-0 text-sm text-slate-300" />
              </div>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label={`Tipo de gasto de ${bill.title}`}>
                {(['essential', 'lifestyle'] as const).map((kind) => {
                  const active = bill.kind === kind
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={active}
                      disabled={pending === bill.titleKey}
                      onClick={() => change(bill, kind)}
                      className={`min-h-11 cursor-pointer rounded-lg border text-xs font-medium transition-colors disabled:opacity-60 ${
                        active
                          ? bill.chosen
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                            : 'border-dashed border-emerald-500/60 text-emerald-300'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      {KIND_LABEL[kind]}
                    </button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-slate-500">Borda tracejada é palpite do app. As faturas do Open Finance ainda não entram nesta conta.</p>
    </section>
  )
}

function ManageCard({ onEdit, onDeleted }: { onEdit: () => void; onDeleted: () => void }) {
  const { toast } = useToast()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const remove = async () => {
    setDeleting(true)
    const result = await deleteSalaryProfile()
    setDeleting(false)
    setConfirming(false)
    if (!result.success) {
      toast({ message: result.error, kind: 'error' })
      return
    }
    toast({ message: 'Salário apagado.', kind: 'success' })
    onDeleted()
  }

  return (
    <section className={`${CARD_CLASS} flex flex-col gap-2`}>
      <Button type="button" variant="outline" onClick={onEdit} className="w-full">
        Editar salário
      </Button>
      {confirming ? (
        <div className="flex flex-col gap-2 rounded-lg bg-rose-500/10 p-3">
          <p className="text-sm text-rose-100">Apagar o salário e as classificações das contas? As contas continuam salvas.</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirming(false)} className="flex-1">
              Cancelar
            </Button>
            <Button type="button" variant="destructive" onClick={remove} disabled={deleting} className="flex-1">
              {deleting ? 'Apagando...' : 'Apagar'}
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="min-h-11 cursor-pointer text-sm text-rose-400">
          Apagar salário
        </button>
      )}
    </section>
  )
}
