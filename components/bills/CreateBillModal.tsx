'use client'

import { useId, useState, type FormEvent } from 'react'
import { CreditCard, Home, Loader2, MoreHorizontal, Plus, ShoppingCart, Tv, type LucideIcon } from 'lucide-react'
import { Switch } from '@astryxdesign/core/Switch'
import { mutate } from 'swr'
import { createBill } from '@/app/actions/bills'
import { BILL_CATEGORIES, DEFAULT_BILL_CATEGORY } from '@/components/bills/EditBillModal'
import { buttonVariants } from '@/components/ui/button'
import { Field, fieldControlClass } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { MoneyInput } from '@/components/ui/money-input'
import { useToast } from '@/components/ui/toast'
import { todayInBrazil } from '@/lib/finance-insights'
import { formatDate, formatMonthYear } from '@/lib/format'
import { isNativeApp, requestPushRegistration } from '@/lib/native-bridge'
import { safeGet, safeSet } from '@/lib/safe-storage'
import { isValidDate, MAX_TITLE_LENGTH } from '@/lib/validation'
import { refreshGamification } from '@/components/gamification-data'

const PUSH_ASKED_KEY = '@simplefinan:push-asked'
const SAVE_ERROR = 'Não foi possível salvar. Verifique a conexão e tente de novo.'

interface FieldErrors {
  title?: string
  amount?: string
  dueDate?: string
}

interface CreateBillModalProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  hideTrigger?: boolean
  /** Com onSaved, quem chama mostra o aviso: o modal só entrega a mensagem. */
  onSaved?: (message: string) => void
}

// O pedido de permissão só faz sentido quando já existe uma conta para lembrar.
function askPushOnce() {
  if (!isNativeApp() || safeGet(PUSH_ASKED_KEY)) return
  if (requestPushRegistration()) safeSet(PUSH_ASKED_KEY, '1')
}

/** Mês por extenso quando o vencimento é fora do mês corrente, onde a pessoa procuraria a conta. */
function otherMonthLabel(dueDate: string) {
  if (dueDate.slice(0, 7) === todayInBrazil().slice(0, 7)) return null
  const [year, month] = dueDate.split('-').map(Number)
  return formatMonthYear(year, month)
}

// Ícone de cada categoria nos botões de escolha.
const CATEGORY_ICON: Record<string, LucideIcon> = {
  Moradia: Home,
  'Cartão de Crédito': CreditCard,
  Serviços: Tv,
  Alimentação: ShoppingCart,
  Outros: MoreHorizontal,
}

