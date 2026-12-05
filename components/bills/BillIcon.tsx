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

interface BillIconProps {
  bill: { title?: string | null; category?: string | null }
  className?: string
}

export function BillIcon({ bill, className }: BillIconProps) {
  const Icon = ICONS[billIconKey(bill)]
  return <Icon className={className} aria-hidden="true" />
}
