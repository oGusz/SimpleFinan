'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { CalendarRange, ChevronLeft, ChevronRight, Crown, ReceiptText, Share2 } from 'lucide-react'
import { GoalTree } from '@/components/goals/GoalTree'
import { Button } from '@/components/ui/button'
import { AnimatedNumber, CelebrationBurst } from '@/components/ui/motion'
import { useToast } from '@/components/ui/toast'
import { formatBRL, plural } from '@/lib/format'
import { GOAL_ICONS, isGoalIcon } from '@/lib/goal-style'
import { monthName, previousMonth, type MonthRecap } from '@/lib/month-recap'
import { shareRecapImage } from '@/lib/recap-share'
import { cn } from '@/lib/utils'

const whole = (value: number) => formatBRL(value).replace(/,00$/, '')

const rise = (index: number) => ({
  initial: { opacity: 0, y: 18 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay: 0.15 + index * 0.12, ease: [0.2, 0.8, 0.2, 1] as const },
})

function Stat({ icon: Icon, label, children, index }: { icon: typeof ReceiptText; label: string; children: ReactNode; index: number }) {
  return (
    <motion.section {...rise(index)} className="surface flex flex-col gap-1 p-5">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
        <Icon className="size-3.5" aria-hidden="true" />
        {label}
      </p>
      {children}
    </motion.section>
  )
}

/**
 * Fechamento do mês no estilo retrospectiva: quanto sobrou, as contas, a maior delas, a semana mais
 * apertada e a meta que avançou. O botão gera uma imagem para compartilhar, sem valores por padrão.
 */
