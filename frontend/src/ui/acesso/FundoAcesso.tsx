/** Decoração fixa para os anéis nunca aumentarem a largura da página. */
export function FundoAcesso() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="absolute top-1/2 left-1/2 size-[44rem] -translate-x-1/2 -translate-y-1/2 lg:left-[70%]"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--color-marca) 10%, transparent), transparent 68%)',
        }}
      >
        <div className="absolute inset-10 rounded-full border border-marca/10" />
        <div className="absolute inset-0 rounded-full border border-dashed border-marca/10" />
      </div>
    </div>
  )
}
