export function CoinSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-10 grid gap-4">
      <h2 id={id} className="scroll-mt-36 font-heading text-2xl font-extrabold uppercase md:scroll-mt-24">
        {title}
      </h2>
      {children}
    </section>
  )
}
