'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Crown, ExternalLink, Newspaper, X } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { Term } from '@/components/ui/term'
import { todayInBrazil } from '@/lib/finance-insights'
import { formatDate, plural } from '@/lib/format'
import { isoDaysBefore, NEWS_CATEGORY_LABELS, type NewsItem } from '@/lib/news'
import { FOCUS_NEWS_EVENT, useCompanyNews, useUnseenNews, type NewsScope } from '@/lib/use-company-news'
import { cn } from '@/lib/utils'

const FILTERS = [
  { value: 'all', label: 'Todos' },
  { value: 'Fato Relevante', label: 'Fatos relevantes' },
  { value: 'Aviso aos Acionistas', label: 'Avisos e proventos' },
  { value: 'Comunicado ao Mercado', label: 'Comunicados' },
] as const

const CATEGORY_STYLE: Record<string, string> = {
  'Fato Relevante': 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  'Aviso aos Acionistas': 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  'Comunicado ao Mercado': 'border-sky-500/40 bg-sky-500/10 text-sky-200',
}

/** Quantos comunicados aparecem antes de "Ver mais": a Carteira continua sendo sobre os ativos. */
const COLLAPSED_COUNT = 4

function dayLabel(iso: string, today: string) {
  if (iso === today) return 'Hoje'
  if (iso === isoDaysBefore(today, 1)) return 'Ontem'
  return formatDate(iso, { withYear: iso.slice(0, 4) !== today.slice(0, 4) })
}

function NewsCard({ item, today, isNew }: { item: NewsItem; today: string; isNew: boolean }) {
  return (
    <li className="rounded-xl border border-slate-800/80 bg-slate-950/40 p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {isNew && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-950">Novo</span>}
        <span className={cn('rounded-full border px-2 py-0.5 text-xs font-semibold', CATEGORY_STYLE[item.category] ?? 'border-slate-700 text-slate-300')}>
          {NEWS_CATEGORY_LABELS[item.category] ?? item.category}
        </span>
        {item.tickers.map((ticker) => (
          <span key={ticker} className="rounded-md bg-slate-800 px-1.5 py-0.5 text-xs font-semibold text-slate-200">
            {ticker}
          </span>
        ))}
        <span className="ml-auto text-xs text-slate-400">{dayLabel(item.delivered_on, today)}</span>
      </div>
      <p title={item.subject} className="mt-2 line-clamp-3 text-sm font-semibold leading-snug text-white">{item.subject}</p>
      <p className="mt-0.5 truncate text-xs text-slate-400">{item.company}</p>
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-emerald-400"
      >
        Ler documento na CVM
        <ExternalLink className="size-4" aria-hidden="true" />
        <span className="sr-only">(abre em outra janela)</span>
      </a>
    </li>
  )
}

