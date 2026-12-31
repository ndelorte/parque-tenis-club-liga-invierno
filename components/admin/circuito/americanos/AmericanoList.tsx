import Link from "next/link"
import { ArrowRight } from "lucide-react"
import {
  AMERICANO_STATE_NAMES,
  americanoDateText,
  americanoTitle,
} from "@/lib/circuito/americanoPanel"
import type { AmericanoListRow, AmericanoState } from "@/lib/circuito/americanoSeason"
import { cn } from "@/lib/utils"
import { CreateAmericanoButton } from "./CreateAmericano"

const BADGE: Record<AmericanoState, string> = {
  not_created: "border border-border-strong",
  upcoming: "bg-pending-soft",
  registration_open: "bg-win-soft",
  finished: "bg-muted",
}

export function StateBadge({ state }: { state: AmericanoState }) {
  return (
    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold text-foreground", BADGE[state])}>
      {AMERICANO_STATE_NAMES[state]}
    </span>
  )
}

/** Los americanos del año: los del calendario, creados o no, y los que se crearon a mano. */
export function AmericanoList({ rows }: { rows: AmericanoListRow[] }) {
  return (
    <ul role="list" className="divide-y divide-border rounded-lg border border-border bg-card">
      {rows.map((row) => {
        const date = americanoDateText(row.date)
        const text = (
          <span className="grid min-w-0 gap-1">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-bold">{americanoTitle(row.kind)}</span>
              <StateBadge state={row.state} />
            </span>
            <span className="text-sm text-muted-foreground">{date}</span>
          </span>
        )
        return (
          <li key={row.id ?? `${row.date}-${row.kind}`}>
            {row.id ? (
              <Link
                href={`/panel-circuito/americanos/${row.id}`}
                className="press flex min-h-16 items-center justify-between gap-3 px-4 py-2.5 text-foreground transition-colors hover:bg-surface focus-visible:outline-3 focus-visible:outline-solid focus-visible:-outline-offset-3 focus-visible:outline-accent"
              >
                {text}
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-2.5">
                {text}
                <CreateAmericanoButton date={row.date} kind={row.kind} description={`${americanoTitle(row.kind)}, ${date}`} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
