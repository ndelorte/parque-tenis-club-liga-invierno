import type { Metadata } from "next"
import { AdminPageHeader, AdminShell } from "@/components/admin/admin-shell"
import { AmericanoList } from "@/components/admin/circuito/americanos/AmericanoList"
import { CreateAmericanoForm } from "@/components/admin/circuito/americanos/CreateAmericano"
import { Notice } from "@/components/admin/states"
import { americanoList } from "@/lib/circuito/americanoSeason"
import { AMERICANOS_CALENDAR_2027 } from "@/lib/circuito/calendar2027"
import { MIGRATION_035_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { getAmericanosForPanel } from "@/lib/data/circuito/americanos"

export const metadata: Metadata = { title: "Americanos | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

export default async function AmericanosPage() {
  const americanos = await getAmericanosForPanel()
  return (
    <AdminShell panel="circuito" context="Americanos" currentSection="americanos" publicHref="/circuito-del-parque">
      <AdminPageHeader
        title="Americanos"
        lede="Torneos de un día. Creá cada fecha, elegí sus categorías, resolvé las inscripciones y cargá hasta dónde llegó cada uno."
      />
      {americanos ? (
        <div className="grid gap-8">
          <AmericanoList rows={americanoList(AMERICANOS_CALENDAR_2027, americanos)} />
          <CreateAmericanoForm />
        </div>
      ) : (
        <Notice variant="error" title={MIGRATION_035_MESSAGE}>
          El resto del panel sigue andando igual.
        </Notice>
      )}
    </AdminShell>
  )
}
