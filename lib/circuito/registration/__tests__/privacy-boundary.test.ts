import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Dos cosas que ninguna página pública puede mostrar: el número de contacto de una
// inscripción (X1) y el mínimo de inscriptos, que es solo para el panel (I8).

const sources = ["app", "components", "lib"].flatMap((dir) =>
  readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf-8" })
    .map((file) => join(dir, file).replace(/\\/g, "/"))
    .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__")),
)
const read = (file: string) => readFileSync(join(process.cwd(), file), "utf-8")
const using = (pattern: RegExp) => sources.filter((file) => pattern.test(read(file))).sort()
const isPanel = (file: string) => file.startsWith("app/panel-circuito/") || file.startsWith("components/admin/")

describe("inscripción del Circuito: lo que no es público", () => {
  it("las tablas y el contacto se tocan en un solo archivo, con la service role", () => {
    const only = ["lib/data/circuito/registrations.ts", "lib/supabase/types.ts"]
    expect(using(/circuito_registration/)).toEqual(expect.arrayContaining(only))
    expect(using(/circuito_registration/).filter((f) => !only.includes(f) && f !== "lib/circuito/registration/types.ts")).toEqual([])
    expect(using(/contact_phone/)).toEqual(only)
    expect(read(only[0])).not.toMatch(/createPublicClient|supabase\/(server|client)"/)
  })

  it("la lectura con el contacto solo la puede usar el panel", () => {
    const readers = using(/\bget(Circuito|Americano)Registrations\b/).filter((f) => f !== "lib/data/circuito/registrations.ts")
    expect(readers.filter((f) => !isPanel(f))).toEqual([])
  })

  it("el mínimo solo lo puede usar el panel, y ningún mensaje del formulario lo nombra", () => {
    expect(using(/registration\/minimum"/).filter((f) => !isPanel(f))).toEqual([])
    const form = using(/cdp-i-|registration\/(form|messages|schema)"/).filter((f) => !isPanel(f))
    expect(form).toContain("components/circuito/inscripcion-form.tsx")
    for (const file of ["lib/circuito/registration/schema.ts", "lib/circuito/registration/messages.ts", ...form])
      expect(read(file), file).not.toMatch(/m[ií]nimo|MIN_CONFIRMED/i)
  })
})
