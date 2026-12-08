'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { motion } from 'framer-motion'
import { AlertTriangle, ChevronRight, CreditCard as CardIcon, PartyPopper, Pencil, Plus, Trash2 } from 'lucide-react'

import { BackButton } from '@/components/back-button'
import { BillIcon } from '@/components/bills/BillIcon'
import { Button } from '@/components/ui/button'
import { Field, fieldControlClass } from '@/components/ui/field'
import { ConfirmDialog, Modal } from '@/components/ui/modal'
import { MoneyInput } from '@/components/ui/money-input'
import { CelebrationBurst, tapFeedback } from '@/components/ui/motion'
import { useToast } from '@/components/ui/toast'

import { addPurchase, deleteCard, deletePurchase, getCardsOverview, saveCard, type CardsData } from '@/app/actions/cards'
import {
  CARDS_KEY,
  FREE_CARD_LIMIT,
  monthLabel,
  previewPurchase,
  SAFETY_RATIO,
  type CardSummary,
  type CardTone,
  type CardsOverview,
  type CreditCard,
  type Installment,
} from '@/lib/credit-cards'
import { formatBRL, formatDate } from '@/lib/format'
import { safeGet, safeSet } from '@/lib/safe-storage'
import { cn } from '@/lib/utils'

const SKELETON_CLASS = 'animate-pulse rounded-2xl border border-slate-800/80 bg-slate-900/60'
const CARD_CLASS = 'rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4'
const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 5, 6, 10, 12]

const fadeIn = (index = 0) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.3, delay: index * 0.05, ease: 'easeOut' as const },
})

const money = (value: number) => formatBRL(value).replace(/,00$/, '')

const TONE: Record<CardTone, { bar: string; text: string; tag: string }> = {
  ok: { bar: 'bg-emerald-400', text: 'text-emerald-400', tag: 'bg-emerald-500/15 text-emerald-300' },
  warning: { bar: 'bg-amber-300', text: 'text-amber-300', tag: 'bg-amber-400/15 text-amber-200' },
  over: { bar: 'bg-rose-400', text: 'text-rose-400', tag: 'bg-rose-500/15 text-rose-300' },
  none: { bar: 'bg-slate-500', text: 'text-slate-200', tag: 'bg-slate-700/40 text-slate-300' },
}

type CardModalState = { mode: 'new' } | { mode: 'edit'; card: CreditCard } | null

