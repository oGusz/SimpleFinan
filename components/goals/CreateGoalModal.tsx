'use client'

import { useId, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { createGoal } from '@/app/actions/finance'
import { Button } from '@/components/ui/button'
import { Field, fieldControlClass } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { MoneyInput } from '@/components/ui/money-input'
import { useToast } from '@/components/ui/toast'
import { todayInBrazil } from '@/lib/finance-insights'
import { GOAL_CATEGORIES, normalizeGoalCategory } from '@/lib/goal-categories'
import { defaultGoalStyle, GOAL_COLORS, GOAL_ICONS, type GoalColorKey, type GoalIconKey } from '@/lib/goal-style'
import { GoalStylePicker } from '@/components/goals/GoalStylePicker'
import { GoalTree } from '@/components/goals/GoalTree'
import { MAX_TITLE_LENGTH } from '@/lib/validation'
import { refreshGamification } from '@/components/gamification-data'

const SAVE_FAILED = 'Não foi possível salvar. Verifique a conexão e tente de novo.'

interface CreateGoalModalProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Sem o gatilho próprio, quem chama abre o formulário por open. */
  hideTrigger?: boolean
  /** Quem passa onSaved avisa a pessoa: o QuickAddProvider já mostra o toast de sucesso. */
  onSaved?: () => void
  /** Aceita a chave nova ou o rótulo antigo. */
  initialCategory?: string
}

type FieldErrors = { title?: string; target?: string; deadline?: string }

