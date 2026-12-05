'use client'

import { useState, type ReactNode } from 'react'
import {
  Baby,
  Car,
  Cloud,
  CreditCard,
  Droplet,
  Dumbbell,
  Flame,
  Fuel,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  House,
  Landmark,
  Music,
  PawPrint,
  Pill,
  Receipt,
  Shield,
  ShoppingCart,
  Smartphone,
  Bus,
  Tv,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { billBrandDomain, brandLogoUrl } from '@/lib/bill-brands'
import { billIconKey, type BillIconKey } from '@/lib/bill-icons'

const ICONS: Record<BillIconKey, LucideIcon> = {
  music: Music,
  game: Gamepad2,
  streaming: Tv,
  cloud: Cloud,
  fuel: Fuel,
  car: Car,
  transport: Bus,
  water: Droplet,
  power: Zap,
  gas: Flame,
  internet: Wifi,
  phone: Smartphone,
  home: House,
  card: CreditCard,
  education: GraduationCap,
  pharmacy: Pill,
  health: HeartPulse,
  gym: Dumbbell,
  insurance: Shield,
  food: ShoppingCart,
  pet: PawPrint,
  kids: Baby,
  tax: Landmark,
  other: Receipt,
}

export const iconForKey = (key: BillIconKey) => ICONS[key]

// Logos que falharam nesta sessão: as outras contas da mesma empresa vão direto para o ícone.
const failedLogos = new Set<string>()

interface BrandLogoProps {
  domain: string
  /** Classes da imagem (tamanho, borda, cor do anel). */
  className?: string
  fallback: ReactNode
}

export function BrandLogo({ domain, className, fallback }: BrandLogoProps) {
  const [failed, setFailed] = useState(() => failedLogos.has(domain))
  if (failed) return <>{fallback}</>
  return (
    <img
      src={brandLogoUrl(domain)}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => {
        failedLogos.add(domain)
        setFailed(true)
      }}
      className={`shrink-0 bg-white object-contain ${className ?? ''}`}
    />
  )
}

interface BillIconProps {
  bill: { title?: string | null; category?: string | null }
  /** Classes do ícone genérico. */
  className?: string
  /** Classes do logo, quando a conta é de uma empresa conhecida. */
  logoClassName?: string
}

/** Logo da empresa quando o nome a cita; senão, o ícone do tipo de conta. */
export function BillIcon({ bill, className, logoClassName }: BillIconProps) {
  const Icon = ICONS[billIconKey(bill)]
  const icon = <Icon className={className} aria-hidden="true" />
  const domain = billBrandDomain(bill.title)
  if (!domain) return icon
  return <BrandLogo domain={domain} className={logoClassName ?? className} fallback={icon} />
}
