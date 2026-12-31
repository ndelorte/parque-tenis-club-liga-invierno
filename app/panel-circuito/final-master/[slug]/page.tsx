import { notFound } from "next/navigation"
import type { Metadata } from "next"
import { MasterCategory } from "@/components/admin/final-master/MasterCategory"
import { getPanelFinalMasterEdition } from "@/lib/data/final-master"

export const dynamic = "force-dynamic"

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  return { title: `${slug} · Panel Final Master` }
}

export default async function PanelFinalMasterCategoryPage({ params }: Props) {
  const { slug } = await params
  // El panel también muestra el Final Master del año anterior ya finalizado (para corregirlo).
  const edition = await getPanelFinalMasterEdition()
  if (!edition) notFound()
  return <MasterCategory kind="final" edition={edition} slug={slug} />
}