export default function CartoesPage() {
  const { data, error, isValidating, mutate } = useSWR<CardsData>(CARDS_KEY, () => getCardsOverview())
  const [cardModal, setCardModal] = useState<CardModalState>(null)
  const [purchaseOpen, setPurchaseOpen] = useState(false)

  const ready = data?.status === 'ready' ? data : null
  const cards = ready?.overview.cards ?? []
  const canAddCard = ready ? ready.isPremium || cards.length < FREE_CARD_LIMIT : false

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-28">
      <header className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <BackButton fallbackHref="/" />
          <h1 className="text-lg font-bold tracking-tight text-white">Cartões</h1>
        </div>
        {ready && cards.length > 0 && canAddCard && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setCardModal({ mode: 'new' })}>
            <Plus aria-hidden="true" /> Cartão
          </Button>
        )}
      </header>

      {error && !data ? (
        <section role="alert" className="space-y-1 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4">
          <p className="text-sm text-rose-100">Não foi possível carregar seus cartões.</p>
          <Button type="button" onClick={() => mutate()} disabled={isValidating} className="mt-2 w-full">
            {isValidating ? 'Tentando...' : 'Tentar novamente'}
          </Button>
        </section>
      ) : !data ? (
        <div className="flex flex-col gap-4" role="status" aria-label="Carregando cartões">
          <div className={`h-40 ${SKELETON_CLASS}`} />
          <div className={`h-44 ${SKELETON_CLASS}`} />
          <div className={`h-44 ${SKELETON_CLASS}`} />
        </div>
      ) : data.status === 'setup-db' ? (
        <section role="status" className={CARD_CLASS}>
          <p className="text-sm text-slate-300">O controle de cartões ainda não está disponível. Tente de novo mais tarde.</p>
        </section>
      ) : cards.length === 0 ? (
        <motion.section {...fadeIn()} className={`${CARD_CLASS} flex flex-col gap-3`}>
          <div className="flex items-start gap-3">
            <CardIcon className="mt-0.5 size-6 shrink-0 text-emerald-400" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-white">Saiba até quanto pode usar o cartão</h2>
              <p className="text-sm text-slate-400">
                Cadastre seu cartão e lance as compras. O app mostra a fatura que está se formando, as parcelas dos
                próximos meses e o limite que deixa dinheiro sobrando no fim do mês.
              </p>
            </div>
          </div>
          <Button type="button" onClick={() => setCardModal({ mode: 'new' })} className="w-full">
            <Plus aria-hidden="true" /> Adicionar cartão
          </Button>
        </motion.section>
      ) : (
        <>
          <motion.div {...fadeIn()}>
            <IdealLimitCard data={ready!} />
          </motion.div>

          {cards.map((summary, index) => (
            <motion.div key={summary.card.id} {...fadeIn(index + 1)}>
              <CardTile summary={summary} onEdit={() => setCardModal({ mode: 'edit', card: summary.card })} />
            </motion.div>
          ))}

          {!canAddCard && (
            <Link
              href="/planos"
              className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-700 p-4 text-sm text-slate-300"
            >
              <Plus className="size-5 shrink-0 text-emerald-400" aria-hidden="true" />
              <span className="flex-1">Acompanhe mais de um cartão com o Premium.</span>
              <ChevronRight className="size-4 text-slate-400" aria-hidden="true" />
            </Link>
          )}

          <UpcomingBills overview={ready!.overview} onChange={() => mutate()} />

          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10">
            <Button type="button" onClick={() => setPurchaseOpen(true)} className="h-12 w-full shadow-lg">
              <Plus aria-hidden="true" /> Lançar gasto no cartão
            </Button>
          </div>
        </>
      )}

      <CardFormModal state={cardModal} onClose={() => setCardModal(null)} onSaved={() => mutate()} />
      {ready && cards.length > 0 && (
        <PurchaseModal
          open={purchaseOpen}
          onOpenChange={setPurchaseOpen}
          overview={ready.overview}
          today={ready.today}
          onSaved={() => mutate()}
        />
      )}
    </main>
  )
}

function Row({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 text-sm tabular-nums">
      <span className="text-slate-400">{label}</span>
      <span className={cn('shrink-0 font-semibold text-slate-100', className)}>{value}</span>
    </div>
  )
}

