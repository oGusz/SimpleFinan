'use client'

import { useEffect, useRef, type ComponentType } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { Home, Plus, Target, User, Wallet, Zap } from 'lucide-react'
import { INTERNAL_NAV_KEY } from '@/components/back-button'
import { useQuickAdd } from '@/components/quick-add-provider'
import { useAppMode } from '@/context/AppModeContext'
import { safeSessionSet } from '@/lib/safe-storage'
import { useUnseenNews } from '@/lib/use-company-news'
import { cn } from '@/lib/utils'
import { SPRING } from '@/components/ui/motion'

export const ROUTES_WITHOUT_NAV = [
  '/login',
  '/aceite',
  '/auth',
  '/privacidade',
  '/termos',
  '/redefinir-senha',
  '/sobre',
  '/suporte',
  '/excluir-conta',
]

export const isRouteWithoutNav = (pathname: string) => ROUTES_WITHOUT_NAV.some((route) => pathname.startsWith(route))

// Subtelas acendem o item de onde se chega a elas.
const LEFT_ITEMS = [
  { href: '/', label: 'Início', icon: Home, also: ['/analises', '/relatorio', '/conquistas', '/salario', '/cartoes'] },
  { href: '/carteira', label: 'Carteira', icon: Wallet, also: ['/fundos', '/proventos', '/alertas', '/noticias'] },
]
const RIGHT_ITEMS = [
  { href: '/metas', label: 'Metas', icon: Target, also: [] },
  { href: '/perfil', label: 'Perfil', icon: User, also: ['/planos'] },
]
const BANKS_ROUTES = ['/open-finance', '/extrato']

const matches = (pathname: string, route: string) =>
  route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`)

const ITEM_CLASS =
  'relative flex h-12 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[13px] transition-transform active:scale-95'

// Botão central redondo dentro da barra, na cor da marca.
const FAB_CLASS =
  'pointer-events-auto flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow-[0_6px_18px_oklch(0.74_0.165_160/0.35)] transition-transform active:scale-90'

/**
 * Aba no estilo do Astryx: a ativa vira uma pílula clara com ícone e nome; as outras mostram só o ícone.
 * O nome das outras continua para leitores de tela.
 */
function NavItem({ href, label, icon: Icon, active, badge = 0 }: {
  href: string
  label: string
  badge?: number
  icon: ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: 'true' }>
  active: boolean
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(ITEM_CLASS, active ? 'font-semibold text-slate-950' : 'w-11 font-medium text-slate-300 hover:text-white max-[380px]:w-10 max-[380px]:min-w-10')}
    >
      {active && (
        <motion.span
          layoutId="bottom-nav-pill"
          transition={SPRING}
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-slate-100"
        />
      )}
      <motion.span layout="position" transition={SPRING} className="relative flex items-center gap-1 px-2.5 max-[380px]:px-2">
        <span className="relative flex">
          <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} aria-hidden="true" />
          {badge > 0 && (
            <span aria-hidden="true" className="absolute -top-0.5 -right-1 size-2.5 rounded-full border-2 border-slate-900 bg-amber-400" />
          )}
        </span>
        <span className={active ? 'whitespace-nowrap' : 'sr-only'}>{label}</span>
      </motion.span>
      {badge > 0 && <span className="sr-only">, {badge === 1 ? '1 comunicado novo' : `${badge} comunicados novos`}</span>}
    </Link>
  )
}

export function BottomNav() {
  const pathname = usePathname()
  const { isOpenFinance, loading } = useAppMode()
  const { openSheet } = useQuickAdd()
  // Fato relevante ou aviso de provento ainda não visto acende um ponto na Carteira.
  const { unseen } = useUnseenNews(!isRouteWithoutNav(pathname))

  // Fica antes do retorno abaixo porque as rotas sem barra também contam como navegação.
  const firstPath = useRef(pathname)
  useEffect(() => {
    if (pathname !== firstPath.current) safeSessionSet(INTERNAL_NAV_KEY, '1')
  }, [pathname])

  if (isRouteWithoutNav(pathname)) return null

  const banksActive = BANKS_ROUTES.some((route) => matches(pathname, route))

  const renderItems = (items: typeof LEFT_ITEMS) =>
    items.map(({ href, label, icon, also }) => (
      <NavItem
        key={href}
        href={href}
        label={label}
        icon={icon}
        active={[href, ...also].some((route) => matches(pathname, route))}
        badge={href === '/carteira' ? unseen.length : 0}
      />
    ))

  return (
    <div className="pointer-events-none fixed right-0 bottom-0 left-0 z-50 flex justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
      <nav
        aria-label="Navegação principal"
        className="pointer-events-auto grid h-16 w-full max-w-md grid-cols-[1fr_auto_1fr] items-center gap-0.5 rounded-full border border-slate-700/60 bg-slate-900/85 px-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
      >
        {/* Três colunas: os lados dividem o espaço igual, então o botão do meio fica sempre no centro. */}
        <div className="flex min-w-0 items-center justify-around">{renderItems(LEFT_ITEMS)}</div>

        {/* O plano ainda carregando decide o item central: evita mostrar Adicionar e trocar por Bancos. */}
        {loading ? (
          <span aria-hidden="true" className="size-12 shrink-0" />
        ) : isOpenFinance ? (
          <div className="flex shrink-0 items-center justify-center">
            <Link
              href="/open-finance"
              aria-label="Bancos"
              aria-current={banksActive ? 'page' : undefined}
              className={FAB_CLASS}
            >
              <Zap className="size-6" strokeWidth={2.4} aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="flex shrink-0 items-center justify-center">
            <button type="button" onClick={openSheet} aria-label="Adicionar" className={FAB_CLASS}>
              <Plus className="size-6" strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="flex min-w-0 items-center justify-around">{renderItems(RIGHT_ITEMS)}</div>
      </nav>
    </div>
  )
}