export function MonthRecapView({ recap, nextMonth }: { recap: MonthRecap; nextMonth: string | null }) {
  const { toast } = useToast()
  const [showValues, setShowValues] = useState(false)
  const [sharing, setSharing] = useState(false)
  // O confete sai uma vez, quando a tela abre num mês que fechou bem.
  const [burst] = useState(1)
  const name = recap.monthName
  const prev = previousMonth(recap.month)
  const GoalIcon = recap.goal && isGoalIcon(recap.goal.icon) ? GOAL_ICONS[recap.goal.icon] : null
  const heroGood = recap.tone === 'good' || (recap.tone === 'neutral' && recap.bills.allPaid)

  const share = async () => {
    setSharing(true)
    try {
      const result = await shareRecapImage(recap, { showValues })
      if (result === 'downloaded') toast({ message: 'Imagem salva. É só postar 🌱', kind: 'success' })
      if (result === 'unsupported') toast({ message: 'Este aparelho não deixou compartilhar. Tire um print desta tela.', kind: 'info' })
    } finally {
      setSharing(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <motion.section
        {...rise(0)}
        className="relative overflow-hidden rounded-[2rem] bg-gradient-to-b from-[#26302B] to-[#16201B] p-6 text-center shadow-lg shadow-black/30"
      >
        {heroGood && <CelebrationBurst trigger={burst} />}
        <p className="text-sm font-medium text-[#C9D8D0]">Fechamento de {name}</p>
        <h2 className="mt-1 font-display text-2xl font-bold text-[#F4F8F6]">{recap.headline}</h2>
        {recap.sobra !== null ? (
          <>
            <p className="mt-5 text-sm text-[#C9D8D0]">{recap.sobra >= 0 ? 'Sobrou' : 'Faltou'}</p>
            <p
              className={cn(
                'font-display text-6xl font-bold tracking-tight tabular-nums [overflow-wrap:anywhere]',
                recap.sobra >= 0 ? 'text-[#FFC857]' : 'text-[#FF8A78]',
              )}
            >
              <AnimatedNumber value={Math.abs(recap.sobra)} format={whole} duration={1.1} />
            </p>
            <p className="mt-1 text-xs text-[#9FB0A8]">Sua renda menos as contas de {name}</p>
          </>
        ) : (
          <>
            <p className="mt-5 font-display text-6xl font-bold text-[#FFC857] tabular-nums">
              {recap.bills.paidCount}/{recap.bills.count}
            </p>
            <p className="mt-1 text-sm text-[#C9D8D0]">contas pagas</p>
          </>
        )}
      </motion.section>

      <Stat icon={ReceiptText} label="Contas do mês" index={1}>
        <p className="font-display text-3xl font-bold text-white tabular-nums">{whole(recap.bills.total)}</p>
        <p className="text-sm text-slate-300">
          {recap.bills.count === 0
            ? 'Nenhuma conta lançada neste mês.'
            : recap.bills.allPaid
              ? `${plural(recap.bills.count, 'conta paga', 'contas pagas')}. Nada ficou para trás 🎉`
              : `${recap.bills.paidCount} de ${plural(recap.bills.count, 'conta paga', 'contas pagas')}.`}
        </p>
        {recap.bills.count > 0 && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-900" aria-hidden="true">
            <motion.div
              className="h-full rounded-full bg-emerald-400"
              initial={{ width: 0 }}
              animate={{ width: `${(recap.bills.paidCount / recap.bills.count) * 100}%` }}
              transition={{ duration: 0.8, delay: 0.4 }}
            />
          </div>
        )}
      </Stat>

      {recap.biggest && (
        <Stat icon={Crown} label="A maior conta" index={2}>
          <p className="font-display text-xl font-bold text-white">{recap.biggest.title}</p>
          <p className="text-sm text-slate-300">
            {whole(recap.biggest.amount)}, {Math.round(recap.biggest.share * 100)}% de tudo o que venceu no mês.
          </p>
        </Stat>
      )}

      {recap.heaviestWeek && (
        <Stat icon={CalendarRange} label="Semana mais apertada" index={3}>
          <p className="font-display text-xl font-bold text-white">
            Dias {recap.heaviestWeek.from} a {recap.heaviestWeek.to}
          </p>
          <p className="text-sm text-slate-300">
            {whole(recap.heaviestWeek.total)} em contas. Vale guardar um pouco antes dela no mês que vem.
          </p>
        </Stat>
      )}

      {recap.goal && (
        <motion.section {...rise(4)} className="surface flex items-center gap-4 p-5">
          <span
            className="relative flex size-20 shrink-0 items-center justify-center rounded-2xl"
            style={{ backgroundColor: `${recap.goal.color}1A` }}
          >
            <GoalTree percent={recap.goal.percent} color={recap.goal.color} className="size-18" />
            {GoalIcon && (
              <span
                className="absolute -right-1.5 -bottom-1.5 flex size-7 items-center justify-center rounded-full border-2 border-slate-950"
                style={{ backgroundColor: recap.goal.color }}
              >
                <GoalIcon className="size-3.5 text-on-accent" aria-hidden="true" />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
              {recap.goal.added !== null ? 'A meta que mais cresceu' : 'A meta mais perto do alvo'}
            </p>
            <p className="font-display text-lg font-bold break-words text-white">{recap.goal.title}</p>
            <p className="text-sm text-slate-300">
              {recap.goal.added !== null ? `+${whole(recap.goal.added)} em ${name}. ` : ''}
              {recap.goal.stage}, {Math.round(recap.goal.percent)}% do alvo.
            </p>
          </div>
        </motion.section>
      )}

      <motion.section {...rise(5)} className="surface flex flex-col gap-3 p-5">
        <Button onClick={() => void share()} disabled={sharing} aria-busy={sharing} className="h-12 w-full">
          <Share2 aria-hidden="true" />
          {sharing ? 'Preparando...' : `Compartilhar meu ${name}`}
        </Button>
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm text-slate-300">
          <span>
            Mostrar valores na imagem
            <span className="block text-xs text-slate-400">Desligado, a imagem mostra só porcentagens e conquistas.</span>
          </span>
          <input
            type="checkbox"
            checked={showValues}
            onChange={(event) => setShowValues(event.target.checked)}
            className="size-5 shrink-0 accent-emerald-500"
          />
        </label>
      </motion.section>

      <nav aria-label="Outros meses" className="flex items-center justify-between gap-2 pt-1 text-sm">
        <Link href={`/fechamento?mes=${prev}`} className="flex h-11 items-center gap-1 rounded-lg px-2 text-slate-300 hover:text-white">
          <ChevronLeft className="size-4" aria-hidden="true" /> {monthName(prev)}
        </Link>
        {nextMonth && (
          <Link href={`/fechamento?mes=${nextMonth}`} className="flex h-11 items-center gap-1 rounded-lg px-2 text-slate-300 hover:text-white">
            {monthName(nextMonth)} <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        )}
      </nav>
    </div>
  )
}
