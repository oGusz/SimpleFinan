'use client'

import { useId, useMemo, useState, type FormEvent, type CSSProperties } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Coins,
  Landmark,
  Plane,
  Plus,
  Shield,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react'
import { addFundsToGoal, deleteGoal, getGoals, updateGoalStyle, type Goal } from '@/app/actions/finance'
import { GoalStylePicker } from '@/components/goals/GoalStylePicker'
import { GoalTree } from '@/components/goals/GoalTree'
import { SkeletonCards } from '@/components/page-skeleton'
import { useQuickAdd } from '@/components/quick-add-provider'
import { WhereToSaveModal } from '@/components/goals/WhereToSaveModal'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Field } from '@/components/ui/field'
import { ConfirmDialog, Modal } from '@/components/ui/modal'
import { MoneyInput } from '@/components/ui/money-input'
import { AnimatedNumber, CelebrationBurst, SPRING } from '@/components/ui/motion'
import { PageHeader } from '@/components/ui/page-header'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useToast } from '@/components/ui/toast'
import { todayInBrazil } from '@/lib/finance-insights'
import { formatBRL, formatBRLCompact, formatPercent, plural } from '@/lib/format'
import { GOAL_CATEGORIES, isIncomeGoal, normalizeGoalCategory } from '@/lib/goal-categories'
import { GOAL_COLORS, GOAL_ICONS, goalStyleOf, TREE_STAGES, treeStageOf, type GoalColorKey, type GoalIconKey } from '@/lib/goal-style'
import { usePortfolio } from '@/context/PortfolioContext'
import { monthlyIncome } from '@/lib/contribution-plan'
import { refreshGamification } from '@/components/gamification-data'

const SAVE_FAILED = 'Não foi possível salvar. Verifique a conexão e tente de novo.'
const DELETE_FAILED = 'Não foi possível excluir a meta. Verifique a conexão e tente de novo.'

const QUICK_AMOUNTS = [50, 100, 200, 500]

type FilterTab = 'all' | 'active' | 'completed'

/** Na meta de renda passiva, o "alcançado" é a renda mensal média da carteira. */
function amountsOf(goal: Goal, passiveIncome = 0) {
  const current = isIncomeGoal(goal.category) ? passiveIncome : Number(goal.current_amount || 0)
  const target = Number(goal.target_amount || 0)
  return { current, target, isDone: target > 0 && current >= target }
}

// Arredonda para baixo: 99,6% não pode aparecer como 100% com a meta ainda em aberto.
function displayPercent(current: number, target: number, digits: number) {
  if (target <= 0) return 0
  const factor = 10 ** digits
  return Math.min(100, Math.floor((current / target) * 100 * factor) / factor)
}

