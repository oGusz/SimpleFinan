'use client'

import { SegmentedControl as AstryxSegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'

export interface SegmentedOption<T extends string> {
  id: T
  label: string
  /** Mostrado ao lado do rótulo, entre parênteses. */
  count?: number
}

/** Seletor de abas do Astryx, com a mesma API de antes para as telas não mudarem. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  return (
    <AstryxSegmentedControl
      label={label}
      value={value}
      // O Astryx só devolve valores das opções passadas, então o tipo continua T.
      onChange={(next) => onChange(next as T)}
      layout="fill"
      size="lg"
      className={className}
    >
      {options.map((option) => (
        <SegmentedControlItem
          key={option.id}
          value={option.id}
          label={option.count === undefined ? option.label : `${option.label} (${option.count})`}
        />
      ))}
    </AstryxSegmentedControl>
  )
}
