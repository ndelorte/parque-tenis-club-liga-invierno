"use client"

import { useEffect, useRef } from "react"
import { setAmericanoPublishedAction } from "@/app/actions/circuito-americanos"
import { ActionButton } from "@/components/admin/action-button"
import { FOCUS } from "@/components/admin/focus"
import { awardsPoints, type AmericanoKind } from "@/lib/circuito/americanos"

/** Publicar los resultados o volver atrás. `problem`: por qué todavía no se puede. */
export function PublishResults({
  americanoId,
  kind,
  published,
  problem,
  warnings = [],
}: {
  americanoId: string
  kind: AmericanoKind
  published: boolean
  problem: string | null
  warnings?: string[] // no impiden publicar
}) {
  const points = awardsPoints(kind)
  const statusRef = useRef<HTMLParagraphElement>(null)
  const changedHere = useRef(false)
  async function publish(value: boolean) {
    const result = await setAmericanoPublishedAction(americanoId, value)
    changedHere.current = result.ok
    return result
  }
  // El botón usado se reemplaza por el contrario: el foco pasa a cómo quedó.
  useEffect(() => {
    if (!changedHere.current) return
    changedHere.current = false
    statusRef.current?.focus()
  }, [published])
  return (
    <section aria-labelledby="publicar" className="grid justify-items-start gap-3 rounded-lg border border-border bg-card p-4 sm:p-5">
      <h3 id="publicar" className="font-heading text-xl font-extrabold uppercase">
        Publicación
      </h3>
      <p ref={statusRef} tabIndex={-1} role="status" className={`rounded-sm text-sm text-muted-foreground ${FOCUS}`}>
        {published
          ? points
            ? "Publicado: los puntos suman en el Ranking y en la Carrera de cada categoría."
            : "Publicado. El Aniversario no suma puntos."
          : points
            ? "Sin publicar: los resultados se ven solo acá y no suman."
            : "Sin publicar. El Aniversario no suma puntos."}
      </p>
      {published ? (
        <ActionButton
          key="unpublish"
          label="Volver atrás la publicación"
          pendingLabel="Guardando..."
          variant="outline"
          confirmText={
            points
              ? "Los puntos de este americano dejan de sumar en el Ranking y en la Carrera hasta que lo publiques de nuevo. Los resultados cargados no se borran."
              : "Vuelve a quedar como próximo hasta que lo publiques de nuevo. El equipo ganador cargado no se borra."
          }
          confirmLabel="Sí, volver atrás"
          run={() => publish(false)}
        />
      ) : (
        <>
          <ActionButton
            key="publish"
            label={points ? "Publicar resultados" : "Publicar"}
            pendingLabel="Publicando..."
            disabled={!!problem}
            confirmContent={
              <div className="grid gap-2 text-sm">
                {warnings.length > 0 && (
                  <ul role="list" className="rounded-md border-l-4 border-pending bg-pending-soft px-3 py-2.5 font-semibold">
                    {warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
                <p className="text-muted-foreground">
                  {points
                    ? "Los puntos pasan a sumar en el Ranking y en la Carrera de cada categoría. Después podés corregir los resultados o volver atrás."
                    : "Queda como finalizado. No suma puntos. Después podés corregir el equipo ganador o volver atrás."}
                </p>
              </div>
            }
            confirmLabel="Sí, publicar"
            run={() => publish(true)}
          />
          {problem && <p className="text-sm font-semibold">{problem}</p>}
        </>
      )}
    </section>
  )
}