function IdealLimitCard({ data }: { data: Extract<CardsData, { status: 'ready' }> }) {
  const { overview } = data
  const ideal = overview.ideal

  if (!ideal) {
    return (
      <Link href="/salario" className={`${CARD_CLASS} flex items-center gap-3`}>
        <AlertTriangle className="size-6 shrink-0 text-amber-300" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-white">Informe seu salário para ver o limite ideal</span>
          <span className="block text-xs text-slate-400">
            Com ele, o app calcula até quanto as faturas podem ir sem faltar dinheiro.
          </span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
      </Link>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <section className={CARD_CLASS} aria-label="Limite ideal">
        <p className="text-xs text-slate-400">Limite ideal para os cartões por mês</p>
        <p className="font-display text-3xl font-bold text-emerald-400 tabular-nums">{money(ideal.value)}</p>
        <p className="mb-2 text-xs text-slate-400">
          É o máximo que as faturas podem somar sem faltar dinheiro no fim do mês.
        </p>
        <Row label="Salário + renda extra" value={money(ideal.income)} />
        <Row label="Contas fora do cartão" value={`− ${money(ideal.outsideCards)}`} />
        <Row label="Metas do mês" value={`− ${money(ideal.goals)}`} />
        <Row label={`Folga de segurança (${Math.round(SAFETY_RATIO * 100)}%)`} value={`− ${money(ideal.safety)}`} />
      </section>

      {overview.overIdeal > 0 ? (
        <p role="status" className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3 text-sm text-slate-200">
          <b className="text-rose-400">Faturas abertas: {money(overview.openTotal)}.</b> Passam {money(overview.overIdeal)} do
          limite ideal. Se nada mudar, faltam {money(overview.overIdeal)} no fim do mês.
        </p>
      ) : (
        <p role="status" className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-slate-200">
          <b className="text-emerald-400">Faturas abertas: {money(overview.openTotal)}.</b> Ainda cabem{' '}
          {money(ideal.value - overview.openTotal)} dentro do limite ideal.
        </p>
      )}
    </div>
  )
}

function CardTile({ summary, onEdit }: { summary: CardSummary; onEdit: () => void }) {
  const { card, ceiling, openBill, tone } = summary
  const style = TONE[tone]
  const percent = ceiling ? Math.round((openBill / ceiling) * 100) : null
  const width = ceiling ? Math.min(100, (openBill / ceiling) * 100) : 0

  return (
    <article className={cn(CARD_CLASS, 'relative')} aria-label={card.name}>
      {summary.closedUnderCeiling && <UnderCeilingCheer card={card} closed={summary.closedUnderCeiling} />}
      <header className="flex items-center gap-3">
        <BillIcon bill={{ title: card.name, category: 'Cartão de Crédito' }} className="size-6 text-slate-300" logoClassName="size-9" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-white">{card.name}</h2>
          <p className="text-xs text-slate-400">
            Fecha dia {card.closing_day} · vence dia {card.due_day}
          </p>
        </div>
        {percent !== null && (
          <span className={cn('rounded-full px-2 py-1 text-xs font-semibold', style.tag)}>{percent}% do teto</span>
        )}
        <Button type="button" variant="ghost" size="icon-sm" onClick={onEdit} aria-label={`Editar ${card.name}`}>
          <Pencil aria-hidden="true" />
        </Button>
      </header>

      {ceiling !== null && (
        <div className="mt-3 mb-1 h-2.5 overflow-hidden rounded-full bg-slate-950" aria-hidden="true">
          <div className={cn('h-full rounded-full', style.bar)} style={{ width: `${width}%` }} />
        </div>
      )}

      <Row label={`Fatura aberta · vence ${formatDate(summary.dueDate)}`} value={money(openBill)} className={style.text} />
      <Row
        label={summary.ceilingAuto ? 'Seu teto (parte do limite ideal)' : 'Seu teto neste cartão'}
        value={ceiling === null ? 'Sem teto' : money(ceiling)}
      />
      {card.bank_limit !== null && <Row label="Limite do banco" value={money(card.bank_limit)} className="font-normal text-slate-400" />}
      {summary.remaining !== null &&
        (summary.remaining >= 0 ? (
          <Row
            label={`Ainda pode usar · ${money(Math.floor(summary.dailyRemaining ?? 0))}/dia até ${formatDate(summary.closingDate)}`}
            value={money(summary.remaining)}
            className="text-emerald-400"
          />
        ) : (
          <Row label="Passou do teto" value={money(-summary.remaining)} className="text-rose-400" />
        ))}
      {summary.futureCommitted > 0 && (
        <Row label="Parcelas nas faturas seguintes" value={money(summary.futureCommitted)} className="text-amber-300" />
      )}
    </article>
  )
}

/** Faixa de parabéns quando a fatura fechou dentro do teto. O confete sai uma vez só por fatura. */
function UnderCeilingCheer({
  card,
  closed,
}: {
  card: CreditCard
  closed: NonNullable<CardSummary['closedUnderCeiling']>
}) {
  const [burst, setBurst] = useState(0)

  useEffect(() => {
    const key = `simplefinan:cheer:card:${card.id}:${closed.billKey}`
    if (safeGet(key)) return
    safeSet(key, '1')
    tapFeedback()
    setBurst(1)
  }, [card.id, closed.billKey])

  return (
    <>
      <CelebrationBurst trigger={burst} scale={0.8} />
      <p
        role="status"
        className="mb-3 flex items-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200"
      >
        <PartyPopper className="size-4 shrink-0 text-[#FFC857]" aria-hidden="true" />
        <span>
          A fatura de {monthLabel(closed.billKey)} fechou em {money(closed.total)}, dentro do teto. Mandou bem!
        </span>
      </p>
    </>
  )
}

function UpcomingBills({ overview, onChange }: { overview: CardsOverview; onChange: () => void }) {
  const { toast } = useToast()
  // Começa no mês seguinte: é a fatura que a pessoa vai pagar a seguir.
  const [selected, setSelected] = useState(1)
  const [toDelete, setToDelete] = useState<Installment | null>(null)
  const [deleting, setDeleting] = useState(false)
  const bill = overview.bills[selected]
  const max = Math.max(...overview.bills.map((item) => item.total), 1)

  const confirmDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    const result = await deletePurchase(toDelete.purchaseId)
    setDeleting(false)
    if (!result.success) {
      toast({ message: result.error, kind: 'error' })
      return
    }
    setToDelete(null)
    toast({ message: 'Compra apagada, com todas as parcelas.', kind: 'success' })
    onChange()
  }

  return (
    <section className={`${CARD_CLASS} flex flex-col gap-3`} aria-labelledby="upcoming-title">
      <div>
        <h2 id="upcoming-title" className="text-base font-semibold text-white">
          Compras a pagar por mês
        </h2>
        <p className="text-xs text-slate-400">Inclui as parcelas já feitas. Toque num mês para ver as compras.</p>
      </div>

      <div className="flex h-28 items-end gap-1.5" role="tablist" aria-label="Mês da fatura">
        {overview.bills.map((item, index) => (
          <button
            key={item.billKey}
            type="button"
            role="tab"
            aria-selected={index === selected}
            onClick={() => setSelected(index)}
            className={cn(
              'flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1 rounded-lg px-0.5 pb-1 text-[11px]',
              index === selected ? 'bg-slate-800/70 text-white' : 'text-slate-400',
            )}
          >
            <span className="tabular-nums">{item.total > 0 ? money(Math.round(item.total)).replace('R$ ', '') : ''}</span>
            <span
              className={cn('w-full rounded-t-md', index === selected ? 'bg-emerald-400' : 'bg-slate-600')}
              style={{ height: `${Math.max(3, (item.total / max) * 56)}px` }}
            />
            <span>{monthLabel(item.billKey)}</span>
          </button>
        ))}
      </div>

      {bill.cards.length === 0 ? (
        <p className="text-sm text-slate-400">Fatura de {monthLabel(bill.billKey, true)} limpinha até agora. Nenhuma compra vence nela.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-slate-300">
            Em {monthLabel(bill.billKey, true)} você paga <b className="text-white">{money(bill.total)}</b> de cartão.
          </p>
          {bill.cards.map((entry) => (
            <div key={entry.cardId} className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="font-semibold text-white">
                  {entry.name} <span className="font-normal text-slate-400">· vence {formatDate(entry.dueDate)}</span>
                </span>
                <span className="font-semibold tabular-nums text-white">{formatBRL(entry.total)}</span>
              </div>
              <ul className="divide-y divide-slate-800/70">
                {entry.items.map((item) => (
                  <li key={`${item.purchaseId}-${item.number}`} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-slate-200">{item.description}</span>
                      <span className="block text-xs text-slate-400">
                        {item.of > 1 ? `Parcela ${item.number} de ${item.of}` : 'À vista'} · comprou em {formatDate(item.purchaseDate)}
                      </span>
                    </span>
                    <span className="tabular-nums text-slate-100">{formatBRL(item.amount)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => setToDelete(item)}
                      aria-label={`Apagar ${item.description}`}
                    >
                      <Trash2 aria-hidden="true" className="text-slate-400" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Apagar esta compra?"
        description={
          toDelete && toDelete.of > 1
            ? `As ${toDelete.of} parcelas de "${toDelete.description}" saem de todas as faturas.`
            : `"${toDelete?.description ?? ''}" sai da fatura.`
        }
        confirmLabel="Apagar"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </section>
  )
}

function CardFormModal({ state, onClose, onSaved }: { state: CardModalState; onClose: () => void; onSaved: () => void }) {
  const card = state?.mode === 'edit' ? state.card : null
  return (
    <Modal
      open={state !== null}
      onOpenChange={(open) => !open && onClose()}
      title={card ? `Editar ${card.name}` : 'Novo cartão'}
      variant="sheet"
    >
      {/* key: abrir de novo começa do zero, com os dados do cartão certo. */}
      {state && <CardForm key={card?.id ?? 'new'} card={card} onDone={() => { onClose(); onSaved() }} />}
    </Modal>
  )
}

function CardForm({ card, onDone }: { card: CreditCard | null; onDone: () => void }) {
  const { toast } = useToast()
  const [name, setName] = useState(card?.name ?? '')
  const [bankLimit, setBankLimit] = useState<number | null>(card?.bank_limit ?? null)
  const [closingDay, setClosingDay] = useState(card ? String(card.closing_day) : '')
  const [dueDay, setDueDay] = useState(card ? String(card.due_day) : '')
  const [ceiling, setCeiling] = useState<number | null>(card?.ceiling ?? null)
  const [saving, setSaving] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    const result = await saveCard({
      id: card?.id,
      name,
      bankLimit,
      closingDay: Number(closingDay),
      dueDay: Number(dueDay),
      ceiling,
    })
    setSaving(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    toast({ message: card ? 'Cartão atualizado.' : 'Cartão adicionado.', kind: 'success' })
    onDone()
  }

  const remove = async () => {
    if (!card) return
    setSaving(true)
    const result = await deleteCard(card.id)
    setSaving(false)
    if (!result.success) {
      toast({ message: result.error, kind: 'error' })
      return
    }
    setConfirmDelete(false)
    toast({ message: 'Cartão apagado.', kind: 'success' })
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-5">
      <Field label="Nome do cartão">
        {({ id, describedBy }) => (
          <input
            id={id}
            aria-describedby={describedBy}
            className={fieldControlClass}
            value={name}
            maxLength={40}
            placeholder="Ex.: Nubank"
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Dia que fecha">
          {({ id }) => (
            <input
              id={id}
              className={fieldControlClass}
              inputMode="numeric"
              value={closingDay}
              placeholder="Ex.: 3"
              onChange={(event) => setClosingDay(event.target.value.replace(/\D/g, '').slice(0, 2))}
            />
          )}
        </Field>
        <Field label="Dia que vence">
          {({ id }) => (
            <input
              id={id}
              className={fieldControlClass}
              inputMode="numeric"
              value={dueDay}
              placeholder="Ex.: 10"
              onChange={(event) => setDueDay(event.target.value.replace(/\D/g, '').slice(0, 2))}
            />
          )}
        </Field>
      </div>
      <Field label="Limite do banco" hint="Opcional. Ajuda a dividir o limite ideal entre os cartões.">
        {({ id, describedBy }) => <MoneyInput id={id} aria-describedby={describedBy} value={bankLimit} onValueChange={setBankLimit} />}
      </Field>
      <Field label="Seu teto neste cartão" hint="Opcional. Em branco, o app usa a parte deste cartão no limite ideal.">
        {({ id, describedBy }) => <MoneyInput id={id} aria-describedby={describedBy} value={ceiling} onValueChange={setCeiling} />}
      </Field>
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      <Button type="submit" disabled={saving} className="h-11 w-full">
        {saving ? 'Salvando...' : 'Salvar cartão'}
      </Button>
      {card && (
        <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)} className="h-11 w-full">
          <Trash2 aria-hidden="true" /> Apagar cartão
        </Button>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Apagar ${card?.name ?? 'o cartão'}?`}
        description="Todas as compras lançadas nele também serão apagadas."
        confirmLabel="Apagar"
        destructive
        loading={saving}
        onConfirm={remove}
      />
    </form>
  )
}

function PurchaseModal({
  open,
  onOpenChange,
  overview,
  today,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  overview: CardsOverview
  today: string
  onSaved: () => void
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Novo gasto no cartão" variant="sheet">
      {open && (
        <PurchaseForm
          overview={overview}
          today={today}
          onDone={() => {
            onOpenChange(false)
            onSaved()
          }}
        />
      )}
    </Modal>
  )
}

function PurchaseForm({ overview, today, onDone }: { overview: CardsOverview; today: string; onDone: () => void }) {
  const { toast } = useToast()
  const [cardId, setCardId] = useState(overview.cards[0]?.card.id ?? '')
  const [amount, setAmount] = useState<number | null>(null)
  const [description, setDescription] = useState('')
  const [installments, setInstallments] = useState(1)
  const [date, setDate] = useState(today)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const summary = overview.cards.find((item) => item.card.id === cardId)
  const preview = useMemo(() => {
    if (!summary || !amount || !date) return null
    return previewPurchase({ card: summary.card, summary, amount, installments, date })
  }, [summary, amount, installments, date])
  const others = overview.cards.filter((item) => item.card.id !== cardId && (item.remaining ?? 0) > 0)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!amount) {
      setError('Informe o valor da compra.')
      return
    }
    setSaving(true)
    const result = await addPurchase({ cardId, description, amount, installments, purchaseDate: date })
    setSaving(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    toast({ message: 'Gasto lançado.', kind: 'success' })
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pb-5">
      {overview.cards.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">Cartão</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cartão">
            {overview.cards.map((item) => (
              <Chip key={item.card.id} active={item.card.id === cardId} onClick={() => setCardId(item.card.id)}>
                {item.card.name}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <Field label="Valor total">
        {({ id }) => <MoneyInput id={id} value={amount} onValueChange={setAmount} autoFocus />}
      </Field>
      <Field label="Descrição">
        {({ id }) => (
          <input
            id={id}
            className={fieldControlClass}
            value={description}
            maxLength={80}
            placeholder="Ex.: Mercado, tênis, iFood"
            onChange={(event) => setDescription(event.target.value)}
          />
        )}
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-slate-300">Parcelas</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Parcelas">
          {INSTALLMENT_OPTIONS.map((count) => (
            <Chip key={count} active={count === installments} onClick={() => setInstallments(count)}>
              {count === 1 ? 'À vista' : `${count}x`}
            </Chip>
          ))}
        </div>
      </div>
      <Field label="Data da compra">
        {({ id }) => (
          <input id={id} type="date" className={fieldControlClass} value={date} max={today} onChange={(event) => setDate(event.target.value)} />
        )}
      </Field>

      {preview && summary && (
        <section
          className={cn(
            'rounded-xl border p-3 text-sm',
            preview.overCeiling ? 'border-amber-400/40 bg-amber-400/5' : 'border-emerald-500/30 bg-emerald-500/5',
          )}
          aria-live="polite"
        >
          <p className={cn('mb-1 font-semibold', preview.overCeiling ? 'text-amber-300' : 'text-emerald-400')}>
            Antes de comprar: como fica
          </p>
          {groupSchedule(preview.schedule).map((group) => (
            <Row key={group.label} label={group.label} value={group.value} />
          ))}
          {preview.overCeiling !== null && (
            <div className="mt-1 border-t border-dashed border-slate-700 pt-1">
              {preview.overCeiling > 0 ? (
                <Row label={`Teto do ${summary.card.name}`} value={`passa ${money(preview.overCeiling)}`} className="text-rose-400" />
              ) : (
                <Row label={`Teto do ${summary.card.name}`} value="cabe" className="text-emerald-400" />
              )}
            </div>
          )}
          {preview.overCeiling !== null && preview.overCeiling > 0 && others.length > 0 && (
            <p className="mt-1 text-xs text-slate-400">
              {others.map((item) => `No ${item.card.name}, cabem ${money(item.remaining ?? 0)}`).join('. ')} na fatura aberta.
            </p>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      <Button type="submit" disabled={saving} className="h-11 w-full">
        {saving ? 'Salvando...' : 'Salvar gasto'}
      </Button>
    </form>
  )
}

/** "Jan: R$ 200" à vista; parcelado, "jan/27 a mar/27: R$ 200 por mês". */
function groupSchedule(schedule: Installment[]) {
  if (schedule.length === 1) {
    return [{ label: `Fatura de ${monthLabel(schedule[0].billKey, true)}`, value: `+ ${formatBRL(schedule[0].amount)}` }]
  }
  const first = schedule[0]
  const last = schedule[schedule.length - 1]
  return [
    {
      label: `De ${monthLabel(first.billKey, true)} a ${monthLabel(last.billKey, true)}`,
      value: `+ ${formatBRL(last.amount)}/mês`,
    },
  ]
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        'h-9 cursor-pointer rounded-full border px-3 text-sm transition-colors',
        active ? 'border-emerald-400 bg-emerald-400 font-semibold text-on-accent' : 'border-slate-700 text-slate-200',
      )}
    >
      {children}
    </button>
  )
}
