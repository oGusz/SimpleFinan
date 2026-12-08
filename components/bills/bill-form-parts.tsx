'use client'

import { CreditCard, Home, MoreHorizontal, ShoppingCart, Tag, Tv, type LucideIcon } from 'lucide-react'
import { Switch } from '@astryxdesign/core/Switch'

// Ícone de cada categoria nos botões de escolha. Categoria antiga, fora da lista, usa a etiqueta.
const CATEGORY_ICON: Record<string, LucideIcon> = {
  Moradia: Home,
  'Cartão de Crédito': CreditCard,
  Serviços: Tv,
  Alimentação: ShoppingCart,
  Outros: MoreHorizontal,
}

// O rótulo completo não cabe no botão: 'Serviços e assinaturas' vira 'Assinaturas'.
const SHORT_LABEL: Record<string, string> = { Serviços: 'Assinaturas' }

/** Valor da conta em destaque, como no cartão de saldo do Astryx. */
export const HERO_AMOUNT_CLASS = 'input-hero h-20 rounded-3xl pl-12 font-display text-4xl font-bold'

interface CategoryPickerProps {
  categories: { value: string; label: string }[]
  /** Sem value, o grupo fica livre e o formulário envia o escolhido pelo name. */
  name?: string
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}

/** Categorias como botões com ícone, de escolha única. */
export function CategoryPicker({ categories, name = 'category', value, defaultValue, onChange }: CategoryPickerProps) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-semibold text-slate-100">Categoria</legend>
      <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-5">
        {categories.map((item) => {
          const Icon = CATEGORY_ICON[item.value] ?? Tag
          return (
            <label
              key={item.value}
              className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-transparent bg-slate-800 px-1 py-2 text-center text-xs font-medium text-slate-300 transition-colors hover:bg-slate-700/80 has-checked:border-emerald-400 has-checked:bg-emerald-500/15 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-emerald-400"
            >
              <input
                type="radio"
                name={name}
                value={item.value}
                {...(value === undefined
                  ? { defaultChecked: item.value === defaultValue }
                  : { checked: item.value === value, onChange: () => onChange?.(item.value) })}
                className="sr-only"
              />
              <Icon className="size-5" aria-hidden="true" />
              <span className="leading-tight [overflow-wrap:anywhere]">{SHORT_LABEL[item.value] ?? item.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Chave do Astryx para a conta que se repete. Com htmlName, o formulário envia 'on'. */
export function RecurringSwitch({
  value,
  onChange,
  htmlName,
}: {
  value: boolean
  onChange: (value: boolean) => void
  htmlName?: string
}) {
  return (
    <div className="rounded-2xl bg-slate-800 px-4 py-3">
      <Switch
        label="Repetir todo mês"
        description="A conta volta sozinha no mês que vem."
        value={value}
        onChange={onChange}
        htmlName={htmlName}
        labelPosition="start"
        labelSpacing="spread"
        width="100%"
      />
    </div>
  )
}
