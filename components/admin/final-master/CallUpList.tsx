import type { CallUp, MasterCallUps } from "@/lib/final-master/callUps"

/** A quiénes se convoca, por la Carrera de hoy (desde 2027). La carga la hace el organizador. */
export function CallUpList({ callUps, year, isDouble }: { callUps: MasterCallUps; year: number; isDouble: boolean }) {
  const { called, tiedAtCut, freePlaces } = callUps
  const nameOf = (id: string) => called.find((c) => c.playerId === id)?.name

  const row = (c: CallUp, tied: boolean) => (
    <li key={c.playerId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <span className="w-8 shrink-0 text-center font-bold tabular-nums text-muted-foreground">{c.position}.º</span>
      <span className="min-w-0 flex-1 basis-40">
        <span className="font-semibold [overflow-wrap:anywhere]">{c.name}</span>{" "}
        <span className="whitespace-nowrap text-sm text-muted-foreground">{c.points} pts</span>
        {c.partnerId && <span className="block text-sm text-muted-foreground">En pareja con {nameOf(c.partnerId)}</span>}
      </span>
      <span className={`text-sm font-semibold ${c.loaded ? "text-win" : "text-muted-foreground"}`}>
        {c.loaded ? "Cargado" : tied ? "A definir" : "Falta cargar"}
      </span>
    </li>
  )

  return (
    <section aria-labelledby="convocados" className="mb-4 rounded-lg border border-border bg-card p-4">
      <h2 id="convocados" className="font-heading text-xl font-bold uppercase">
        Convocados
      </h2>
      <p className="mb-2 mt-1 max-w-[70ch] text-sm text-muted-foreground">
        Los 8 primeros de la Carrera {year}, con los puntos de hoy.
        {isDouble &&
          " Cada uno elige su pareja: si los dos de una pareja están convocados, entra el siguiente, hasta completar 8 parejas."}
      </p>
      {called.length + tiedAtCut.length === 0 ? (
        <p className="text-sm">Nadie sumó puntos todavía en {year}.</p>
      ) : (
        <ol className="divide-y divide-border">
          {called.map((c) => row(c, false))}
          {tiedAtCut.map((c) => row(c, true))}
        </ol>
      )}
      {tiedAtCut.length > 0 && (
        <p className="mt-2 text-sm font-semibold">
          Empate en el puesto {tiedAtCut[0].position}: {freePlaces === 1 ? "queda un lugar" : `quedan ${freePlaces} lugares`} y
          {" "}elegís vos.
        </p>
      )}
    </section>
  )
}