export function CreateBillModal({ open, onOpenChange, hideTrigger = false, onSaved }: CreateBillModalProps) {
  const { toast } = useToast()
  const formId = useId()

  const [internalOpen, setInternalOpen] = useState(false)
  const isOpen = open ?? internalOpen

  const [amount, setAmount] = useState<number | null>(null)
  const [recurring, setRecurring] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)

  const setOpen = (next: boolean) => {
    // Fechar no meio da gravação esconderia o resultado dela.
    if (!next && loading) return
    if (open === undefined) setInternalOpen(next)
    onOpenChange?.(next)
  }

  // Os demais campos somem com o painel. Só estes vivem aqui fora dele.
  const resetForm = () => {
    setAmount(null)
    setRecurring(false)
    setErrors({})
    setFormError(null)
  }

  const savedMessage = (dueDate: string) => {
    const date = formatDate(dueDate)
    const month = otherMonthLabel(dueDate)
    return month ? `Conta salva para ${date}. Ela aparece em ${month}.` : `Conta salva para ${date}.`
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (loading) return

    const formData = new FormData(event.currentTarget)
    const title = String(formData.get('title') ?? '').trim()
    const dueDate = String(formData.get('due_date') ?? '')

    const nextErrors: FieldErrors = {
      title: title ? undefined : 'Informe o nome da conta.',
      amount: amount && amount > 0 ? undefined : 'Informe um valor maior que zero.',
      dueDate: isValidDate(dueDate) ? undefined : 'Informe o vencimento.',
    }
    setErrors(nextErrors)
    setFormError(null)
    if (nextErrors.title || nextErrors.amount || nextErrors.dueDate) return

    setLoading(true)
    try {
      const result = await createBill(formData)
      if (!result.success) {
        setFormError(result.error)
        return
      }
      refreshGamification()
    } catch {
      setFormError(SAVE_ERROR)
      return
    } finally {
      setLoading(false)
    }

    const message = savedMessage(dueDate)
    if (onSaved) onSaved(message)
    else toast({ message, kind: 'success' })
    askPushOnce()
    // A tela inicial guarda os dados em cache: sem isto, a conta nova não apareceria.
    void mutate((key) => Array.isArray(key) && key[0] === 'dashboard')
    if (open === undefined) setInternalOpen(false)
    onOpenChange?.(false)
  }

  return (
    <>
      {!hideTrigger && (
        <button type="button" onClick={() => setOpen(true)} className={buttonVariants()}>
          <Plus aria-hidden="true" />
          Nova conta a pagar
        </button>
      )}

      <Modal
        open={isOpen}
        onOpenChange={setOpen}
        onClosed={resetForm}
        title="Nova conta a pagar"
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={loading}
              className={buttonVariants({ variant: 'secondary', className: 'flex-1' })}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form={formId}
              disabled={loading}
              aria-busy={loading}
              className={buttonVariants({ className: 'flex-1' })}
            >
              {loading && <Loader2 className="animate-spin" aria-hidden="true" />}
              {loading ? 'Salvando...' : 'Salvar conta'}
            </button>
          </>
        }
      >
        <form id={formId} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">
              {formError}
            </p>
          )}

          {/* O valor vem primeiro e grande: é o que a pessoa mais confere ao salvar. */}
          <Field label="Quanto é?" error={errors.amount}>
            {({ id, describedBy, invalid }) => (
              <MoneyInput
                id={id}
                name="amount"
                value={amount}
                onValueChange={setAmount}
                required
                aria-describedby={describedBy}
                aria-invalid={invalid}
                className="input-hero h-20 rounded-3xl pl-12 font-display text-4xl font-bold"
              />
            )}
          </Field>

          <Field label="Nome da conta" error={errors.title}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="text"
                name="title"
                required
                maxLength={MAX_TITLE_LENGTH}
                placeholder="Ex.: aluguel, internet"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                className={fieldControlClass}
              />
            )}
          </Field>

          <Field label="Vencimento" error={errors.dueDate}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="date"
                name="due_date"
                required
                defaultValue={todayInBrazil()}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                className={fieldControlClass}
              />
            )}
          </Field>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold text-slate-100">Categoria</legend>
            <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-5">
              {BILL_CATEGORIES.map((item) => {
                const Icon = CATEGORY_ICON[item.value] ?? MoreHorizontal
                return (
                  <label
                    key={item.value}
                    className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-transparent bg-slate-800 px-1 py-2 text-center text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700/80 has-checked:border-emerald-400 has-checked:bg-emerald-500/15 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-emerald-400"
                  >
                    <input
                      type="radio"
                      name="category"
                      value={item.value}
                      defaultChecked={item.value === DEFAULT_BILL_CATEGORY}
                      className="sr-only"
                    />
                    <Icon className="size-5" aria-hidden="true" />
                    <span className="leading-tight">{item.label === 'Serviços e assinaturas' ? 'Assinaturas' : item.label}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div className="rounded-2xl bg-slate-800 px-4 py-3">
            <Switch
              label="Repetir todo mês"
              description="A conta volta sozinha no mês que vem."
              value={recurring}
              onChange={setRecurring}
              htmlName="is_recurring"
              labelPosition="start"
              labelSpacing="spread"
              width="100%"
            />
          </div>
        </form>
      </Modal>
    </>
  )
}