function dayNumber(isoDate: string) {
  const [year, month, day] = isoDate.split('-').map(Number)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

// Ritmo mensal necessário para chegar ao alvo dentro do prazo.
function calculatePace(goal: Goal, today: string) {
  const { current, target, isDone } = amountsOf(goal)
  if (isDone || !goal.deadline) return null

  const daysLeft = dayNumber(goal.deadline.slice(0, 10)) - dayNumber(today)
  if (daysLeft < 0) return { expired: true as const }

  const monthsLeft = Math.max(1, daysLeft / 30.4)
  return {
    expired: false as const,
    daysLeft,
    monthlyNeeded: Math.ceil((target - current) / monthsLeft),
  }
}

/** Aporte que já aparece no card: o ritmo para o prazo ou o aporte previsto. */
function suggestedMonthly(goal: Goal, today: string) {
  const pace = calculatePace(goal, today)
  if (pace && !pace.expired && pace.monthlyNeeded > 0) return pace.monthlyNeeded
  const contribution = Number(goal.monthly_contribution || 0)
  return contribution > 0 ? contribution : null
}

export default function MetasPage() {
  // Ao voltar para esta tela, o cache aparece na hora e os dados atualizam em segundo plano.
  const { data: goals, error, isValidating, mutate: loadGoals } = useSWR('goals', () => getGoals())
  const { open: openQuickAdd } = useQuickAdd()
  const { toast } = useToast()
  const { assets } = usePortfolio()
  const passiveIncome = useMemo(() => monthlyIncome(assets), [assets])

  const [filterTab, setFilterTab] = useState<FilterTab>('all')

  const [fundsTarget, setFundsTarget] = useState<Goal | null>(null)
  const [styleTarget, setStyleTarget] = useState<Goal | null>(null)
  const [fundsOpen, setFundsOpen] = useState(false)
  const [saveTarget, setSaveTarget] = useState<Goal | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Meta que acabou de chegar a 100% e o disparo da comemoração no card dela.
  const [celebration, setCelebration] = useState<{ goalId: string; key: number } | null>(null)

  const metrics = useMemo(() => {
    const list = goals ?? []
    let totalTarget = 0
    let totalCurrent = 0
    let totalCounted = 0
    let remainingToSave = 0
    let completedCount = 0
    for (const goal of list) {
      const { current, target, isDone } = amountsOf(goal, passiveIncome)
      if (isDone) completedCount += 1
      // Renda por mês não soma com dinheiro guardado.
      if (isIncomeGoal(goal.category)) continue
      totalTarget += target
      totalCurrent += current
      // O excedente de uma meta não pode contar como progresso de outra.
      totalCounted += Math.min(current, target)
      remainingToSave += Math.max(0, target - current)
    }
    return {
      totalCurrent,
      remainingToSave,
      completedCount,
      overallProgress: displayPercent(totalCounted, totalTarget, 1),
    }
  }, [goals, passiveIncome])

  const filteredGoals = useMemo(() => {
    return (goals ?? []).filter((goal) => {
      const { isDone } = amountsOf(goal, passiveIncome)
      if (filterTab === 'active') return !isDone
      if (filterTab === 'completed') return isDone
      return true
    })
  }, [goals, filterTab, passiveIncome])

  const goalCount = goals?.length ?? 0
  const today = todayInBrazil()

  const requestDelete = (goal: Goal) => {
    setDeleteTarget(goal)
    setDeleteError(null)
    setDeleteOpen(true)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError(null)
    try {
      const result = await deleteGoal(deleteTarget.id)
      if (!result.success) {
        setDeleteError(result.error)
        return
      }
      setDeleteOpen(false)
      toast({ message: 'Meta excluída.', kind: 'success' })
      void loadGoals()
    } catch {
      setDeleteError(DELETE_FAILED)
    } finally {
      setDeleting(false)
    }
  }

  // O card muda na hora; se o servidor recusar, o valor anterior volta e o aviso aparece.
  const saveStyle = async (goal: Goal, style: { icon: GoalIconKey; color: GoalColorKey }) => {
    setStyleTarget(null)
    const apply = (list: Goal[] | undefined) =>
      (list ?? []).map((item) => (item.id === goal.id ? { ...item, ...style } : item))
    try {
      await loadGoals(
        async (current) => {
          const result = await updateGoalStyle(goal.id, style)
          if (!result.success) throw new Error(result.error)
          return apply(current)
        },
        { optimisticData: apply, rollbackOnError: true, populateCache: true, revalidate: false },
      )
      toast({ message: 'Meta com cara nova 🌱', kind: 'success' })
    } catch (failure) {
      const message = failure instanceof Error && failure.message ? failure.message : SAVE_FAILED
      toast({ message, kind: 'error' })
    }
  }

  const moveFunds = async (goal: Goal, delta: number) => {
    const before = amountsOf(goal)
    const nextAmount = before.current + delta
    const reachesTarget = !before.isDone && before.target > 0 && nextAmount >= before.target

    const apply = (list: Goal[] | undefined) =>
      (list ?? []).map((item) => (item.id === goal.id ? { ...item, current_amount: nextAmount } : item))

    if (reachesTarget) setCelebration({ goalId: goal.id, key: Date.now() })

    try {
      await loadGoals(
        async (current) => {
          const result = await addFundsToGoal(goal.id, delta)
          if (!result.success) throw new Error(result.error)
          return apply(current)
        },
        { optimisticData: apply, rollbackOnError: true, populateCache: true, revalidate: true },
      )
      toast({
        message: reachesTarget
          ? `Meta conquistada! ${goal.title} virou árvore 🌳`
          : delta > 0
            ? 'Guardado! Sua meta cresceu 🌱'
            : 'Valor retirado da meta.',
        kind: 'success',
      })
      if (delta > 0) refreshGamification()
    } catch (failure) {
      if (reachesTarget) setCelebration(null)
      const message = failure instanceof Error && failure.message ? failure.message : SAVE_FAILED
      toast({ message, kind: 'error' })
    }
  }

  const tabs = [
    { id: 'all' as const, label: 'Todas', count: goalCount },
    { id: 'active' as const, label: 'Em curso', count: goalCount - metrics.completedCount },
    { id: 'completed' as const, label: 'Feitas', count: metrics.completedCount },
  ]

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-28 md:max-w-3xl">
      <PageHeader
        icon={Target}
        title="Metas"
        subtitle={goalCount > 0 ? plural(goalCount, 'objetivo', 'objetivos') : undefined}
        action={
          // Sem metas, a ação fica só no estado vazio, para não haver dois botões iguais.
          goalCount > 0 && (
            <button
              type="button"
              onClick={() => openQuickAdd('goal')}
              className="press flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-emerald-500 px-4 text-sm font-bold text-on-accent shadow-sm shadow-emerald-950/40"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              Nova Meta
            </button>
          )
        }
      />

      {goals === undefined ? (
        error ? (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-center">
            <p role="alert" className="text-sm text-rose-200">
              Não foi possível carregar.
            </p>
            <Button variant="secondary" disabled={isValidating} aria-busy={isValidating} onClick={() => void loadGoals()}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <SkeletonCards />
        )
      ) : goals.length === 0 ? (
        <motion.div
          className="flex flex-col gap-3"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <EmptyState
            icon={Target}
            title="Qual é seu próximo objetivo?"
            description="Defina um valor, escolha um prazo se quiser e acompanhe quanto já guardou."
            actionLabel="Criar meta"
            onAction={() => openQuickAdd('goal')}
          />
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="text-sm text-slate-400">Ou comece por:</span>
            <button
              type="button"
              onClick={() => openQuickAdd('goal', { category: 'emergency' })}
              aria-label="Criar meta de reserva"
              className="press flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-slate-700 px-4 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              <Shield className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Reserva
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd('goal', { category: 'travel' })}
              aria-label="Criar meta de viagem"
              className="press flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-slate-700 px-4 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              <Plane className="h-4 w-4 text-sky-400" aria-hidden="true" />
              Viagem
            </button>
          </div>
        </motion.div>
      ) : (
        <>
          {/* Falhou só a atualização: o último valor conhecido continua à vista, com o aviso. */}
          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2">
              <p role="alert" className="min-w-0 flex-1 basis-40 text-sm text-amber-200">
                Mostrando dados salvos; não foi possível atualizar.
              </p>
              <Button variant="secondary" disabled={isValidating} aria-busy={isValidating} onClick={() => void loadGoals()}>
                Tentar novamente
              </Button>
            </div>
          )}

          <motion.section
            aria-label="Resumo das metas"
            className="surface flex flex-col gap-3 p-4"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 font-medium text-slate-400">
                Progresso geral
                <span className="text-slate-500"> · </span>
                <span className="text-emerald-400">
                  {metrics.completedCount} de {goals.length} {goals.length === 1 ? 'concluída' : 'concluídas'}
                </span>
              </span>
              <AnimatedNumber
                value={metrics.overallProgress}
                format={(value) => formatPercent(Math.round(value * 10) / 10)}
                className="shrink-0 font-mono text-sm font-bold text-emerald-400"
              />
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400"
                initial={{ width: 0 }}
                animate={{ width: `${metrics.overallProgress}%` }}
                transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </div>

            {/* Duas colunas: em três, um valor de cinco dígitos quebrava no meio dos centavos. */}
            <div className="grid grid-cols-2 gap-2 border-t border-slate-800/70 pt-2">
              <div className="min-w-0">
                <span className="block text-xs text-slate-400">Guardado</span>
                <AnimatedNumber
                  value={metrics.totalCurrent}
                  format={formatBRL}
                  className="font-mono text-base font-bold [overflow-wrap:anywhere] text-white"
                />
              </div>
              <div className="min-w-0 text-right">
                <span className="block text-xs text-slate-400">Falta</span>
                <AnimatedNumber
                  value={metrics.remainingToSave}
                  format={formatBRL}
                  className="font-mono text-base font-semibold [overflow-wrap:anywhere] text-slate-300"
                />
              </div>
            </div>
          </motion.section>

          <SegmentedControl label="Filtrar metas" options={tabs} value={filterTab} onChange={setFilterTab} />

          {filteredGoals.length === 0 ? (
            filterTab === 'completed' ? (
              <EmptyState
                icon={CheckCircle2}
                title="A primeira árvore ainda está crescendo"
                description="Quando uma meta chegar ao valor alvo, ela aparece aqui para comemorar."
              />
            ) : (
              <EmptyState
                icon={Sparkles}
                title="Todas as metas concluídas 🎉"
                description="Que tal plantar a próxima?"
              />
            )
          ) : (
            // Uma coluna no celular; a partir do tablet, duas.
            <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
              <AnimatePresence>
                {filteredGoals.map((goal, index) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    index={index}
                    today={today}
                    passiveIncome={passiveIncome}
                    celebrateKey={celebration?.goalId === goal.id ? celebration.key : 0}
                    onDelete={() => requestDelete(goal)}
                    onCustomize={() => setStyleTarget(goal)}
                    onMove={() => {
                      setFundsTarget(goal)
                      setFundsOpen(true)
                    }}
                    onWhereToSave={() => {
                      setSaveTarget(goal)
                      setSaveOpen(true)
                    }}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </>
      )}

      {saveTarget && (
        <WhereToSaveModal
          key={saveTarget.id}
          goal={saveTarget}
          today={today}
          suggestedMonthly={suggestedMonthly(saveTarget, today)}
          open={saveOpen}
          onOpenChange={setSaveOpen}
          onClosed={() => setSaveTarget(null)}
        />
      )}

      {styleTarget && (
        <GoalStyleModal
          key={styleTarget.id}
          goal={styleTarget}
          onClose={() => setStyleTarget(null)}
          onSave={(style) => void saveStyle(styleTarget, style)}
        />
      )}

      {fundsTarget && (
        <FundsGoalModal
          key={fundsTarget.id}
          goal={fundsTarget}
          open={fundsOpen}
          onOpenChange={setFundsOpen}
          onClosed={() => setFundsTarget(null)}
          onSubmit={(delta) => void moveFunds(fundsTarget, delta)}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Excluir ${deleteTarget?.title ?? 'meta'}?`}
        description="A meta e o valor registrado nela serão removidos. Seu dinheiro real não é afetado."
        confirmLabel="Excluir meta"
        destructive
        loading={deleting}
        error={deleteError}
        onConfirm={handleDelete}
      />
    </main>
  )
}

function GoalCard({
  goal,
  index,
  today,
  passiveIncome,
  celebrateKey,
  onDelete,
  onCustomize,
  onMove,
  onWhereToSave,
}: {
  goal: Goal
  index: number
  today: string
  passiveIncome: number
  celebrateKey: number
  onDelete: () => void
  onCustomize: () => void
  onMove: () => void
  onWhereToSave: () => void
}) {
  const income = isIncomeGoal(goal.category)
  const { current, target, isDone } = amountsOf(goal, passiveIncome)
  const percent = isDone ? 100 : displayPercent(current, target, 0)
  const categoryId = normalizeGoalCategory(goal.category)
  const category = GOAL_CATEGORIES.find((item) => item.id === categoryId) ?? GOAL_CATEGORIES[5]
  const style = goalStyleOf(goal)
  const StyleIcon = style.Icon
  const stage = TREE_STAGES[treeStageOf(percent)].label
  // Renda passiva não tem ritmo em reais: quem chega lá é a carteira.
  const pace = income ? null : calculatePace(goal, today)
  const contribution = Number(goal.monthly_contribution || 0)

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{
        ...SPRING,
        opacity: { duration: 0.25, delay: Math.min(index, 8) * 0.04 },
        y: { ...SPRING, delay: Math.min(index, 8) * 0.04 },
      }}
      className="relative flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/80 p-4 shadow-sm"
      // A cor da meta tinge a borda e o fundo de leve; concluída, fica mais forte.
      style={{
        borderColor: `${style.hex}${isDone ? '66' : '33'}`,
        backgroundImage: `linear-gradient(to bottom, ${style.hex}${isDone ? '1F' : '0D'}, transparent 70%)`,
      }}
    >
      <CelebrationBurst trigger={celebrateKey} />

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onCustomize}
            aria-label={`Personalizar ${goal.title}`}
            className="relative flex size-16 shrink-0 cursor-pointer items-center justify-center rounded-2xl transition-transform active:scale-95"
            style={{ backgroundColor: `${style.hex}1A` }}
          >
            <GoalTree percent={percent} color={style.hex} className="size-14" />
            <span
              className="absolute -right-1.5 -bottom-1.5 flex size-7 items-center justify-center rounded-full border-2 border-slate-950"
              style={{ backgroundColor: style.hex }}
            >
              <StyleIcon className="size-3.5 text-on-accent" aria-hidden="true" />
            </span>
          </button>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <h2 className="min-w-0 text-sm font-bold break-words text-white">{goal.title}</h2>
              <AnimatePresence>
                {isDone && (
                  <motion.span
                    initial={{ scale: 0, rotate: -45 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                    className="flex shrink-0"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            {/* Meta chamada pelo próprio nome da categoria não repete a mesma palavra embaixo. */}
            <span className="block text-xs text-slate-400">
              <span className="goal-ink font-semibold" style={{ '--goal': style.hex } as CSSProperties}>
                {stage}
              </span>
              {category.label.toLowerCase() !== goal.title.trim().toLowerCase() && <> · {category.label}</>}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            className="goal-ink rounded-full border px-2 py-0.5 font-mono text-xs font-bold"
            style={{ '--goal': style.hex, borderColor: `${style.hex}33`, backgroundColor: `${style.hex}1A` } as CSSProperties}
          >
            <AnimatedNumber value={percent} format={(value) => formatPercent(Math.round(value), { digits: 0 })} />
          </span>
          <button
            type="button"
            onClick={onDelete}
            className="-mr-2 flex size-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-all hover:text-rose-400 active:scale-90 active:bg-rose-500/10"
            aria-label={`Excluir meta ${goal.title}`}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900">
        <motion.div
          className="h-full rounded-full"
          style={{
            backgroundColor: style.hex,
            boxShadow: isDone ? `0 0 8px ${style.hex}80` : undefined,
          }}
          initial={{ width: 0 }}
          animate={{ width: `${percent}%` }}
          transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1], delay: Math.min(index, 8) * 0.04 + 0.1 }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
        <div className="min-w-0">
          <span className="block text-xs text-slate-400">{income ? 'Renda atual por mês' : 'Alcançado'}</span>
          <AnimatedNumber value={current} format={formatBRL} className="font-mono font-bold break-words text-white" />
        </div>
        <div className="min-w-0 text-right">
          <span className="block text-xs text-slate-400">{income ? 'Alvo por mês' : 'Alvo'}</span>
          <span className="font-mono font-semibold break-words text-slate-300">{formatBRL(target)}</span>
        </div>
      </div>

      {/* Sem truncar: em 320 px o ritmo quebra a linha e, se precisar, o botão desce. */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-900 pt-2 text-xs">
        <div className="min-w-0 flex-1 basis-32 text-slate-400">
          {isDone ? (
            <span className="goal-ink flex items-center gap-1 font-medium" style={{ '--goal': style.hex } as CSSProperties}>
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Meta conquistada! Virou árvore.
            </span>
          ) : pace?.expired ? (
            <span className="flex items-center gap-1 text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Prazo encerrado
            </span>
          ) : pace ? (
            <span className="flex items-start gap-1">
              <Clock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <strong className="block font-mono break-words text-slate-200">~{formatBRL(pace.monthlyNeeded)}/mês</strong>
                {pace.daysLeft === 0 ? 'O prazo termina hoje' : plural(pace.daysLeft, 'dia restante', 'dias restantes')}
              </span>
            </span>
          ) : income ? (
            <Link href="/carteira#plano-aporte" className="font-medium text-emerald-400 underline-offset-2 hover:underline">
              Ver quando chega no Plano de aporte
            </Link>
          ) : contribution > 0 ? (
            <span>Aporte previsto: {formatBRL(contribution)}/mês</span>
          ) : (
            <span>Sem prazo definido</span>
          )}
        </div>

        {!isDone && !income && (
          <button
            type="button"
            onClick={onWhereToSave}
            aria-label={`Onde guardar ${goal.title}`}
            className="press flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-semibold text-slate-200 active:border-emerald-500/50"
          >
            <Landmark className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            Onde guardar
          </button>
        )}
        {!income && (
          <button
            type="button"
            onClick={onMove}
            aria-label={`Movimentar ${goal.title}`}
            className="press flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-semibold text-slate-200 active:border-emerald-500/50"
          >
            <Coins className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            Movimentar
          </button>
        )}
      </div>
    </motion.article>
  )
}

function FundsGoalModal({
  goal,
  open,
  onOpenChange,
  onClosed,
  onSubmit,
}: {
  goal: Goal
  open: boolean
  onOpenChange: (open: boolean) => void
  onClosed: () => void
  /** Recebe o valor com sinal: positivo adiciona, negativo retira. */
  onSubmit: (delta: number) => void
}) {
  const formId = useId()

  const [amount, setAmount] = useState<number | null>(null)
  const [mode, setMode] = useState<'add' | 'withdraw'>('add')
  const [formError, setFormError] = useState<string | null>(null)

  const saved = Number(goal.current_amount || 0)

  const changeAmount = (value: number | null) => {
    setAmount(value)
    setFormError(null)
  }

  // A resposta do servidor não prende a tela: o card muda na hora e, se falhar, volta com um aviso.
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (amount == null || amount <= 0) return
    if (mode === 'withdraw' && amount > saved) {
      setFormError('O resgate é maior que o valor guardado na meta.')
      return
    }
    onOpenChange(false)
    onSubmit(mode === 'add' ? amount : -amount)
  }

  const modes = [
    { id: 'add' as const, label: 'Adicionar', icon: ArrowDownLeft, activeClass: 'bg-emerald-500 font-bold text-on-accent shadow-sm' },
    { id: 'withdraw' as const, label: 'Retirar', icon: ArrowUpRight, activeClass: 'bg-rose-700 font-bold text-white shadow-sm' },
  ]

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onClosed={onClosed}
      title={`Movimentar ${goal.title}`}
      description={`Guardado até agora: ${formatBRL(saved)}`}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={amount == null}
            className={`flex-1 ${mode === 'withdraw' ? 'bg-rose-700 text-white hover:bg-rose-600' : ''}`}
          >
            {mode === 'add' ? 'Adicionar' : 'Retirar'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div
          role="group"
          aria-label="Tipo de movimentação"
          className="grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950 p-1 text-sm font-semibold"
        >
          {modes.map(({ id, label, icon: Icon, activeClass }) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => {
                setMode(id)
                setFormError(null)
              }}
              className={`flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg transition-all disabled:opacity-60 ${
                mode === id ? activeClass : 'text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <Field label={mode === 'add' ? 'Valor a adicionar' : 'Valor a retirar'}>
          {({ id, describedBy }) => (
            <MoneyInput
              id={id}
              value={amount}
              aria-describedby={describedBy}
              onValueChange={changeAmount}
            />
          )}
        </Field>

        {/* Os atalhos só preenchem o campo: um toque por engano não pode alterar o valor guardado. */}
        <div role="group" aria-label="Valores sugeridos" className="grid grid-cols-4 gap-1.5">
          {QUICK_AMOUNTS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={amount === value}
              onClick={() => changeAmount(value)}
              className={`h-11 cursor-pointer rounded-lg border text-xs font-bold transition-transform active:scale-95 disabled:opacity-60 ${
                amount === value
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-800 bg-slate-950 text-slate-300'
              }`}
            >
              {formatBRLCompact(value)}
            </button>
          ))}
        </div>

        {formError && (
          <p role="alert" className="text-sm text-rose-400">
            {formError}
          </p>
        )}
      </form>
    </Modal>
  )
}

function GoalStyleModal({
  goal,
  onClose,
  onSave,
}: {
  goal: Goal
  onClose: () => void
  onSave: (style: { icon: GoalIconKey; color: GoalColorKey }) => void
}) {
  const initial = goalStyleOf(goal)
  const [open, setOpen] = useState(true)
  const [style, setStyle] = useState<{ icon: GoalIconKey; color: GoalColorKey }>({ icon: initial.icon, color: initial.color })
  const hex = GOAL_COLORS[style.color].hex
  const Icon = GOAL_ICONS[style.icon]
  const target = Number(goal.target_amount || 0)
  const percent = target > 0 ? Math.min(100, (Number(goal.current_amount || 0) / target) * 100) : 0

  // Salvar ou cancelar só fecha; quem chama desmonta depois da animação de saída.
  const [saving, setSaving] = useState(false)

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      onClosed={() => (saving ? onSave(style) : onClose())}
      title={`Personalizar ${goal.title}`}
      footer={
        <>
          <Button variant="secondary" className="flex-1" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              setSaving(true)
              setOpen(false)
            }}
          >
            Salvar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-center">
          <span className="relative flex size-28 items-center justify-center rounded-3xl" style={{ backgroundColor: `${hex}1A` }}>
            <GoalTree percent={percent} color={hex} className="size-24" />
            <span
              className="absolute -right-2 -bottom-2 flex size-10 items-center justify-center rounded-full border-4 border-slate-900"
              style={{ backgroundColor: hex }}
            >
              <Icon className="size-4.5 text-on-accent" aria-hidden="true" />
            </span>
          </span>
        </div>
        <GoalStylePicker icon={style.icon} color={style.color} onChange={setStyle} />
      </div>
    </Modal>
  )
}
