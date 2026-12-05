export function SkeletonCards() {
  return (
    <div className="flex flex-col gap-5" aria-label="Carregando" role="status">
      <div className="h-28 skeleton" />
      <div className="h-44 skeleton" />
      <div className="h-36 skeleton" />
    </div>
  )
}

export function SkeletonList() {
  return (
    <div className="flex flex-col gap-2" aria-label="Carregando" role="status">
      <div className="h-14 skeleton rounded-xl" />
      <div className="h-14 skeleton rounded-xl" />
      <div className="h-14 skeleton rounded-xl" />
    </div>
  )
}

export function PageSkeleton({ variant = 'cards' }: { variant?: 'cards' | 'list' }) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-28">
      <div className="h-11 w-1/2 skeleton rounded-xl" />
      {variant === 'list' ? <SkeletonList /> : <SkeletonCards />}
    </main>
  )
}
