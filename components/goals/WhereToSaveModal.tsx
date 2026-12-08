'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { Landmark } from 'lucide-react'
import type { Goal } from '@/app/actions/finance'
import { InvestmentDisclaimer } from '@/components/investment-disclaimer'
import { Button } from '@/components/ui/button'
import { Field, fieldControlClass } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { MoneyInput } from '@/components/ui/money-input'
import { compareClasses, monthsUntil, type FixedIncomeId, type RatesResponse } from '@/lib/fixed-income'
import { formatBRL, formatDate, formatPercent, plural } from '@/lib/format'
import { normalizeGoalCategory } from '@/lib/goal-categories'
import { parseDecimalInput } from '@/lib/parse-number'
import { cn } from '@/lib/utils'

const NO_DEADLINE_OPTIONS = [6, 12, 24, 36, 60]

function addMonths(isoDate: string, months: number) {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1 + months, day))
  return date.toISOString().slice(0, 10)
}

const isTreasuryTitle = (base: string) => base === 'prefixado' || base === 'ipca'

async function fetchRates(url: string): Promise<RatesResponse> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Falha ao consultar taxas: ${response.status}`)
  return response.json()
}

function PercentInput({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <span className="flex items-center gap-1">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        value={value}
        onChange={(event) => {
          if (/^[0-9.,]*$/.test(event.target.value)) onChange(event.target.value)
        }}
        className={cn(fieldControlClass, 'h-9 w-16 px-2 text-right')}
      />
      <span aria-hidden="true" className="text-xs text-slate-400">
        %
      </span>
    </span>
  )
}

export function WhereToSaveModal({
  goal,
  today,
  suggestedMonthly,
  open,
  onOpenChange,
  onClosed,
}: {
  goal: Goal
  today: string
  suggestedMonthly: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onClosed: () => void
}) {
  const { data: rates, error } = useSWR(open ? '/api/rates' : null, fetchRates, { revalidateOnFocus: false, shouldRetryOnError: false })

  const hasDeadline = Boolean(goal.deadline) && goal.deadline!.slice(0, 10) > today
  const [chosenMonths, setChosenMonths] = useState(12)
  const months = hasDeadline ? monthsUntil(goal.deadline!, today) : chosenMonths
  const [monthly, setMonthly] = useState<number | null>(suggestedMonthly && suggestedMonthly > 0 ? suggestedMonthly : null)
  const [percentTexts, setPercentTexts] = useState<Partial<Record<FixedIncomeId, string>>>({})

  const current = Number(goal.current_amount || 0)
  const target = Number(goal.target_amount || 0)
  const needsDailyLiquidity = normalizeGoalCategory(goal.category) === 'emergency'

  const percents = useMemo(() => {
    const parsed: Partial<Record<FixedIncomeId, number>> = {}
    for (const [id, text] of Object.entries(percentTexts)) {
      const value = parseDecimalInput(text ?? '')
      if (value !== null && value > 0 && value <= 300) parsed[id as FixedIncomeId] = value
    }
    return parsed
  }, [percentTexts])

  const rows = useMemo(() => {
    if (!rates || rates.cdi === null) return null
    return compareClasses({
      current,
      target,
      monthly: monthly ?? 0,
      months,
      selicPct: rates.selic ?? rates.cdi + 0.1,
      cdiPct: rates.cdi,
      needsDailyLiquidity,
      percents,
      treasury: rates.treasury?.length
        ? {
            titles: rates.treasury,
            goalDate: hasDeadline ? goal.deadline!.slice(0, 10) : addMonths(today, months),
            inflationPct: rates.ipca12m ?? null,
          }
        : undefined,
    })
  }, [rates, current, target, monthly, months, needsDailyLiquidity, percents, hasDeadline, goal.deadline, today])

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      onClosed={onClosed}
      title={`Onde guardar: ${goal.title}`}
      description={
        hasDeadline
          ? `Comparação até ${formatDate(goal.deadline!.slice(0, 10), { withYear: true })} (${plural(months, 'mês', 'meses')}).`
          : 'Sem prazo definido: escolha um horizonte para comparar.'
      }
      footer={
        <Button variant="secondary" className="flex-1" onClick={() => onOpenChange(false)}>
          Fechar
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        {!hasDeadline && (
          <div role="group" aria-label="Horizonte da comparação" className="grid grid-cols-5 gap-1">
            {NO_DEADLINE_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={chosenMonths === option}
                onClick={() => setChosenMonths(option)}
                className={cn(
                  'h-10 cursor-pointer rounded-lg border text-xs font-semibold',
                  chosenMonths === option ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 bg-slate-950 text-slate-300',
                )}
              >
                {option < 12 ? `${option}m` : `${option / 12}a`}
              </button>
            ))}
          </div>
        )}

        <Field label="Quanto vai guardar por mês?" hint={`Já guardado: ${formatBRL(current)} de ${formatBRL(target)}.`}>
          {({ id, describedBy }) => <MoneyInput id={id} aria-describedby={describedBy} value={monthly} onValueChange={setMonthly} />}
        </Field>

        {needsDailyLiquidity && (
          <p className="rounded-lg border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
            Reserva de emergência precisa poder sair a qualquer dia, então só entram classes com liquidez diária.
          </p>
        )}

        {(error && !rates) || rates?.status === 'unavailable' || rates?.cdi === null ? (
          <p className="text-sm text-slate-400">Não foi possível buscar a Selic e o CDI agora. Tente de novo mais tarde.</p>
        ) : !rows ? (
          <div role="status" aria-label="Carregando taxas" className="h-40 skeleton" />
        ) : (
          <>
            <p className="text-xs text-slate-400">
              Selic {formatPercent(rates?.selic ?? null, { digits: 2 })} e CDI {formatPercent(rates?.cdi ?? null, { digits: 2 })} ao ano, pelo Banco
              Central
              {rates?.cdiDate ? ` em ${formatDate(rates.cdiDate)}` : ''}. Troque o % pelo que seu banco oferece.
              {rates?.treasury?.length
                ? ` Tesouro Prefixado e IPCA+ pelas taxas de compra do Tesouro Direto em ${formatDate(rates.treasury[0].base_date)}.`
                : ''}
              {rates?.treasury?.some((title) => title.kind === 'ipca') && rates.ipca12m !== null
                ? ` O IPCA+ supõe a inflação dos últimos 12 meses (${formatPercent(rates.ipca12m, { digits: 2 })}) até a data; a real pode ser outra.`
                : ''}
            </p>
            <ul className="flex flex-col gap-2">
              {rows.map((row) => {
                const reachesTarget = row.result.net >= target
                return (
                  <li
                    key={row.option.id}
                    className={cn(
                      'flex flex-col gap-2 rounded-xl border p-3 transition-opacity',
                      row.fits ? 'border-slate-800 bg-slate-950/60' : 'border-slate-900 bg-slate-950/30 opacity-60',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white">{row.option.label}</p>
                        <p className="text-xs text-slate-400">
                          {row.option.base === 'ipca' && row.title
                            ? `IPCA + ${formatPercent(row.title.rate, { digits: 2 })} (≈ ${formatPercent(row.annualRatePct, { digits: 2 })} a.a.) · com IR`
                            : row.title || !isTreasuryTitle(row.option.base)
                              ? `${formatPercent(row.annualRatePct, { digits: 2 })} a.a. ${row.option.taxFree ? '· isenta de IR' : '· com IR'}`
                              : 'Sem título que sirva'}
                        </p>
                        {row.title && <p className="text-xs text-slate-400">Vence em {formatDate(row.title.maturity, { withYear: true })}</p>}
                      </div>
                      {!isTreasuryTitle(row.option.base) && (
                        <PercentInput
                          label={`% do ${row.option.base === 'selic' ? 'Selic' : 'CDI'} pago por ${row.option.label}`}
                          value={percentTexts[row.option.id] ?? String(row.option.defaultPercent)}
                          onChange={(text) =>
                            setPercentTexts((currentTexts) => ({
                              ...currentTexts,
                              [row.option.id]: text,
                            }))
                          }
                        />
                      )}
                    </div>

                    {row.fits ? (
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        <div>
                          <dt className="text-slate-400">Líquido na data</dt>
                          <dd className={cn('text-sm font-bold', reachesTarget ? 'text-emerald-300' : 'text-white')}>{formatBRL(row.result.net)}</dd>
                        </div>
                        <div className="text-right">
                          <dt className="text-slate-400">Rendimento líquido</dt>
                          <dd className="text-sm font-semibold text-slate-200">{formatBRL(row.result.net - row.result.contributed)}</dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="sr-only">Aporte para chegar ao alvo</dt>
                          <dd className="text-slate-300">
                            {row.monthlyNeeded === 0
                              ? 'O que já está guardado chega ao alvo nesse prazo.'
                              : row.monthlyNeeded === null
                                ? 'O prazo é curto demais para chegar ao alvo.'
                                : `Para chegar a ${formatBRL(target)}: ${formatBRL(Math.ceil(row.monthlyNeeded))} por mês.`}
                          </dd>
                        </div>
                        {row.equivalentTaxedRatePct !== undefined && (
                          <dd className="col-span-2 text-slate-400">
                            Equivale a um CDB que pague{' '}
                            {formatPercent(row.equivalentTaxedRatePct, {
                              digits: 2,
                            })}{' '}
                            a.a. com IR.
                          </dd>
                        )}
                      </dl>
                    ) : (
                      <p className="text-xs text-amber-300">{row.reason}</p>
                    )}
                    <p className="text-[11px] text-slate-400">{row.option.note}</p>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        <div className="flex items-start gap-2 border-t border-slate-800 pt-3">
          <Landmark className="mt-0.5 size-4 shrink-0 text-slate-500" aria-hidden="true" />
          <div className="flex flex-col gap-1">
            <p className="text-xs text-slate-400">
              Comparação entre classes de renda fixa, sem indicar banco ou emissor. Taxas atuais mantidas até a data; não considera custódia da B3 nem
              IOF.
            </p>
            <InvestmentDisclaimer />
          </div>
        </div>
      </div>
    </Modal>
  )
}