export function CreateGoalModal({ open, onOpenChange, hideTrigger, onSaved, initialCategory }: CreateGoalModalProps) {
  const { toast } = useToast()
  const formId = useId()

  const isControlled = open !== undefined
  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = isControlled ? open : internalOpen

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState(() => normalizeGoalCategory(initialCategory))
  const [targetAmount, setTargetAmount] = useState<number | null>(null)
  const [currentAmount, setCurrentAmount] = useState<number | null>(null)
  const [monthlyContribution, setMonthlyContribution] = useState<number | null>(null)
  const [deadline, setDeadline] = useState('')
  // Sem escolha, o visual segue a categoria; depois de escolher, fica o que a pessoa escolheu.
  const [style, setStyle] = useState<{ icon: GoalIconKey; color: GoalColorKey } | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Limpa ao abrir, e não ao fechar: assim o formulário não some durante a animação de saída.
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) {
      setTitle('')
      setCategory(normalizeGoalCategory(initialCategory))
      setTargetAmount(null)
      setCurrentAmount(null)
      setMonthlyContribution(null)
      setDeadline('')
      setStyle(null)
      setPickerOpen(false)
      setFieldErrors({})
      setFormError(null)
    }
  }

  const applyOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next)
    onOpenChange?.(next)
  }

  const handleOpenChange = (next: boolean) => {
    // Fechar no meio do envio esconderia o resultado.
    if (loading && !next) return
    applyOpen(next)
  }

  const today = todayInBrazil()
  const isIncome = category === 'income'
  const effectiveStyle = style ?? defaultGoalStyle(category)
  const StyleIcon = GOAL_ICONS[effectiveStyle.icon]
  const styleHex = GOAL_COLORS[effectiveStyle.color].hex

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (loading) return

    const errors: FieldErrors = {}
    if (!title.trim()) errors.title = 'Dê um nome para a meta.'
    if (targetAmount == null || targetAmount <= 0) errors.target = 'Informe um valor alvo maior que zero.'
    // Alguns navegadores ignoram min no seletor de data.
    if (deadline && deadline < today) errors.deadline = 'O prazo não pode ser anterior a hoje.'
    setFieldErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0 || targetAmount == null) return

    setLoading(true)
    try {
      const result = await createGoal({
        title: title.trim(),
        target_amount: targetAmount,
        // Na renda passiva, o progresso vem da carteira: nada fica guardado na meta.
        current_amount: isIncome ? 0 : (currentAmount ?? 0),
        monthly_contribution: isIncome ? 0 : (monthlyContribution ?? 0),
        icon: effectiveStyle.icon,
        color: effectiveStyle.color,
        category,
        deadline: deadline || undefined,
      })
      if (!result.success) {
        setFormError(result.error)
        return
      }
      refreshGamification()
      applyOpen(false)
      if (onSaved) onSaved()
      else toast({ message: 'Meta plantada 🌱', kind: 'success' })
    } catch {
      // A ação só rejeita sem resposta do servidor, normalmente por falta de conexão.
      setFormError(SAVE_FAILED)
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {!hideTrigger && (
        <Button onClick={() => applyOpen(true)}>
          <Plus aria-hidden="true" />
          Nova meta
        </Button>
      )}

      <Modal
        open={isOpen}
        onOpenChange={handleOpenChange}
        title="Nova meta"
        footer={
          <>
            <Button variant="secondary" className="flex-1" disabled={loading} onClick={() => handleOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" form={formId} className="flex-1" disabled={loading} aria-busy={loading}>
              {loading ? 'Salvando...' : 'Criar meta'}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Field label="Nome da meta" error={fieldErrors.title}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="text"
                required
                maxLength={MAX_TITLE_LENGTH}
                placeholder="Ex.: Viagem ao Japão"
                value={title}
                disabled={loading}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setTitle(event.target.value)
                  setFieldErrors((current) => ({ ...current, title: undefined }))
                }}
                className={fieldControlClass}
              />
            )}
          </Field>

          <Field label="Categoria">
            {({ id, describedBy }) => (
              <select
                id={id}
                value={category}
                disabled={loading}
                aria-describedby={describedBy}
                onChange={(event) => setCategory(normalizeGoalCategory(event.target.value))}
                className={fieldControlClass}
              >
                {GOAL_CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium text-slate-200">Cara da meta</legend>
            <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950/40 p-3">
              <span
                className="relative flex size-16 shrink-0 items-center justify-center rounded-2xl"
                style={{ backgroundColor: `${styleHex}1A` }}
              >
                <GoalTree percent={15} color={styleHex} className="size-14" />
                <span
                  className="absolute -right-1.5 -bottom-1.5 flex size-7 items-center justify-center rounded-full border-2 border-slate-900"
                  style={{ backgroundColor: styleHex }}
                >
                  <StyleIcon className="size-3.5 text-slate-950" aria-hidden="true" />
                </span>
              </span>
              <p className="min-w-0 flex-1 text-xs text-slate-400">
                Toda meta começa como semente e vira árvore quando chega ao valor alvo.
              </p>
              <Button
                type="button"
                variant="secondary"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen((current) => !current)}
              >
                {pickerOpen ? 'Pronto' : 'Mudar'}
              </Button>
            </div>
            {pickerOpen && (
              <GoalStylePicker icon={effectiveStyle.icon} color={effectiveStyle.color} onChange={setStyle} disabled={loading} />
            )}
          </fieldset>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={isIncome ? 'Renda por mês que você quer' : 'Valor alvo'}
              hint={isIncome ? 'O progresso vem dos proventos da sua carteira.' : undefined}
              error={fieldErrors.target}
            >
              {({ id, describedBy, invalid }) => (
                <MoneyInput
                  id={id}
                  required
                  value={targetAmount}
                  disabled={loading}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onValueChange={(value) => {
                    setTargetAmount(value)
                    setFieldErrors((current) => ({ ...current, target: undefined }))
                  }}
                />
              )}
            </Field>

            {!isIncome && (
              <Field label="Já guardado" hint="Opcional">
                {({ id, describedBy }) => (
                  <MoneyInput
                    id={id}
                    value={currentAmount}
                    disabled={loading}
                    aria-describedby={describedBy}
                    onValueChange={setCurrentAmount}
                  />
                )}
              </Field>
            )}
          </div>

          {!isIncome && (
            <Field label="Aporte mensal previsto" hint="Opcional. Usado para estimar quantos meses faltam.">
              {({ id, describedBy }) => (
                <MoneyInput
                  id={id}
                  value={monthlyContribution}
                  disabled={loading}
                  aria-describedby={describedBy}
                  onValueChange={setMonthlyContribution}
                />
              )}
            </Field>
          )}

          <Field label="Prazo" hint="Opcional" error={fieldErrors.deadline}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="date"
                min={today}
                value={deadline}
                disabled={loading}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setDeadline(event.target.value)
                  setFieldErrors((current) => ({ ...current, deadline: undefined }))
                }}
                className={fieldControlClass}
              />
            )}
          </Field>

          {formError && (
            <p role="alert" className="text-sm text-rose-400">
              {formError}
            </p>
          )}
        </form>
      </Modal>
    </>
  )
}
