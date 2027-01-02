import { beforeEach, describe, expect, it, vi } from "vitest"
import { writableClient, type Db } from "./writableDb"

let db: Db = {}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => writableClient(db) }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => writableClient(db) }))

import { renameCircuitoParticipant } from "../participants"

const ANA = "11111111-1111-4111-8111-111111111111"
const EVA = "22222222-2222-4222-8222-222222222222"
const person = (id: string, display_name: string) => ({ id, display_name, active: true })

beforeEach(() => {
  db = {
    players: [person(ANA, "Gomes Ana"), person(EVA, "Ruiz Eva")],
    circuito_participants: [
      { id: "a", player_id: ANA, player_2_id: null, display_name: "Gomes/Salas" },
      { id: "b", player_id: null, player_2_id: ANA, display_name: "Rivas / Gomes" },
      { id: "c", player_id: ANA, player_2_id: EVA, display_name: "Gomes Ana / Ruiz Eva" },
      { id: "d", player_id: ANA, player_2_id: null, display_name: "Gomes Ana" },
    ],
  }
})

const names = () => db.circuito_participants.map((p) => p.display_name)

describe("renameCircuitoParticipant", () => {
  it("corrige el nombre en todas sus inscripciones sin perder al compañero sin ficha", async () => {
    await renameCircuitoParticipant("a", ["Gómez Ana"], true)
    expect(names()).toEqual(["Gómez Ana / Salas", "Rivas / Gómez Ana", "Gómez Ana / Ruiz Eva", "Gómez Ana"])
  })

  it("también cuando la única ficha de la pareja es la del segundo", async () => {
    await renameCircuitoParticipant("b", ["Gómez Ana"], true)
    expect(names()[1]).toBe("Rivas / Gómez Ana")
  })

  it("un nombre parecido al de otra ficha informa el lugar que ocupa en la pareja", async () => {
    await expect(renameCircuitoParticipant("b", ["Ruiz Eva"])).rejects.toMatchObject({ similar: [{ id: EVA, slot: 1 }] })
  })
})