/** Comunicados oficiais (CVM) das empresas da carteira, dentro da própria Carteira. */
export function CompanyNews() {
  const [scope, setScope] = useState<NewsScope>('mine')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('all')
  const [ticker, setTicker] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const { data, error, isLoading, mutate, tickers, isLoaded } = useCompanyNews(scope)
  const { unseen, markAllSeen } = useUnseenNews()
  const sectionRef = useRef<HTMLElement>(null)
  const today = useMemo(() => todayInBrazil(), [])

  // O que era novo quando a tela abriu continua marcado como "Novo" até sair dela.
  const [newOnOpen, setNewOnOpen] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (unseen.length === 0) return
    setNewOnOpen((previous) => {
      const missing = unseen.filter((item) => !previous.has(item.protocol))
      return missing.length === 0 ? previous : new Set([...previous, ...missing.map((item) => item.protocol)])
    })
  }, [unseen])

  // Selo de um ativo: mostra só os comunicados dele.
  useEffect(() => {
    const onFocus = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail
      setScope('mine')
      setFilter('all')
      setTicker(detail)
      setExpanded(true)
    }
    window.addEventListener(FOCUS_NEWS_EVENT, onFocus)
    return () => window.removeEventListener(FOCUS_NEWS_EVENT, onFocus)
  }, [])

  // Conta como visto quando a seção fica na tela por um instante, não só por abrir a Carteira.
  useEffect(() => {
    const element = sectionRef.current
    if (!element || unseen.length === 0) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer)
        if (entry.isIntersecting) timer = setTimeout(markAllSeen, 1500)
      },
      { threshold: 0.3 },
    )
    observer.observe(element)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [unseen, markAllSeen])

  const items = useMemo(
    () =>
      (data?.items ?? []).filter(
        (item) => (filter === 'all' || item.category === filter) && (!ticker || item.tickers.includes(ticker)),
      ),
    [data, filter, ticker],
  )
  const shown = expanded ? items : items.slice(0, COLLAPSED_COUNT)

  const noExchangeAssets = scope === 'mine' && isLoaded && tickers === ''
  const loading = (scope === 'mine' && !isLoaded) || (isLoading && !data)

  return (
    <section ref={sectionRef} id="comunicados" aria-labelledby="comunicados-titulo" className="surface scroll-mt-4 flex flex-col gap-3 p-4">
      <div className="flex items-start gap-2">
        <Newspaper className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 id="comunicados-titulo" className="flex items-center gap-2 text-base font-bold text-white">
            Comunicados das empresas
            {unseen.length > 0 && (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-950">
                {plural(unseen.length, 'novo', 'novos')}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400">
            {scope === 'mine'
              ? 'O que as empresas das suas ações publicaram nos últimos 90 dias: notícias importantes, pagamentos de proventos e outros avisos.'
              : 'Notícias importantes de todas as empresas da bolsa nos últimos 7 dias.'}{' '}
            <Term id="factRelevant">
              <span>O que é fato relevante?</span>
            </Term>
          </p>
        </div>
      </div>

      <div role="tablist" aria-label="Origem dos comunicados" className="grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950/60 p-0.5">
        {(
          [
            ['mine', 'Seus ativos'],
            ['market', 'Mercado'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={scope === value}
            onClick={() => {
              setScope(value)
              setTicker(null)
              setExpanded(false)
            }}
            className={cn(
              'min-h-11 cursor-pointer rounded-lg text-sm font-semibold',
              scope === value ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {scope === 'mine' && !noExchangeAssets && (
        <div role="group" aria-label="Tipo de comunicado" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {ticker && (
            <button
              type="button"
              onClick={() => setTicker(null)}
              aria-label={`Mostrar todas as empresas, não só ${ticker}`}
              className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/10 px-4 text-sm font-semibold text-amber-200"
            >
              {ticker}
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={cn(
                'min-h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-semibold',
                filter === option.value
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 text-slate-300 hover:bg-slate-800',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      {noExchangeAssets ? (
        <p className="text-sm text-slate-300">
          Adicione ações da bolsa para acompanhar os comunicados dessas empresas. Fundos imobiliários não publicam nesta base
          da CVM: os números deles estão em "Seus FIIs".
        </p>
      ) : loading ? (
        <ul aria-busy="true" className="space-y-2">
          {[0, 1].map((key) => (
            <li key={key} className="h-28 skeleton" />
          ))}
        </ul>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
          <p className="text-sm text-amber-200">Não foi possível carregar os comunicados.</p>
          <button type="button" onClick={() => mutate()} className="min-h-11 cursor-pointer text-sm font-semibold text-amber-100 underline underline-offset-2">
            Tentar de novo
          </button>
        </div>
      ) : data?.status === 'unavailable' ? (
        <p className="text-sm text-slate-300">Os comunicados da CVM são atualizados uma vez por dia. Volte mais tarde.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-300">
          {ticker
            ? `${ticker} não publicou comunicados deste tipo no período.`
            : scope === 'mine'
              ? 'As empresas da sua carteira não publicaram comunicados deste tipo no período.'
              : 'Semana calma: nenhuma empresa publicou fato relevante nos últimos 7 dias.'}
        </p>
      ) : (
        <>
          <ul className="space-y-2">
            {shown.map((item) => (
              <NewsCard key={item.protocol} item={item} today={today} isNew={newOnOpen.has(item.protocol)} />
            ))}
          </ul>
          {items.length > COLLAPSED_COUNT && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
              className="min-h-11 cursor-pointer self-start text-sm font-semibold text-emerald-400"
            >
              {expanded ? 'Mostrar menos' : `Ver mais ${items.length - COLLAPSED_COUNT}`}
            </button>
          )}
        </>
      )}

      {data && data.locked > 0 && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <Crown className="size-4 text-emerald-300" aria-hidden="true" />
            Mais {plural(data.locked, 'comunicado', 'comunicados')} no Premium
          </p>
          <p className="mt-1 text-sm text-slate-300">
            Veja todos os comunicados das suas empresas, com aviso em cada ativo, e os fatos relevantes do mercado inteiro.
          </p>
          <Link href="/planos" className={buttonVariants({ className: 'mt-3 w-full' })}>
            Conhecer o Premium
          </Link>
        </div>
      )}

      <p className="text-xs text-slate-400">
        Fonte: CVM (órgão que fiscaliza a bolsa), atualizado uma vez por dia. O SimpleFinan mostra o assunto e o link do
        documento original, sem resumo nem opinião.
      </p>
    </section>
  )
}
