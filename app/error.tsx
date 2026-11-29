"use client"

import { useEffect } from "react"
import Link from "next/link"

// Si falla el render de una página (por ejemplo, un error de base de datos que
// ahora se lanza en vez de mostrarse como "no existe"), esta pantalla reemplaza
// a la de error por defecto de Next. Va dentro del layout raíz (fuentes y
// tema); no cubre errores del propio layout raíz (eso sería global-error.tsx).
// retry() vuelve a pedir el contenido al servidor; reset() solo limpia el error
// en el cliente (docs de Next 16: error.js).
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  // En producción un error de servidor llega sin detalle y con `digest`, el id
  // con el que se lo encuentra en los logs del servidor.
  const digest =
    typeof error === "object" && error !== null && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined

  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="font-heading text-5xl font-extrabold uppercase leading-[0.9] text-foreground">Algo salió mal</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        No pudimos cargar esta página. Probá de nuevo; si sigue fallando, volvé al inicio.
      </p>
      {digest ? <p className="mt-2 text-sm text-muted-foreground">Código del error: {digest}</p> : null}
      <div className="mt-8 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-12 items-center rounded-md border-[1.5px] border-border-strong bg-card px-5 font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Reintentar
        </button>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center rounded-md border-[1.5px] border-border-strong bg-card px-5 font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Ir al inicio
        </Link>
      </div>
    </main>
  )
}
